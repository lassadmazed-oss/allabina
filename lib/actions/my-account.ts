'use server'

import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { cancelUserCodes, checkUserEmailCode, pendingUserEmailChange, spendUserCode } from '@/lib/account-codes'
import { audit } from '@/lib/audit'
import { requireSupplier } from '@/lib/auth'
import { clearPhoneChange, keepPhoneChange, PASSWORD_LIMITS, readPhoneChange } from '@/lib/citizen-account'
import { normalizePhone, phoneAlias } from '@/lib/citizens'
import { emailChangeAlertOld, emailChangeCode } from '@/lib/email-change'
import { isEmailAddress, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { accountLogin, emailUsedElsewhere, loginPasswordMatches, phoneUsedElsewhere } from '@/lib/my-account'
import { codeFlow, requestCode, verifyCode } from '@/lib/phone-codes'
import { revalidatePath } from '@/lib/revalidate'
import { markSignedIn } from '@/lib/signed-in-hint'
import { authClient, sb } from '@/lib/supabase'
import { humanCheck } from '@/lib/turnstile'

/**
 * أفعال «حسابي» لحساب الشركة/المعماري (fournisseur): الاسم، كلمة السرّ، النمرة (بكود SMS، نفس مسار الحريف)، والإيميل
 * (= مفتاح الدخول، بكود يمشي للإيميل الجديد وتنبيه للقديم). الحساب ديما من الجلسة (requireSupplier)، موش من الفورمولار؛
 * كلّ فعل يرجع للصفحة بكلمة (#details / #password / #phone / #email).
 */

type Part = 'details' | 'password' | 'phone' | 'email'

/** رسالة فشل إرسال الكود للإيميل: المهلة، الحدّ، ولّا فشل عامّ */
const emailSendFlash = (outcome: string): string => (outcome === 'wait' ? 'code_wait' : outcome === 'limit' ? 'code_too_many' : 'code_send_failed')
const page = (locale: string): string => `/${locale}/fournisseur/compte`
/** `in`: السطر اللي تتحلّ وتقول فيه الكلمة (#part ما يوصلش للخادم) */
const back = (locale: string, part: Part, kind: 'ok' | 'err', code: string): string => withFlash(`${page(locale)}?in=${part}#${part}`, kind, code)

/** «معطياتي»: الاسم واللقب (users.full_name). الحساب من الجلسة */
export async function saveMyAccountNameAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const fullName = str(form, 'full_name').replace(/\s+/g, ' ').slice(0, 120)
  if (fullName.length < 2) redirect(back(locale, 'details', 'err', 'name_required'))
  const { error } = await sb().from('users').update({ full_name: fullName }).eq('id', session.userId)
  if (error) redirect(back(locale, 'details', 'err', 'generic'))
  revalidatePath(`/${locale}/fournisseur`, 'layout')
  redirect(back(locale, 'details', 'ok', 'details_saved'))
}

/** «كلمة السرّ»: الحالية، الجديدة (8–72، نفس «أنشئ حسابك»)، وعاودها. التثبّت على مفتاح الدخول الحقيقي */
export async function setMyAccountPasswordAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const current = String(form.get('current') ?? '')
  const password = String(form.get('password') ?? '')
  if (password.length < PASSWORD_LIMITS.min) redirect(back(locale, 'password', 'err', 'password_short'))
  if (password.length > PASSWORD_LIMITS.max) redirect(back(locale, 'password', 'err', 'password_long'))
  if (password !== String(form.get('password2') ?? '')) redirect(back(locale, 'password', 'err', 'password_mismatch'))

  // جلسة محلولة على جهاز منسي ما تكفيش: الكلمة الحالية قبل كلّ شيء، على إيميل الدخول الحقيقي (يخدم بالإيميل وبالتليفون)
  const login = await accountLogin(session.userId)
  const pw = login.authEmail ? await loginPasswordMatches(login.authEmail, current) : 'wrong'
  if (!login.authEmail || pw !== 'ok') redirect(back(locale, 'password', 'err', pw === 'busy' ? 'password_busy' : 'password_wrong'))
  if (password === current) redirect(back(locale, 'password', 'err', 'password_same'))

  const { error } = await sb().auth.admin.updateUserById(session.userId, { password })
  if (error) redirect(back(locale, 'password', 'err', 'generic'))
  // تبديل الكلمة يسكّر الجلسات الكلّ (هذي زادة): تتحلّ من جديد بالكلمة الجديدة، والأجهزة الأخرى تخرج
  const client = await authClient()
  const { error: signInError } = await client.auth.signInWithPassword({ email: login.authEmail, password })
  if (!signInError) await markSignedIn()
  await audit(session, 'user.password_change', 'user', session.userId, { after: { by: 'settings' } })
  redirect(back(locale, 'password', 'ok', 'password_set'))
}

