'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireCitizen } from '@/lib/auth'
import { BYE_COOKIE, BYE_SECONDS, PASSWORD_LIMITS, clearPhoneChange, closedLogin, keepPhoneChange, passwordMatches, phoneTaken, readPhoneChange } from '@/lib/citizen-account'
import { normalizePhone, phoneAlias } from '@/lib/citizens'
import { HINT_COOKIE, SHORT_SESSION_COOKIE } from '@/lib/ds/remember'
import { isEmailAddress, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { codeFlow, requestCode, verifyCode } from '@/lib/phone-codes'
import { revalidatePath } from '@/lib/revalidate'
import { markSignedIn } from '@/lib/signed-in-hint'
import { authClient, sb } from '@/lib/supabase'
import { humanCheck } from '@/lib/turnstile'

/**
 * «الإعدادات» متاع الحريف (صاحب المشروع، 08/12/2026: «the settings page where he can change password or delete account,
 * can change phone number of course + SMS verification, cleanly»). الصفحة: app/[locale]/citoyen/(espace)/profil.
 *
 * القاعدة اللي ما تتكسرش (كيما بقيّة فضاء الحريف): الملفّ والحساب يجيو من الجلسة ديما، موش من الفورمولار. كلّ فعل يرجع
 * للصفحة بكلمة (ok/err) وبالجزء متاعو (#details, #password, #phone, #delete) — لا رقم ولا اسم في العنوان.
 */

type Part = 'details' | 'password' | 'phone' | 'delete'
const page = (locale: string): string => `/${locale}/citoyen/profil`
/** `in`: the row the page opens and says the word in (the #part does not reach the server) */
const back = (locale: string, part: Part, kind: 'ok' | 'err', code: string): string => withFlash(`${page(locale)}?in=${part}#${part}`, kind, code)

/** «معطياتي»: الاسم، الإيميل، الولاية. الرقم يتبدّل وحدو، بالكود (أسفله) */
export async function saveMyDetailsAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  const fullName = str(form, 'full_name').replace(/\s+/g, ' ').slice(0, 120)
  const email = str(form, 'email').toLowerCase()
  const governorate = str(form, 'governorate_code').slice(0, 10)
  if (fullName.length < 2) redirect(back(locale, 'details', 'err', 'name_required'))
  // owner 10/12/2026: the e-mail is forced; emptying it here would bring «أكمل إيميلك» back (the team never)
  if (!email && session.kind !== 'staff') redirect(back(locale, 'details', 'err', 'email_required'))
  if (email && (!isEmailAddress(email) || email.length > 200)) redirect(back(locale, 'details', 'err', 'email_invalid'))
  const { data: gov } = await sb().from('governorates').select('code').eq('code', governorate).maybeSingle()
  if (!gov) redirect(back(locale, 'details', 'err', 'zone_required'))

  const { error } = await sb().from('citizens').update({ full_name: fullName, email: email || null, governorate_code: governorate }).eq('id', session.citizenId)
  if (error) redirect(back(locale, 'details', 'err', 'generic'))
  await sb().from('users').update({ full_name: fullName }).eq('id', session.userId)
  revalidatePath(`/${locale}/citoyen`, 'layout')
  redirect(back(locale, 'details', 'ok', 'details_saved'))
}

/** «كلمة السرّ»: الحالية، الجديدة (نفس شروط «أنشئ حسابك»)، وعاودها */
export async function setMyPasswordAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  const current = String(form.get('current') ?? '')
  const password = String(form.get('password') ?? '')
  if (password.length < PASSWORD_LIMITS.min) redirect(back(locale, 'password', 'err', 'password_short'))
  if (password.length > PASSWORD_LIMITS.max) redirect(back(locale, 'password', 'err', 'password_long'))
  if (password !== String(form.get('password2') ?? '')) redirect(back(locale, 'password', 'err', 'password_mismatch'))

  // جلسة محلولة على جهاز منسي ما تكفيش: الكلمة الحالية قبل كلّ شيء
  const { data: me } = await sb().from('citizens').select('phone').eq('id', session.citizenId).maybeSingle()
  const phone = (me?.phone as string | null | undefined) ?? null
  const pw = phone ? await passwordMatches(phone, current) : 'wrong'
  if (!phone || pw !== 'ok') redirect(back(locale, 'password', 'err', pw === 'busy' ? 'password_busy' : 'password_wrong'))
  if (password === current) redirect(back(locale, 'password', 'err', 'password_same'))

  const { error } = await sb().auth.admin.updateUserById(session.userId, { password })
  if (error) redirect(back(locale, 'password', 'err', 'generic'))
  // تبديل الكلمة يسكّر الجلسات الكلّ (هذي زادة): تتحلّ من جديد بالكلمة الجديدة، والأجهزة الأخرى تخرج
  const client = await authClient()
  const { error: signInError } = await client.auth.signInWithPassword({ email: phoneAlias(phone), password })
  if (!signInError) await markSignedIn()
  await audit(session, 'citizen.password_change', 'citizen', session.citizenId, { after: { by: 'settings' } })
  redirect(back(locale, 'password', 'ok', 'password_set'))
}

