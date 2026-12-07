'use server'

import { after } from 'next/server'
import { redirect } from 'next/navigation'
import { getSession, requireCitizen } from '@/lib/auth'
import { adoptVisitorBasket } from '@/lib/board-draft'
import { rememberDevice } from '@/lib/citizen-devices'
import { isHousingType, normalizePhone } from '@/lib/citizens'
import {
  clearPendingSend,
  createEstimateRequest,
  estimateInputs,
  governorateExists,
  governorateOf,
  keepPendingSend,
  openPasswordlessCitizen,
  readPendingSend,
  runEstimate,
} from '@/lib/estimate-send'
import { isUuid, str, withFlash } from '@/lib/form'
import { takeFormSlot } from '@/lib/form-limits'
import { toLocale, type Locale } from '@/lib/i18n'
import { flushNotificationEmails } from '@/lib/notify-emails'
import { codeFlow, getPendingCode, requestCode, verifyCode, type CodeError } from '@/lib/phone-codes'
import { signInByPhone } from '@/lib/phone-login'
import { sb } from '@/lib/supabase'
import { humanCheck } from '@/lib/turnstile'

/**
 * الورقة «ابعثلنا» فوق التقدير (V4، مسار الزائر، صاحب المشروع 07/12/2026: «Yes, no password»):
 * الاسم، الرقم والولاية → المطلب يتفتح بتقديرو واختياراتو، بلا كلمة سرّ وبلا الخطوة 5.
 * الشرح والقواعد في lib/estimate-send.ts.
 */

export type SendEstimateError =
  | 'citizen_name'
  | 'phone_invalid'
  | 'zone_required'
  | 'phone_known'
  | 'human_check'
  | 'form_busy'
  | 'form_too_many'
  | 'simulator_closed'
  | 'simulator_invalid'
  | 'sms_code_invalid'
  | 'account_suspended'
  | CodeError
  | 'generic'

export type SendEstimateState = {
  error?: SendEstimateError
  values?: { fullName: string; phone: string; governorate: string }
  /** الأكواد محلولة: نفس الورقة تطلب الكود */
  step?: 'code'
  codeId?: string
}

const sentTo = (locale: Locale, requestId: string): string => withFlash(`/${locale}/citoyen/demandes/${requestId}`, 'ok', 'request_deposited')

export async function sendEstimateAction(_prev: SendEstimateState, form: FormData): Promise<SendEstimateState> {
  const locale = toLocale(form.get('locale'))
  // الإشعارات: الإيميلات اللي كتبتها القاعدة لهذا الحدث تتبعث بعد الردّ
  after(() => flushNotificationEmails())
  const inputs = estimateInputs(form)
  const values = { fullName: str(form, 'full_name').slice(0, 120), phone: str(form, 'phone'), governorate: str(form, 'governorate_code').slice(0, 10) }
  const wantedStart = str(form, 'wanted_start')

  // الدار تتحسب من جديد هنا، قبل ما يتفتح ولّا يتبعث أيّ شيء
  const run = await runEstimate(inputs)
  if (!run.ok) return { error: run.reason === 'unpublished' ? 'simulator_closed' : 'simulator_invalid', values }
  if (!isHousingType(run.type)) return { error: 'simulator_invalid', values }

  // داخل حسابو: ملفّو هو، ما يتفتح شيء
  if (await getSession()) {
    const me = await requireCitizen(locale)
    const governorate = values.governorate || (await governorateOf(me.citizenId))
    if (!(await governorateExists(governorate))) return { error: 'zone_required', values }
    const requestId = await createEstimateRequest(me, me.citizenId, run, { governorate, wantedStart, inputs })
    if (!requestId) return { error: 'generic', values }
    redirect(sentTo(locale, requestId))
  }

  // زائر: نفس فحوص التسجيل، ونفس الحماية من السبام
  const phone = normalizePhone(values.phone)
  if (values.fullName.length < 2) return { error: 'citizen_name', values }
  if (!phone) return { error: 'phone_invalid', values }
  if (!(await governorateExists(values.governorate))) return { error: 'zone_required', values }
  if (str(form, 'company_url') !== '') return { error: 'generic', values }
  // Cloudflare Turnstile: إنسان موش روبوت — يتقبل وحدو ما دام المفاتيح موش موجودين
  if (!(await humanCheck(form))) return { error: 'human_check', values }
  const slot = await takeFormSlot('citizen_signup')
  if (slot !== 'ok') return { error: slot === 'busy' ? 'form_busy' : 'form_too_many', values }

  // الأكواد محلولة: الكود يثبت الرقم، والحساب (جديد ولّا متاعو) يتحلّ بعدو
  if (await codeFlow()) {
    const asked = await requestCode({ phone, fullName: values.fullName, email: null, next: null, locale })
    if (!asked.ok) return { error: asked.error, values }
    await keepPendingSend({ codeId: asked.id, governorate: values.governorate, wantedStart, inputs })
    return { step: 'code', codeId: asked.id, values }
  }

  // الأكواد مسكّرة: رقم جديد يتفتحلو حساب بلا كلمة سرّ؛ رقم معروف يدخل
  const opened = await openPasswordlessCitizen({ fullName: values.fullName, phone, governorate: values.governorate, locale })
  if (!opened.ok) return { error: opened.error, values }
  await rememberDevice(opened.citizenId)
  // ما اختارو زائراً يدخل لوحتو، ويمشي مع المطلب
  await adoptVisitorBasket(opened.citizenId)
  const requestId = await createEstimateRequest({ userId: opened.userId, fullName: values.fullName }, opened.citizenId, run, { governorate: values.governorate, wantedStart, inputs })
  // الحساب تفتح وهو داخل: الغلطة تتقال في فضاءو، وتقديرو محفوظ في متصفّحو
  if (!requestId) redirect(withFlash(`/${locale}/citoyen`, 'err', 'generic'))
  redirect(sentTo(locale, requestId))
}