/**
 * «نمرة التليفون» للشركة/المعماري — نفس مسار الحريف بالضبط (كود SMS، Turnstile، كوكي مشفّرة). الخطوة 1: النمرة الجديدة
 * وكلمة السرّ. النمرة تنفع مفتاح دخول (شركة سجّلت بالتليفون؛ وشركة بالإيميل تنجّم تدخل بنمرة ملفّها)، فلازم تكون موش
 * مستعملة. معرّف الطلب يُحفظ في خانة citizenId متاع الكوكي = session.userId (يتقارن برك). في جهاز التطوير الكود يبان في الصفحة.
 */
export async function requestMyPhoneChangeAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const phone = normalizePhone(str(form, 'phone'))
  if (!phone) redirect(back(locale, 'phone', 'err', 'phone_invalid'))
  const login = await accountLogin(session.userId)
  if (phone === login.phone) redirect(back(locale, 'phone', 'err', 'phone_same'))
  // الكلمة الحالية على مفتاح الدخول الحقيقي (إيميل ولّا alias نمرة): جلسة منسيّة ما تكفيش
  const pw = login.authEmail ? await loginPasswordMatches(login.authEmail, String(form.get('current') ?? '')) : 'wrong'
  if (!login.authEmail || pw !== 'ok') redirect(back(locale, 'phone', 'err', pw === 'busy' ? 'password_busy' : 'password_wrong'))
  if (!(await humanCheck(form))) redirect(back(locale, 'phone', 'err', 'human_check'))
  if (await phoneUsedElsewhere(phone, session.userId)) redirect(back(locale, 'phone', 'err', 'phone_taken'))
  // بلا كود (الإدارة سكّرت الرسائل): الرقم ما يتبدّلش وحدو — الصفحة تقول «كلّمنا»
  if (!(await codeFlow())) redirect(back(locale, 'phone', 'err', 'phone_no_code'))

  const asked = await requestCode({ phone, fullName: null, email: null, next: null, locale })
  if (!asked.ok) redirect(back(locale, 'phone', 'err', asked.error))
  await keepPhoneChange({ codeId: asked.id, citizenId: session.userId, phone })
  redirect(back(locale, 'phone', 'ok', 'code_sent'))
}

/** «عاود ابعثو»: نفس النمرة، كود جديد، بنفس الحدود */
export async function resendMyPhoneChangeAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const kept = await readPhoneChange(session.userId)
  if (!kept) redirect(back(locale, 'phone', 'err', 'phone_restart'))
  if (!(await humanCheck(form))) redirect(back(locale, 'phone', 'err', 'human_check'))
  const asked = await requestCode({ phone: kept.phone, fullName: null, email: null, next: null, locale })
  if (!asked.ok) redirect(back(locale, 'phone', 'err', asked.error))
  await keepPhoneChange({ ...kept, codeId: asked.id })
  redirect(back(locale, 'phone', 'ok', 'code_resent'))
}

/** «بطّل»: النمرة القديمة تقعد */
export async function cancelMyPhoneChangeAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireSupplier(locale)
  await clearPhoneChange()
  redirect(`${page(locale)}?in=phone#phone`)
}

/**
 * الخطوة 2: الكود. صحيح؟ حساب بالتليفون: مفتاح الدخول (alias) يتبدّل أوّلاً، ومعاه users.phone — إن فشل الثاني نتراجعو عن
 * الأوّل. حساب بالإيميل: users.phone برك (النمرة تنفع دخول عبر الملفّ، موش مفتاح auth). النمرة القديمة ما عادش تدخل.
 * السجلّ يشهد بلا الأرقام.
 */
export async function confirmMyPhoneChangeAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const kept = await readPhoneChange(session.userId)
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
  if (await phoneUsedElsewhere(kept.phone, session.userId)) {
    await clearPhoneChange()
    redirect(back(locale, 'phone', 'err', 'phone_taken'))
  }

  const login = await accountLogin(session.userId)
  if (login.byPhone) {
    // مفتاح الدخول أوّلاً: إن كان مستعمل، ما يتبدّل حتّى شيء
    const { error: loginError } = await sb().auth.admin.updateUserById(session.userId, { email: phoneAlias(kept.phone), email_confirm: true })
    if (loginError) {
      await clearPhoneChange()
      redirect(back(locale, 'phone', 'err', /already|exists|registered/i.test(loginError.message) ? 'phone_taken' : 'generic'))
    }
    const { error: userError } = await sb().from('users').update({ phone: kept.phone }).eq('id', session.userId)
    if (userError) {
      // تراجع: مفتاح الدخول يرجع للقديم
      if (login.phone) await sb().auth.admin.updateUserById(session.userId, { email: phoneAlias(login.phone), email_confirm: true })
      await clearPhoneChange()
      redirect(back(locale, 'phone', 'err', 'generic'))
    }
  } else {
    const { error: userError } = await sb().from('users').update({ phone: kept.phone }).eq('id', session.userId)
    if (userError) {
      await clearPhoneChange()
      redirect(back(locale, 'phone', 'err', 'generic'))
    }
  }
  await clearPhoneChange()
  await audit(session, 'user.phone_change', 'user', session.userId, { after: { by: 'sms' } })
  revalidatePath(`/${locale}/fournisseur`, 'layout')
  redirect(back(locale, 'phone', 'ok', 'phone_changed'))
}