/**
 * «نمرة التليفون» — الخطوة 1: النمرة الجديدة وكلمة السرّ. النمرة هي مفتاح الدخول: لازم تكون موش مستعملة، والكود يمشي
 * للنمرة الجديدة (نفس الحدود، Turnstile، والسجلّ متاع «ادخل برقمك»: lib/phone-codes.ts). في جهاز التطوير ما تخرج حتّى
 * رسالة: الكود يبان في الصفحة.
 */
export async function requestPhoneChangeAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  const phone = normalizePhone(str(form, 'phone'))
  if (!phone) redirect(back(locale, 'phone', 'err', 'phone_invalid'))
  const { data: me } = await sb().from('citizens').select('phone').eq('id', session.citizenId).maybeSingle()
  const current = (me?.phone as string | null | undefined) ?? null
  if (!current) redirect(back(locale, 'phone', 'err', 'generic'))
  if (phone === current) redirect(back(locale, 'phone', 'err', 'phone_same'))
  const pw = await passwordMatches(current, String(form.get('current') ?? ''))
  if (pw !== 'ok') redirect(back(locale, 'phone', 'err', pw === 'busy' ? 'password_busy' : 'password_wrong'))
  if (!(await humanCheck(form))) redirect(back(locale, 'phone', 'err', 'human_check'))
  if (await phoneTaken(phone, session.citizenId, session.userId)) redirect(back(locale, 'phone', 'err', 'phone_taken'))
  // بلا كود (الإدارة سكّرت الرسائل): الرقم ما يتبدّلش وحدو — الصفحة تقول «كلّمنا»
  if (!(await codeFlow())) redirect(back(locale, 'phone', 'err', 'phone_no_code'))

  const asked = await requestCode({ phone, fullName: null, email: null, next: null, locale })
  if (!asked.ok) redirect(back(locale, 'phone', 'err', asked.error))
  await keepPhoneChange({ codeId: asked.id, citizenId: session.citizenId, phone })
  redirect(back(locale, 'phone', 'ok', 'code_sent'))
}

/** «عاود ابعثو»: نفس النمرة، كود جديد، بنفس الحدود */
export async function resendPhoneChangeAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  const kept = await readPhoneChange(session.citizenId)
  if (!kept) redirect(back(locale, 'phone', 'err', 'phone_restart'))
  if (!(await humanCheck(form))) redirect(back(locale, 'phone', 'err', 'human_check'))
  const asked = await requestCode({ phone: kept.phone, fullName: null, email: null, next: null, locale })
  if (!asked.ok) redirect(back(locale, 'phone', 'err', asked.error))
  await keepPhoneChange({ ...kept, codeId: asked.id })
  redirect(back(locale, 'phone', 'ok', 'code_resent'))
}

/** «بطّل»: النمرة القديمة تقعد */
export async function cancelPhoneChangeAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireCitizen(locale)
  await clearPhoneChange()
  redirect(`${page(locale)}?in=phone#phone`)
}

/**
 * الخطوة 2: الكود. صحيح؟ النمرة تتبدّل في الملفّ، في الحساب، وفي مفتاح الدخول — مع بعضهم ولّا لا شيء. النمرة القديمة
 * ما عادش تدخل لهالحساب (لا بكلمة السرّ، لا بالكود). الجلسة هذي تقعد محلولة.
 */