export async function verifyEstimateCodeAction(_prev: SendEstimateState, form: FormData): Promise<SendEstimateState> {
  const locale = toLocale(form.get('locale'))
  after(() => flushNotificationEmails())
  const codeId = str(form, 'code_id')
  if (!isUuid(codeId)) return { error: 'generic' }
  // خانة وحدة ولّا ستّة بنفس الاسم: الأرقام تتلمّ
  const code = form
    .getAll('code')
    .map((v) => String(v))
    .join('')
    .replace(/\s/g, '')
    .slice(0, 32)

  // التقدير قبل الكود: كوكي فاتت ما تحرقش الكود (الورقة تعاود، والإجابات في المتصفّح)
  const kept = await readPendingSend(codeId)
  if (!kept) return { error: 'generic' }
  const pending = await verifyCode(codeId, code)
  if (!pending) return { step: 'code', codeId, error: 'sms_code_invalid' }

  const run = await runEstimate(kept.inputs)
  if (!run.ok || !isHousingType(run.type)) return { error: run.ok ? 'simulator_invalid' : run.reason === 'unpublished' ? 'simulator_closed' : 'simulator_invalid' }

  const login = await signInByPhone({ phone: pending.phone, fullName: pending.full_name, email: null, locale: pending.locale })
  if (!login.ok) return { error: login.error === 'suspended' ? 'account_suspended' : 'generic' }
  await clearPendingSend()

  // الولاية تتكتب في ملفّو كان ما عندوش؛ ملفّ عندو ولاية ما يتبدّلش
  const { data: file } = await sb().from('citizens').select('user_id, full_name, governorate_code').eq('id', login.citizenId).maybeSingle()
  if (!file?.governorate_code) await sb().from('citizens').update({ governorate_code: kept.governorate }).eq('id', login.citizenId)
  await adoptVisitorBasket(login.citizenId)

  const actor = { userId: String(file?.user_id ?? ''), fullName: String(file?.full_name ?? pending.full_name ?? '') }
  const requestId = await createEstimateRequest(actor, login.citizenId, run, { governorate: kept.governorate, wantedStart: kept.wantedStart, inputs: kept.inputs })
  if (!requestId) redirect(withFlash(`/${locale}/citoyen`, 'err', 'generic'))
  redirect(sentTo(locale, requestId))
}

/** «عاود ابعث»: نفس الرقم والاسم، بكود جديد وبنفس الحدود — والتقدير يتبع الكود الجديد */
export async function resendEstimateCodeAction(_prev: SendEstimateState, form: FormData): Promise<SendEstimateState> {
  const locale = toLocale(form.get('locale'))
  const codeId = str(form, 'code_id')
  const pending = isUuid(codeId) ? await getPendingCode(codeId) : null
  const kept = pending ? await readPendingSend(pending.id) : null
  if (!pending || !kept) return { error: 'generic' }
  // Cloudflare Turnstile: إنسان موش روبوت
  if (!(await humanCheck(form))) return { step: 'code', codeId, error: 'human_check' }
  const asked = await requestCode({ phone: pending.phone, fullName: pending.full_name, email: null, next: null, locale })
  if (!asked.ok) return { step: 'code', codeId, error: asked.error }
  await keepPendingSend({ ...kept, codeId: asked.id })
  return { step: 'code', codeId: asked.id }
}