/**
 * «إيميل الدخول» للشركة/المعماري — الكود يمشي للإيميل **الجديد** (يثبت أنّه يملكه). الخطوة 1: الإيميل الجديد وكلمة السرّ.
 * يبان الكارت كان لحساب يدخل بالإيميل (حساب بالتليفون ما عندوش إيميل دخول يتبدّل). الإيميل الجديد لازم يكون موش مستعمل.
 */
export async function requestMyEmailChangeAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const email = str(form, 'email').trim().toLowerCase().slice(0, 254)
  if (!isEmailAddress(email)) redirect(back(locale, 'email', 'err', 'email_invalid'))
  const login = await accountLogin(session.userId)
  if (login.byPhone || !login.authEmail) redirect(back(locale, 'email', 'err', 'generic'))
  if (email === login.authEmail.trim().toLowerCase()) redirect(back(locale, 'email', 'err', 'email_same'))
  // الكلمة الحالية على مفتاح الدخول الحقيقي: جلسة منسيّة ما تكفيش
  const pw = await loginPasswordMatches(login.authEmail, String(form.get('current') ?? ''))
  if (pw !== 'ok') redirect(back(locale, 'email', 'err', pw === 'busy' ? 'password_busy' : 'password_wrong'))
  if (await emailUsedElsewhere(email, session.userId)) redirect(back(locale, 'email', 'err', 'email_taken'))

  const outcome = await emailChangeCode({ userId: session.userId, supplierId: session.supplierId, fullName: session.fullName, locale }, email)
  if (outcome !== 'sent') redirect(back(locale, 'email', 'err', emailSendFlash(outcome)))
  redirect(back(locale, 'email', 'ok', 'email_sent'))
}

/** «عاود ابعثو»: نفس الإيميل الجديد المحفوظ مع الطلب الحيّ، كود جديد، بنفس الحدود */
export async function resendMyEmailChangeAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const pending = await pendingUserEmailChange(session.userId)
  if (!pending) redirect(back(locale, 'email', 'err', 'email_restart'))
  const outcome = await emailChangeCode({ userId: session.userId, supplierId: session.supplierId, fullName: session.fullName, locale }, pending.newEmail)
  if (outcome !== 'sent') redirect(back(locale, 'email', 'err', emailSendFlash(outcome)))
  redirect(back(locale, 'email', 'ok', 'email_resent'))
}

/** «بطّل»: الإيميل القديم يقعد، والرمز يُبطل */
export async function cancelMyEmailChangeAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  await cancelUserCodes(session.userId)
  redirect(`${page(locale)}?in=email#email`)
}

/**
 * الخطوة 2: الكود (وصل للإيميل الجديد). صحيح؟ مفتاح الدخول يتبدّل أوّلاً في auth، ومعاه users.email — إن فشل الثاني
 * نتراجعو عن الأوّل. الرمز ما يتعدّى كان بعد النجاح. تنبيهٌ يمشي للإيميل القديم (أمان). السجلّ يشهد بلا العنوان.
 */
export async function confirmMyEmailChangeAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const code = form
    .getAll('code')
    .map((v) => String(v))
    .join('')
    .replace(/\s/g, '')
    .slice(0, 32)
  const claimed = await checkUserEmailCode(session.userId, code)
  if (!claimed) redirect(back(locale, 'email', 'err', 'email_code_invalid'))
  const login = await accountLogin(session.userId)
  if (login.byPhone || !login.authEmail) redirect(back(locale, 'email', 'err', 'generic'))
  const oldEmail = login.authEmail
  if (await emailUsedElsewhere(claimed.newEmail, session.userId)) redirect(back(locale, 'email', 'err', 'email_taken'))

  // مفتاح الدخول أوّلاً: إن كان مستعمل في auth، ما يتبدّل حتّى شيء
  const { error: loginError } = await sb().auth.admin.updateUserById(session.userId, { email: claimed.newEmail, email_confirm: true })
  if (loginError) redirect(back(locale, 'email', 'err', /already|exists|registered/i.test(loginError.message) ? 'email_taken' : 'generic'))
  const { error: userError } = await sb().from('users').update({ email: claimed.newEmail }).eq('id', session.userId)
  if (userError) {
    // تراجع: مفتاح الدخول يرجع للقديم
    await sb().auth.admin.updateUserById(session.userId, { email: oldEmail, email_confirm: true })
    redirect(back(locale, 'email', 'err', 'generic'))
  }
  await spendUserCode(claimed.rowId)
  // تنبيه للإيميل القديم (أمان) — بذل جهد بعد الردّ، ما يوقفش النجاح
  after(() => emailChangeAlertOld({ userId: session.userId, supplierId: session.supplierId, fullName: session.fullName, locale }, oldEmail))
  await audit(session, 'user.email_change', 'user', session.userId, { after: { by: 'email_code' } })
  revalidatePath(`/${locale}/fournisseur`, 'layout')
  redirect(back(locale, 'email', 'ok', 'email_changed'))
}