export async function confirmPhoneChangeAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  const kept = await readPhoneChange(session.citizenId)
  if (!kept) redirect(back(locale, 'phone', 'err', 'phone_restart'))
  // خانة وحدة ولّا ستّة بنفس الاسم: الأرقام تتلمّ
  const code = form
    .getAll('code')
    .map((v) => String(v))
    .join('')
    .replace(/\s/g, '')
    .slice(0, 32)
  const pending = await verifyCode(kept.codeId, code)
  if (!pending || pending.phone !== kept.phone) redirect(back(locale, 'phone', 'err', 'sms_code_invalid'))

  const { data: me } = await sb().from('citizens').select('phone').eq('id', session.citizenId).maybeSingle()
  const before = (me?.phone as string | null | undefined) ?? null
  if (!before) redirect(back(locale, 'phone', 'err', 'generic'))
  if (await phoneTaken(kept.phone, session.citizenId, session.userId)) {
    await clearPhoneChange()
    redirect(back(locale, 'phone', 'err', 'phone_taken'))
  }

  // مفتاح الدخول أوّلاً: إن كان مستعمل، ما يتبدّل حتّى شيء
  const { error: loginError } = await sb().auth.admin.updateUserById(session.userId, { email: phoneAlias(kept.phone), email_confirm: true })
  if (loginError) {
    await clearPhoneChange()
    redirect(back(locale, 'phone', 'err', /already|exists|registered/i.test(loginError.message) ? 'phone_taken' : 'generic'))
  }
  const { error: fileError } = await sb().from('citizens').update({ phone: kept.phone }).eq('id', session.citizenId)
  if (fileError) {
    await sb().auth.admin.updateUserById(session.userId, { email: phoneAlias(before), email_confirm: true })
    await clearPhoneChange()
    redirect(back(locale, 'phone', 'err', fileError.code === '23505' ? 'phone_taken' : 'generic'))
  }
  // الرقم تبدّل (القاعدة تنحّي «ثابت») — وهو ثابت: الكود وصل لصاحبو توّا
  await sb().from('citizens').update({ phone_verified_at: new Date().toISOString() }).eq('id', session.citizenId)
  await sb().from('users').update({ phone: kept.phone }).eq('id', session.userId)
  await clearPhoneChange()
  // السجلّ يشهد بالتبديل، بلا الأرقام
  await audit(session, 'citizen.phone_change', 'citizen', session.citizenId, { after: { by: 'sms' } })
  revalidatePath(`/${locale}/citoyen`, 'layout')
  redirect(back(locale, 'phone', 'ok', 'phone_changed'))
}

/**
 * «احذف حسابي» بالطريقة الآمنة: كلمة السرّ و«فهمت». القاعدة (close_citizen_account) تعاود تثبّت وهي شادّة الملفّ: عندو
 * مشروع، عقد، دفعة، مطلب مقبول، عرض قبلو، ولّا الحساب حساب فريق ولّا شركة زادة؟ ما يتحذفش — «كلّمنا». وإلّا: الدخول
 * يتسكّر، الاسم والرقم والإيميل يتمحاو، والمطالب والعروض والتاريخ يقعدو (في السلّة). ما يتمسح حتّى شيء نهائيًا.
 */
export async function closeMyAccountAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  const { data: me } = await sb().from('citizens').select('phone').eq('id', session.citizenId).maybeSingle()
  const phone = (me?.phone as string | null | undefined) ?? null
  const pw = phone ? await passwordMatches(phone, String(form.get('current') ?? '')) : 'wrong'
  if (!phone || pw !== 'ok') redirect(back(locale, 'delete', 'err', pw === 'busy' ? 'password_busy' : 'password_wrong'))
  if (str(form, 'confirm') !== 'on') redirect(back(locale, 'delete', 'err', 'delete_confirm'))

  const { data, error } = await sb().rpc('close_citizen_account', { p_citizen: session.citizenId, p_user: session.userId })
  if (error) redirect(back(locale, 'delete', 'err', 'generic'))
  if (data !== 'ok' && data !== 'closed') redirect(back(locale, 'delete', 'err', 'delete_blocked'))

  // مفتاح الدخول يتسكّر ويتحرّر (نفس الرقم ينجم يتسجّل من جديد)؛ الحساب موقوف في القاعدة من قبل، فحتّى لو هذا ما
  // مشاش، الجلسات ما عادش تتقبل (getSession: status ≠ active)
  await sb().auth.admin.updateUserById(session.userId, { email: closedLogin(session.userId), ban_duration: '876000h' }).catch(() => undefined)
  await audit(session, 'citizen.account_close', 'citizen', session.citizenId, { after: { by: 'self' } })

  const client = await authClient()
  await client.auth.signOut().catch(() => undefined)
  const store = await cookies()
  store.delete(SHORT_SESSION_COOKIE)
  store.delete(HINT_COOKIE)
  // «حسابك تسكّر»: الصفحة تبان لهالمتصفّح برك، دقيقتين
  store.set(BYE_COOKIE, '1', { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: BYE_SECONDS })
  redirect(`/${locale}/citoyen/au-revoir`)
}
