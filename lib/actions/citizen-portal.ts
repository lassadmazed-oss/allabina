'use server'

import { randomUUID } from 'node:crypto'
import { after } from 'next/server'
import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { checkCode, checkUserCode, spendCode, spendUserCode } from '@/lib/account-codes'
import { isEmail } from '@/lib/email-core'
import { decideEmail, isAccountIdentifier, normalizeEmail, sameEmail } from '@/lib/password-reset'
import { askAgent, emailAccountCode, emailResetCode, emailUserCode, getResetRequest } from '@/lib/reset-flow'
import { resetAccountForEmail, resetAccountForPhone, resetAccountOf } from '@/lib/reset-accounts'
import { redeemResetSms, sendResetSms } from '@/lib/reset-sms'
import { deviceToken, isKnownDevice, rememberDevice } from '@/lib/citizen-devices'
import { audit } from '@/lib/audit'
import { adoptVisitorBasket, sendDraftWithRequest } from '@/lib/board-draft'
import { STAFF_PASSWORD_MIN, requireCitizen } from '@/lib/auth'
import {
  PASSWORD_MIN,
  citizenCanUpload,
  isApplicationDocumentKind,
  isFamilyStatus,
  isHousingType,
  normalizePhone,
  phoneAlias,
} from '@/lib/citizens'
import { parseDecimal } from '@/lib/format'
import { signupEmailError } from '@/lib/email-check'
import { citizenNext, isEmailAddress, isUuid, opt, str, withFlash } from '@/lib/form'
import { takeFormSlot } from '@/lib/form-limits'
import { toLocale, type Locale } from '@/lib/i18n'
import { cleanEstimateChoices, isEstimateKey, publicStage } from '@/lib/journey'
import { parseWantedStart } from '@/lib/wanted-start'
import { confirmPartnerAccount } from '@/lib/partner-confirm'
import { codeFlow } from '@/lib/phone-codes'
import { choicesFrom, runSimulation, storeSimulation } from '@/lib/simulator-data'
import { clientDoor } from '@/lib/sms'
import { AMENAGEMENT_AREA, BUDGET_MAX, CLOTURE_LENGTH, isPlanWorkKind, isRequestWorkKind, isSpaceKind, isWorkKind } from '@/lib/work-kinds'
import { answerColumns, attachPlan, readPlanAnswers } from '@/lib/request-answers'
import { removeStored } from '@/lib/storage'
import { storeFormFile } from '@/lib/large-files'
import { authClient, sb } from '@/lib/supabase'
import { flushNotificationEmails } from '@/lib/notify-emails'
import { humanCheck } from '@/lib/turnstile'
import { markSignedIn } from '@/lib/signed-in-hint'

/**
 * بوّابة المواطن — كرّاس الشروط §2.1 و§9.
 *
 * الدخول برقم الهاتف وكلمة سرّ (قرار 17/11/2026: لا رمز SMS). ومن نسي
 * كلمته يطلب استرجاعها، فيتّصل به عون ويمليه رمزاً مؤقّتاً.
 *
 * القاعدة التي لا تُكسر: المواطن يتصرّف في **ملفّه هو**. معرّف الملفّ يأتي من
 * الجلسة دائماً، وكلّ مطلب أو وثيقة يُفحص أنّه له قبل أيّ قراءة أو كتابة.
 */


/** حساب توثيق + ملفّ مستخدم + دور «مواطن». يرجع معرّف المستخدم، أو null ويمحو ما بدأه. */
async function createCitizenUser(fullName: string, phone: string, password: string, locale: string): Promise<string | null> {
  const { data: created, error } = await sb().auth.admin.createUser({ email: phoneAlias(phone), password, email_confirm: true })
  if (error || !created.user) return null
  const userId = created.user.id

  const { error: profileError } = await sb().from('users').insert({ id: userId, kind: 'citizen', full_name: fullName, phone, locale })
  const { data: role } = profileError ? { data: null } : await sb().from('roles').select('id').eq('code', 'citoyen').maybeSingle()
  const { error: roleError } = role ? await sb().from('user_roles').insert({ user_id: userId, role_id: role.id }) : { error: new Error('no role') }
  if (profileError || roleError) {
    await sb().auth.admin.deleteUser(userId)
    return null
  }
  return userId
}

// ───────────────────────────────────────────────── التسجيل

export type CitizenSignupState = {
  error?: 'citizen_name' | 'phone_invalid' | 'zone_required' | 'email_required' | 'email_invalid' | 'password_short' | 'password_mismatch' | 'phone_known' | 'form_too_many' | 'form_busy' | 'human_check' | 'generic'
  values?: { fullName: string; phone: string; governorate: string; email: string }
}

export async function citizenSignupAction(_prev: CitizenSignupState, form: FormData): Promise<CitizenSignupState> {
  const locale = toLocale(form.get('locale'))
  // الكود محلول: الحساب يتفتح بالرقم والكود وحدهم، موش بكلمة سرّ (الصفحة تحوّل، والفعل زادة — طلب مباشر
  // ما يفتحش حساب برقم ما ثبتش. السيكيوريتي، 24/11/2026)
  if (await codeFlow()) {
    const asked = str(form, 'next')
    redirect(clientDoor(locale, asked !== '' && citizenNext(asked, locale) === asked ? asked : '', true))
  }
  // «أنشئ حسابك» كيما التصميم (inscription.html، 07/12/2026): الاسم واللقب في خانتين — يتلمّو في اسم واحد، بنفس الفحص
  const fullName = str(form, 'full_name') || `${str(form, 'first')} ${str(form, 'last')}`.trim()
  const values = { fullName, phone: str(form, 'phone'), governorate: str(form, 'governorate_code'), email: str(form, 'email').toLowerCase() }
  const password = String(form.get('password') ?? '')
  const phone = normalizePhone(values.phone)

  if (values.fullName.length < 2) return { error: 'citizen_name', values }
  if (!phone) return { error: 'phone_invalid', values }
  if (!values.governorate) return { error: 'zone_required', values }
  // the e-mail is required (owner 10/12/2026: «make it NECESSARY, even at the account creation phase»)
  const mailError = signupEmailError(values.email)
  if (mailError) return { error: mailError, values }
  if (password.length < PASSWORD_MIN) return { error: 'password_short', values }
  if (password !== String(form.get('password2') ?? '')) return { error: 'password_mismatch', values }

  const { data: gov } = await sb().from('governorates').select('code').eq('code', values.governorate).maybeSingle()
  if (!gov) return { error: 'zone_required', values }

  // السبام (24/11/2026): روبوت عمّر الخانة المخبّية ما يتسجّلش، وحدّ لكلّ جهاز وسقف للنهار
  if (str(form, 'company_url') !== '') return { error: 'generic', values }
  // Cloudflare Turnstile (24/11/2026): إنسان موش روبوت — يتقبل وحدو ما دام المفاتيح موش موجودين
  if (!(await humanCheck(form))) return { error: 'human_check', values }
  const slot = await takeFormSlot('citizen_signup')
  if (slot !== 'ok') return { error: slot === 'busy' ? 'form_busy' : 'form_too_many', values }

  // رقمٌ له ملفّ (بحساب أو بلا حساب): نفس الجواب — الدخول، أو رمزٌ من اللَّبنة.
  // بلا SMS لا شيء يثبت أنّ الكاتب صاحب الرقم، فلا يُربط ملفّ موجود من هنا.
  const { data: existing } = await sb().from('citizens').select('id').eq('phone', phone).maybeSingle()
  if (existing) return { error: 'phone_known', values }

  const userId = await createCitizenUser(values.fullName.slice(0, 120), phone, password, locale)
  if (!userId) return { error: 'phone_known', values }

  const { data: citizen, error } = await sb()
    .from('citizens')
    .insert({ user_id: userId, full_name: values.fullName.slice(0, 120), phone, email: values.email || null, governorate_code: values.governorate, created_by: userId })
    .select('id, ref')
    .single()
  if (error || !citizen) {
    await sb().auth.admin.deleteUser(userId)
    return { error: 'generic', values }
  }

  await audit({ userId, fullName: values.fullName }, 'citizen.signup', 'citizen', citizen.id, { after: { ref: citizen.ref } })
  const client = await authClient()
  const { error: signInError } = await client.auth.signInWithPassword({ email: phoneAlias(phone), password })
  if (!signInError) await markSignedIn()
  await rememberDevice(citizen.id as string)
  // الاختيار بلا حساب (23/11/2026): ما اختاره زائراً يدخل لوحته الآن
  await adoptVisitorBasket(citizen.id)
  redirect(withFlash(citizenNext(str(form, 'next'), locale), 'ok', 'welcome'))
}

// ───────────────────────────────────────────────── كلمة السرّ المنسيّة

/**
 * «نسيت كلمة السرّ» — الخطوة الأولى: الرقم. يُفتح طلب (واحد معلَّق لكلّ رقم) ويُحوَّل صاحبه إلى شاشة
 * «كيفاش تحبّ ترجّع حسابك؟»: رمز على إيميله، أو عون من اللَّبنة يكلّمه (صاحب المشروع، 23/11/2026).
 * الجواب واحد سواء كان للرقم ملفّ أم لا — الصفحة لا تكشف من له ملفّ: رقم بلا ملفّ يأخذ معرّفاً
 * عشوائياً لا طلب وراءه، يمشي في نفس الشاشات، ولا يوصله شيء.
 */
export async function requestPasswordResetAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const page = `/${locale}/client/mot-de-passe`
  // Cloudflare Turnstile (24/11/2026): إنسان موش روبوت — يتقبل وحدو ما دام المفاتيح موش موجودين
  if (!(await humanCheck(form))) redirect(withFlash(page, 'err', 'human_check'))
  // السبام (24/11/2026): حدّ لكلّ جهاز وسقف للنهار، قبل أيّ قراءة — نفس الجواب لكلّ رقم، معروف ولّا لا
  const slot = await takeFormSlot('password_reset')
  if (slot !== 'ok') redirect(withFlash(page, 'err', slot === 'busy' ? 'form_busy' : 'form_too_many'))
  // كتب إيميل (حريف، شركة، مهندس ولّا فريق): الرمز يمشيلو على الإيميل كيما هو مكتوب على حسابو (resetAccountByEmail، أسفله)
  if (isAccountIdentifier(str(form, 'phone'))) return resetAccountByEmail(page, str(form, 'phone'))
  const phone = normalizePhone(str(form, 'phone'))
  if (!phone) redirect(withFlash(page, 'err', 'phone_invalid'))

  let id: string = randomUUID()
  const { data: citizen } = await sb().from('citizens').select('id').eq('phone', phone).maybeSingle()
  // شركة ولّا مهندس بلا ملفّ حريف (تسجّل بالإيميل، والرقم على ملفّ الشركة): نفس الطلب بلا ملفّ — الرمز لإيميل حسابو
  const company = citizen ? null : await resetAccountForPhone(phone)
  if (citizen || company) {
    // طلبٌ معلَّق واحد لكلّ رقم: إعادة الإرسال لا تملأ القائمة
    const { data: pending } = await sb().from('password_reset_requests').select('id').eq('phone', phone).eq('status', 'pending').order('created_at', { ascending: false }).limit(1).maybeSingle()
    const { data: created } = pending ? { data: pending } : await sb().from('password_reset_requests').insert({ phone, citizen_id: citizen?.id ?? null }).select('id').single()
    if (created?.id) id = created.id as string
  }
  const done = `${page}?demande=${id}`
  redirect(done)
}

/**
 * «رمز على إيميلي»: الرمز يمشي وحده للإيميل المسجَّل في الحساب فقط (lib/password-reset.ts). إيميل آخر،
 * أو بلا إيميل مسجّل: يُحفظ في الطلب والفريق يُبلَّغ — عون يتأكّد منه بالتليفون ثمّ يبعثه بضغطة.
 * كلّ شيء بعد الردّ (`after`): نفس الشاشة ونفس الوقت في كلّ الحالات، فلا يُعرف من الجواب أيّ إيميل مسجّل.
 */
export async function resetByEmailAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const page = `/${locale}/client/mot-de-passe`
  const id = str(form, 'demande')
  if (!isUuid(id)) redirect(page)
  const email = normalizeEmail(str(form, 'email'))
  if (!isEmail(email)) redirect(withFlash(`${page}?demande=${id}&etape=email`, 'err', 'email_invalid'))
  // السبام (24/11/2026): كلّ ضغطة هنا تنجّم تبعث إيميل ولّا تنبّه الفريق — نفس حدّ «نسيت كلمة السرّ»
  // Cloudflare Turnstile (24/11/2026): إنسان موش روبوت — يتقبل وحدو ما دام المفاتيح موش موجودين
  if (!(await humanCheck(form))) redirect(withFlash(`${page}?demande=${id}&etape=email`, 'err', 'human_check'))
  const slot = await takeFormSlot('password_reset')
  if (slot !== 'ok') redirect(withFlash(`${page}?demande=${id}&etape=email`, 'err', slot === 'busy' ? 'form_busy' : 'form_too_many'))
  // «نحبّ حلّ أسرع»: هل هذا المتصفّح دخل لهذا الحساب قبل؟ الكعكة تُقرأ هنا، قبل الردّ
  const token = await deviceToken()

  after(async () => {
    try {
      const request = await getResetRequest(id)
      // طلب غير موجود أو عولج (ورقم بلا ملفّ ولا شركة لا طلب له): لا شيء يُبعث
      if (!request || request.status !== 'pending') return
      if (!request.citizen) {
        // شركة ولّا مهندس بلا ملفّ حريف: الرمز يمشي كان الإيميل المكتوب مكتوب على حسابو (ملفّ الشركة ولّا الدخول)،
        // ويتكتب مع الرقم. القائمة متاع الفريق فيها ملفّات الحرفاء برك: ما فمّاش عون، ورقم الشركة تحت الشاشة
        const account = await resetAccountForPhone(request.phone)
        const outcome = account ? await emailUserCode(account, email, 'phone') : 'none'
        await sb()
          .from('password_reset_requests')
          .update(outcome === 'sent' ? { channel: 'email', email, code_sent_at: new Date().toISOString(), code_sends: request.code_sends + 1 } : { channel: 'email', email })
          .eq('id', id)
          .eq('status', 'pending')
        return
      }
      const knownDevice = await isKnownDevice(request.citizen.id, token)
      // الإيميل المسجّل: اللي على ملفّ الحريف، ولّا إيميل حقيقي آخر على نفس الحساب (ملفّ الشركة، إيميل الدخول) كي
      // يكون هو اللي تكتب — الشركة اللي تسجّلت بالرقم ينجّم يكون إيميلها على ملفّ الشركة برك
      const owner = request.citizen.userId ? await resetAccountOf(request.citizen.userId) : null
      const accountEmail = owner?.emails.find((e) => sameEmail(e, email)) ?? request.citizen.email
      const decision = decideEmail({ accountEmail, typedEmail: email, knownDevice, sends: request.code_sends, lastSentAt: request.code_sent_at, now: Date.now() })
      if (decision === 'wait') return
      let sent = false
      if (decision === 'send' || decision === 'send_new') {
        // المسجّل يأخذ رمزه على عنوان الحساب؛ والجديد — من جهاز معروف، لحساب بلا إيميل — على ما كتبه
        const to = decision === 'send' ? (accountEmail as string) : email
        sent = (await emailResetCode(request.citizen, to, request.citizen.locale, null)) === 'sent'
        if (sent) await sb().from('password_reset_requests').update({ channel: 'email', email, code_sent_at: new Date().toISOString(), code_sends: request.code_sends + 1 }).eq('id', id).eq('status', 'pending')
      }
      // ما مشاش وحده (إيميل آخر، بلا إيميل مسجّل، الإيميل ما خرجش، أو استُنفدت الإعادات): عون يتأكّد ويكمّل
      if (!sent) {
        await sb().from('password_reset_requests').update({ channel: 'email', email }).eq('id', id).eq('status', 'pending')
        await askAgent({ ...request, email })
        await flushNotificationEmails()
      }
    } catch {
      // الإيميل لا يكسر الصفحة: الطلب مسجَّل، والفريق يراه في قائمته
    }
  })
  const done = `${page}?demande=${id}&etape=code&via=email`
  redirect(done)
}

/** «عون من اللَّبنة يكلّمني»: الفريق يُبلَّغ (إشعار وإيميل)، مرّة واحدة لكلّ طلب */
export async function resetByAgentAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const page = `/${locale}/client/mot-de-passe`
  const id = str(form, 'demande')
  if (!isUuid(id)) redirect(page)
  // Cloudflare Turnstile (24/11/2026): إنسان موش روبوت — يتقبل وحدو ما دام المفاتيح موش موجودين
  if (!(await humanCheck(form))) redirect(withFlash(`${page}?demande=${id}`, 'err', 'human_check'))
  const slot = await takeFormSlot('password_reset')
  if (slot !== 'ok') redirect(withFlash(`${page}?demande=${id}`, 'err', slot === 'busy' ? 'form_busy' : 'form_too_many'))

  after(async () => {
    try {
      const request = await getResetRequest(id)
      if (!request || request.status !== 'pending' || !request.citizen) return
      await askAgent(request)
      await flushNotificationEmails()
    } catch {
      // الطلب مسجَّل في قائمة الفريق على كلّ حال
    }
  })
  const done = `${page}?demande=${id}&etape=agent`
  redirect(done)
}

/**
 * «كود SMS على نمرتي»: الكود يمشي لرقم الطلب، كان متاعو حساب يدخل بالرقم (lib/reset-sms.ts → smsResetAccount). نفس
 * حدود الأكواد، ونفس الشاشة لرقم بلا حساب (معرّف عشوائي، وما تخرج حتّى رسالة): ما يتعرفش من الجواب شكون عندو حساب.
 */
export async function resetBySmsAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const page = `/${locale}/client/mot-de-passe`
  const id = str(form, 'demande')
  if (!isUuid(id)) redirect(page)
  if (!(await humanCheck(form))) redirect(withFlash(`${page}?demande=${id}`, 'err', 'human_check'))
  const slot = await takeFormSlot('password_reset')
  if (slot !== 'ok') redirect(withFlash(`${page}?demande=${id}`, 'err', slot === 'busy' ? 'form_busy' : 'form_too_many'))
  const request = await getResetRequest(id)
  // طلب موجود ومعلّق وله حساب يدخل بالرقم → نبعثو الكود. غير هكّا (رقم بلا حساب، طلب غير موجود، عُولج) → معرّف
  // عشوائي، ما تخرج حتّى رسالة، ونفس شاشة الكود: ما يتعرفش من الجواب شكون عندو حساب (كيما resetByEmailAction)
  const sent = request && request.status === 'pending' ? await sendResetSms(request.phone, locale) : null
  // غلطة الأكواد (يستنّى، السقف…) تبان على شاشة الاختيار — نفس باب الكود في بقيّة الموقع
  if (sent && 'error' in sent) redirect(withFlash(`${page}?demande=${id}`, 'err', sent.error))
  const smsId = sent && 'id' in sent ? sent.id : randomUUID()
  redirect(`${page}?demande=${id}&etape=sms&via=sms&sms=${smsId}`)
}

export type RedeemState = {
  error?: 'phone_invalid' | 'email_invalid' | 'password_short' | 'password_short_staff' | 'password_mismatch' | 'account_code_invalid' | 'form_too_many' | 'form_busy' | 'generic'
  phone?: string
}

// ───────────────────────────────────────────────── رمز على إيميل الحساب («إيه، زيدهم» 23/11، كلّ الحسابات 10/12/2026)

/**
 * كتب إيميل — حريف، شركة، مهندس ولّا فريق: الرمز يمشي للإيميل كيما هو مكتوب على حسابو (lib/reset-flow.ts)، عمرو ما
 * يمشي للاسم المستعار متاع الرقم. نفس الشاشة لإيميل بحساب ولّا بلاش، والبعث بعد الردّ: الصفحة لا تكشف أيّ إيميل عندو حساب.
 */
async function resetAccountByEmail(page: string, typed: string): Promise<never> {
  const email = normalizeEmail(typed)
  if (!isEmail(email)) redirect(withFlash(page, 'err', 'email_invalid'))
  after(async () => {
    try {
      await emailAccountCode(email)
    } catch {
      // نفس الجواب على كلّ حال؛ رقم الشركة تحت النتيجة
    }
  })
  redirect(`${page}?etape=code&via=compte`)
}

/**
 * رمز الإيميل + كلمة سرّ جديدة لحساب (حريف، شركة، مهندس ولّا فريق)، لقيناه من اللي كتبو: الإيميل (المكتوب على الحساب)،
 * ولّا الرقم متاع شركة بلا ملفّ حريف — نفس الطريقة اللي لقيناه بيها وقت بعثنا الرمز (lib/reset-accounts.ts).
 * الرمز يتثبّت منه قبل قاعدة الطول (12 حرف للفريق): الطول ما يكشفش من هو عضو فريق، ورمز صحيح مع كلمة قصيرة يبقى
 * صالح. يُستهلك قبل التبديل، مرّة واحدة. الكلمة الجديدة على الحساب نفسو: تخدم بالرقم وبالإيميل.
 */
async function redeemAccountCode(locale: Locale, raw: string, code: string, password: string, password2: string): Promise<RedeemState> {
  const byMail = isAccountIdentifier(raw)
  const email = byMail ? normalizeEmail(raw) : null
  const phone = byMail ? null : normalizePhone(raw)
  if (email !== null && !isEmail(email)) return { error: 'email_invalid', phone: raw }
  if (!byMail && !phone) return { error: 'phone_invalid', phone: raw }
  if (password.length < PASSWORD_MIN) return { error: 'password_short', phone: raw }
  if (password !== password2) return { error: 'password_mismatch', phone: raw }

  // إيميل ولّا رقم بلا حساب، حساب موقوف، ورمز خاطئ: نفس الجواب
  const account = email !== null ? await resetAccountForEmail(email) : await resetAccountForPhone(phone as string)
  if (!account) return { error: 'account_code_invalid', phone: raw }
  const codeRow = await checkUserCode(account.userId, code)
  if (!codeRow) return { error: 'account_code_invalid', phone: raw }
  if (account.kind === 'staff' && password.length < STAFF_PASSWORD_MIN) return { error: 'password_short_staff', phone: raw }
  if (!(await spendUserCode(codeRow))) return { error: 'account_code_invalid', phone: raw }

  // شريك ما أكّدش إيميلو: الرمز وصلو على إيميل مكتوب على حسابو — هذا تأكيد، والكلمة الجديدة تعوّض اللي
  // تكتبت وقت التسجيل (تأكيد الإيميل، 24/11/2026)
  if (account.kind === 'supplier' && account.supplierId) await confirmPartnerAccount(account.supplierId, { welcome: true })

  // كلمة اختارها هو: تُنهي صفة «مؤقّتة» إن كانت
  const { error } = await sb().auth.admin.updateUserById(account.userId, { password, app_metadata: { temp_password: false } })
  if (error) return { error: 'generic', phone: raw }
  await audit({ userId: account.userId, fullName: account.fullName }, 'user.password_reset', 'user', account.userId)
  // طلبات «نسيت» المعلّقة متاعو تتسكّر (ملفّ الحريف، ولّا رقم الشركة)
  const handled = { status: 'handled', handled_at: new Date().toISOString() }
  if (account.citizenId) await sb().from('password_reset_requests').update(handled).eq('citizen_id', account.citizenId).eq('status', 'pending')
  if (phone) await sb().from('password_reset_requests').update(handled).eq('phone', phone).eq('status', 'pending')

  // الجلسة بإيميل الدخول كيما هو عند خادم التوثيق: الاسم المستعار للحساب اللي تعمل بالرقم، وإلّا إيميلو
  const login = (await sb().auth.admin.getUserById(account.userId)).data.user?.email ?? null
  const client = await authClient()
  const signedIn = login ? !(await client.auth.signInWithPassword({ email: login, password })).error : false
  if (signedIn) await markSignedIn()
  redirect(withFlash(account.kind === 'staff' ? `/${locale}/admin/compte` : account.kind === 'supplier' ? `/${locale}/fournisseur/entreprise` : `/${locale}/client`, 'ok', 'password_set'))
}

/**
 * كود SMS + كلمة سرّ جديدة: الكود يثبت إنّ الكاتب صاحب الرقم، فيرجّع كلمة سرّ الحساب اللي يدخل بالرقم (حريف، ولّا شركة/
 * مهندس تسجّل بالرقم — موش فريق). الكلمة تتفحص أوّلاً، ثمّ الكود (يُستهلك مرّة). رقم ثبت لأوّل مرّة: takeBack سكّر ما
 * خلّاه اللي فتح الحساب قبل. الكلمة الجديدة على الحساب نفسو، والجلسة بالاسم المستعار متاع الرقم.
 */
async function redeemSmsCode(locale: Locale, smsId: string, rawPhone: string, code: string, password: string, password2: string): Promise<RedeemState> {
  const phone = normalizePhone(rawPhone)
  if (!phone) return { error: 'phone_invalid', phone: rawPhone }
  if (password.length < PASSWORD_MIN) return { error: 'password_short', phone: rawPhone }
  if (password !== password2) return { error: 'password_mismatch', phone: rawPhone }

  // الكود يثبت الرقم ويرجّع الحساب (يُستهلك مرّة). رقم بلا حساب، كود خاطئ، منتهٍ: نفس الجواب
  const redeemed = await redeemResetSms(smsId, phone, code)
  if (!redeemed) return { error: 'account_code_invalid', phone: rawPhone }
  const { account, emailRemoved } = redeemed

  const { error } = await sb().auth.admin.updateUserById(account.userId, { password, app_metadata: { temp_password: false } })
  if (error) return { error: 'generic', phone: rawPhone }
  await audit({ userId: account.userId, fullName: account.fullName }, 'user.password_reset', 'user', account.userId)
  await sb().from('password_reset_requests').update({ status: 'handled', handled_at: new Date().toISOString() }).eq('phone', phone).eq('status', 'pending')

  const client = await authClient()
  if (!(await client.auth.signInWithPassword({ email: phoneAlias(phone), password })).error) await markSignedIn()
  await rememberDevice(account.citizenId)
  // شركة ولّا مهندس تسجّل بالرقم → صفحة الشركة؛ وإلّا فضاء الحريف (الفريق محيّد في smsResetAccount)
  const dest = account.kind === 'supplier' ? `/${locale}/fournisseur/entreprise` : `/${locale}/client`
  redirect(withFlash(dest, 'ok', emailRemoved ? 'welcome_email_removed' : 'password_set'))
}

/** الرمز الذي أملاه العون + كلمة سرّ جديدة. به يُفعَّل حساب ملفٍّ فتحته الإدارة، أو تُسترجَع كلمة منسيّة. */
export async function redeemCodeAction(_prev: RedeemState, form: FormData): Promise<RedeemState> {
  const locale = toLocale(form.get('locale'))
  const rawPhone = str(form, 'phone')
  const phone = normalizePhone(rawPhone)
  // خانة وحدة ولّا ثمانية بنفس الاسم (شاشة الرمز متاع التصميم، 07/12/2026): الأرقام تتلمّ
  const code = form
    .getAll('code')
    .map((v) => (typeof v === 'string' ? v : ''))
    .join('')
    .replace(/\s/g, '')
    .slice(0, 32)
  const password = String(form.get('password') ?? '')

  const slot = await takeFormSlot('password_reset')
  if (slot !== 'ok') return { error: slot === 'busy' ? 'form_busy' : 'form_too_many', phone: rawPhone }

  // كتب إيميل: الرمز وصلو على إيميل مكتوب على حسابو
  if (isAccountIdentifier(rawPhone)) return redeemAccountCode(locale, rawPhone, code, password, String(form.get('password2') ?? ''))
  if (!phone) return { error: 'phone_invalid', phone: rawPhone }
  if (password.length < PASSWORD_MIN) return { error: 'password_short', phone: rawPhone }
  if (password !== String(form.get('password2') ?? '')) return { error: 'password_mismatch', phone: rawPhone }

  // كود SMS: مسار منفصل — خانة مخفيّة `sms` فيها معرّف طلب الكود؛ الكود يثبت الرقم ويرجّع الحساب اللي يدخل بيه
  const smsId = str(form, 'sms')
  if (isUuid(smsId)) return redeemSmsCode(locale, smsId, rawPhone, code, password, String(form.get('password2') ?? ''))

  const { data: citizen } = await sb().from('citizens').select('id, user_id, full_name, email').eq('phone', phone).maybeSingle()
  // رقم بلا ملفّ حريف: شركة ولّا مهندس (الرمز وصلو على إيميل حسابو)، ولّا رقم غير معروف — نفس الجواب مع الرمز الخاطئ
  if (!citizen) return redeemAccountCode(locale, rawPhone, code, password, String(form.get('password2') ?? ''))
  const checked = await checkCode(citizen.id as string, code)
  if (!checked.ok) return { error: 'account_code_invalid', phone: rawPhone }

  let userId = citizen.user_id as string | null
  const ownerRow = userId ? (await sb().from('users').select('kind').eq('id', userId).maybeSingle()).data : null
  if (ownerRow?.kind === 'staff' && password.length < STAFF_PASSWORD_MIN) return { error: 'password_short_staff', phone: rawPhone }
  if (!(await spendCode(checked.rowId))) return { error: 'account_code_invalid', phone: rawPhone }

  if (userId) {
    const { error } = await sb().auth.admin.updateUserById(userId, { password, app_metadata: { temp_password: false } })
    if (error) return { error: 'generic', phone: rawPhone }
  } else {
    // ملفّ فتحته الإدارة: الرمز يثبت أنّ العون تثبّت من صاحبه — يُنشأ الحساب ويُربط
    userId = await createCitizenUser(citizen.full_name as string, phone, password, locale)
    if (!userId) return { error: 'generic', phone: rawPhone }
    const { error } = await sb().from('citizens').update({ user_id: userId }).eq('id', citizen.id).is('user_id', null)
    if (error) {
      await sb().auth.admin.deleteUser(userId)
      return { error: 'generic', phone: rawPhone }
    }
  }

  // الرمز وصلو على إيميل واستعملو: الصندوق صندوقو — يتسجّل في ملفّو. العنوان هو اللي تحفظ مع الرمز وقت
  // مشى (من جهاز معروف لحساب بلا إيميل، ولّا عون تأكّد بالتليفون)، موش اللي مكتوب في الطلب توّا: الطلب ينجم
  // يكتب فيه أيّ واحد يعرف الرقم (السيكيوريتي، 24/11/2026). إيميل الملفّ ما يتبدّلش بإيميل آخر مكتوب على نفس
  // الحساب (ملفّ الشركة، الدخول): الزوز متاعو، والاثنين يدخل بيهم (10/12/2026)
  const otherFileEmail = Boolean(citizen.email) && Boolean(userId && (await resetAccountOf(userId))?.emails.some((e) => sameEmail(e, checked.sentTo)))
  if (checked.sentTo && !sameEmail(citizen.email as string | null, checked.sentTo) && !otherFileEmail) {
    await sb().from('citizens').update({ email: checked.sentTo }).eq('id', citizen.id)
  }

  await sb()
    .from('password_reset_requests')
    .update({ status: 'handled', handled_at: new Date().toISOString() })
    .eq('phone', phone)
    .eq('status', 'pending')
  await audit({ userId, fullName: citizen.full_name as string }, checked.purpose === 'activation' ? 'citizen.account_activate' : 'citizen.password_reset', 'citizen', citizen.id as string)

  const client = await authClient()
  const { error: signInError } = await client.auth.signInWithPassword({ email: phoneAlias(phone), password })
  if (!signInError) await markSignedIn()
  await rememberDevice(citizen.id as string)
  // عضو فريق جاء من حساب عادي (24/11/2026): يرجع لـ«حسابي» في الإدارة، موش لفضاء الحريف. شركة ولّا مهندس تسجّل
  // بالرقم (المدير، 10/12/2026): لصفحة الشركة، كيما كي يرجّعها بالإيميل
  const { data: owner } = await sb().from('users').select('kind').eq('id', userId).maybeSingle()
  redirect(withFlash(owner?.kind === 'staff' ? `/${locale}/admin/compte` : owner?.kind === 'supplier' ? `/${locale}/fournisseur/entreprise` : `/${locale}/client`, 'ok', 'password_set'))
}

/**
 * النموذج التكميلي (§9): الوضعية العائلية والمالية كما يصرّح بها هو — حين
 * يطلبها الفريق لمطلبٍ صار جدّياً، لا عند الإيداع (قرار 17/11/2026).
 *
 * القاعدة ترفض الكتابة إن لم تُطلب التكملة لهذا المطلب، أو لم يكن مطلبه.
 */
export async function submitComplementAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  // الإشعارات (21/11/2026): الإيميلات التي كتبتها القاعدة لهذا الحدث تُبعث بعد الردّ
  after(() => flushNotificationEmails())
  const session = await requireCitizen(locale)
  const requestId = str(form, 'request_id')
  if (!isUuid(requestId)) redirect(withFlash(`/${locale}/client`, 'err', 'not_found'))
  const tracking = `/${locale}/client/demandes/${requestId}`
  const page = `${tracking}/complement`

  const amount = (key: string): number | null | 'bad' => {
    const raw = str(form, key)
    if (!raw) return null
    const n = parseDecimal(raw)
    return n === null || n < 0 || n > 1_000_000_000 ? 'bad' : n
  }
  const family = str(form, 'family_status')
  const dependentsRaw = str(form, 'dependents')
  const dependents = dependentsRaw ? Number.parseInt(dependentsRaw, 10) : null
  const values = { income: amount('income'), spouse_income: amount('spouse_income'), charges: amount('charges'), personal_contribution: amount('personal_contribution') }
  if (family && !isFamilyStatus(family)) redirect(withFlash(page, 'err', 'generic'))
  if (dependents !== null && (!Number.isFinite(dependents) || dependents < 0 || dependents > 30)) redirect(withFlash(page, 'err', 'quantity_invalid'))
  if (Object.values(values).includes('bad')) redirect(withFlash(page, 'err', 'amount_invalid'))

  const { error } = await sb().rpc('submit_citizen_details', {
    p_request: requestId,
    p_citizen: session.citizenId,
    p_family: family || null,
    p_dependents: dependents,
    p_income: values.income,
    p_spouse_income: values.spouse_income,
    p_charges: values.charges,
    p_contribution: values.personal_contribution,
    p_actor: session.userId,
  })
  if (error) {
    const code = error.message.includes('not requested') ? 'details_not_requested' : error.message.includes('closed') ? 'request_closed' : error.message.includes('not found') ? 'not_found' : 'generic'
    redirect(withFlash(code === 'not_found' ? `/${locale}/client` : tracking, 'err', code))
  }

  // السجلّ يشهد أنّه كمّل — ولا يحمل أرقامه
  await audit(session, 'request.details_submit', 'housing_request', requestId)
  revalidatePath(tracking)
  redirect(withFlash(tracking, 'ok', 'details_submitted'))
}

// ───────────────────────────────────────────────── المحاكاة والمطلب

/** مدخلات التقدير كما يكتبها المحاكي في عنوانه — ومعها `opt_<رمز>` لكلّ خيار و`h_…` للحاسبة الذكية (isEstimateKey) */
const ESTIMATE_INPUTS = ['type', 'area', 'floors', 'stage', 'method']

/** يحفظ محاكاة في ملفّه — محسوبة هنا من مدخلاتها، لا من مجموعٍ يرسله المتصفّح */
export async function saveSimulationAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  // الخطأ يرجع إلى نفس النتيجة بمدخلاتها، لا إلى محاكٍ فارغ
  const inputs = new URLSearchParams([['kind', 'construction'], ...[...form.entries()].filter(([k, v]) => typeof v === 'string' && (ESTIMATE_INPUTS.includes(k) || isEstimateKey(k))).map(([k, v]) => [k, String(v)] as [string, string])])
  const simulator = `/${locale}/simulateur?${inputs.toString()}`

  const run = await runSimulation({ type: form.get('type'), stage: form.get('stage'), area: form.get('area'), floors: form.get('floors'), choices: choicesFrom(form), method: form.get('method'), normalOnly: true })
  if (!run.ok) redirect(`${withFlash(simulator, 'err', run.reason === 'unpublished' ? 'simulator_closed' : 'simulator_invalid')}#sim-steps`)

  const id = await storeSimulation(session.citizenId, run)
  if (!id) redirect(`${withFlash(simulator, 'err', 'generic')}#sim-steps`)

  // «transmettre son projet à AL LABINA pour étude technique» (§6.3)
  if (str(form, 'then') === 'request') redirect(`/${locale}/client/demandes/nouvelle?simulation=${id}`)
  redirect(withFlash(`/${locale}/client`, 'ok', 'simulation_saved'))
}


export async function depositRequestAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  // الإشعارات (21/11/2026): الإيميلات التي كتبتها القاعدة لهذا الحدث تُبعث بعد الردّ
  after(() => flushNotificationEmails())
  const session = await requireCitizen(locale)
  const workKind = str(form, 'work_kind') || 'construction'
  const simulationId = str(form, 'simulation_id')
  const offerId = str(form, 'offer_id')
  const modelId = str(form, 'model_id')
  // من التقدير مباشرة («ابعث مطلبك توّا»، 23/11/2026): داره كما حسبها تصل في النموذج بأسماء المحاكي،
  // ويُعاد الحساب هنا — لا مجموع يُقرأ من المتصفّح
  const fromEstimate = workKind === 'construction' && str(form, 'from_estimate') === '1' && !simulationId && !offerId && !modelId
  // الخطأ يرجع إلى نفس الشاشة: نفس النوع، ونفس المحاكاة أو العرض أو النموذج — أو نفس التقدير بمدخلاته
  const again = new URLSearchParams()
  if (simulationId) again.set('simulation', simulationId)
  else if (offerId) again.set('offre', offerId)
  else if (modelId) again.set('modele', modelId)
  else if (isRequestWorkKind(workKind)) again.set('travaux', workKind)
  // ومعها اختيارات الحاسبة (`h_…`، أوديت 05/12/2026): قبل كانت تضيع والتقدير يرجع بالاختيارات العادية
  if (fromEstimate) for (const [key, value] of form.entries()) if (typeof value === 'string' && (ESTIMATE_INPUTS.includes(key) || isEstimateKey(key))) again.set(key, value)
  const page = `/${locale}/client/demandes/nouvelle${again.size ? `?${again.toString()}` : ''}`
  if (!isRequestWorkKind(workKind)) redirect(withFlash(page, 'err', 'generic'))
  const onPlan = isPlanWorkKind(workKind)
  const house = workKind === 'construction'

  const run = fromEstimate ? await runSimulation({ type: form.get('type'), stage: form.get('stage'), area: form.get('area'), floors: form.get('floors'), choices: choicesFrom(form), method: form.get('method'), normalOnly: true }) : null
  if (run && !run.ok) redirect(withFlash(page, 'err', run.reason === 'unpublished' ? 'simulator_closed' : 'simulator_invalid'))

  // «السور بالمتر لينيير»، و«الأميناجمون» بلا أشغال كبرى (20/11/2026): نوع السكن «آخر»
  const shopOrFence = workKind !== 'construction'
  const type = shopOrFence ? 'autre' : run ? run.type : str(form, 'housing_type')
  const governorate = str(form, 'governorate_code')
  const areaRaw = workKind === 'cloture' ? '' : str(form, 'desired_area_m2')
  const area = run ? run.input.area : areaRaw ? parseDecimal(areaRaw) : null
  const level = shopOrFence ? '' : str(form, 'finishing_level_code')
  const linear = workKind === 'cloture' ? parseDecimal(str(form, 'linear_meters')) : null
  const spaceKind = workKind === 'amenagement' ? str(form, 'space_kind') : ''
  if (!isHousingType(type)) redirect(withFlash(page, 'err', 'housing_type'))
  if (!governorate) redirect(withFlash(page, 'err', 'zone_required'))
  if (!run && areaRaw && (area === null || area <= 0 || area > 100000)) redirect(withFlash(page, 'err', 'area_invalid'))
  if (workKind === 'cloture' && (linear === null || linear < CLOTURE_LENGTH.min || linear > CLOTURE_LENGTH.max)) redirect(withFlash(page, 'err', 'cloture_length'))
  if (workKind === 'amenagement' && !isSpaceKind(spaceKind)) redirect(withFlash(page, 'err', 'space_kind'))
  if (workKind === 'amenagement' && (area === null || area < AMENAGEMENT_AREA.min || area > AMENAGEMENT_AREA.max)) redirect(withFlash(page, 'err', 'area_invalid'))
  if (shopOrFence && (simulationId || offerId || modelId)) redirect(withFlash(page, 'err', 'generic'))

  // «قدّاش عندك للبداية؟» — لكلّ نوع، اختياري
  const budgetRaw = str(form, 'budget_amount')
  const budget = budgetRaw ? parseDecimal(budgetRaw) : null
  if (budgetRaw && (budget === null || budget < 0 || budget > BUDGET_MAX)) redirect(withFlash(page, 'err', 'amount_invalid'))

  // على البلان: الطوابق كما كتبها. ودار من التقدير: طوابقها كما حُسبت
  const floorsRaw = onPlan ? str(form, 'floors') : ''
  const floors = run ? run.input.floors : floorsRaw ? Number.parseInt(floorsRaw, 10) : null
  if (floorsRaw && (floors === null || !Number.isFinite(floors) || floors < 1 || floors > 50)) redirect(withFlash(page, 'err', 'quantity_invalid'))
  // «عندك بلان؟ عندك معماري؟» — على البلان، ولكلّ مطلب بناء دار منذ 23/11/2026 (lib/request-answers.ts):
  // المدينة، البلان (يُخزَّن هنا ويُربط بالمطلب بعد فتحه)، والمعماري من الدليل الظاهر وحده
  const asked = onPlan || house ? await readPlanAnswers(form, { architect: house }) : null
  if (asked && !asked.ok) redirect(withFlash(page, 'err', asked.error))
  const answers = asked ? asked.answers : null

  // المحاكاة المرفقة: من محاكاته هو
  if (simulationId) {
    if (!isUuid(simulationId)) redirect(withFlash(page, 'err', 'not_found'))
    const { data: mine } = await sb().from('housing_simulations').select('id').eq('id', simulationId).eq('citizen_id', session.citizenId).maybeSingle()
    if (!mine) redirect(withFlash(page, 'err', 'not_found'))
  }

  // العرض الذي جاء منه: منشورٌ فعلاً
  if (offerId) {
    if (!isUuid(offerId)) redirect(withFlash(page, 'err', 'not_found'))
    const { data: offer } = await sb().from('housing_offers').select('id').eq('id', offerId).eq('status', 'published').maybeSingle()
    if (!offer) redirect(withFlash(page, 'err', 'not_found'))
  }

  // النموذج الذي أعجبه: منشورٌ فعلاً
  if (modelId) {
    if (!isUuid(modelId)) redirect(withFlash(page, 'err', 'not_found'))
    const { data: model } = await sb().from('house_models').select('id').eq('id', modelId).eq('status', 'published').maybeSingle()
    if (!model) redirect(withFlash(page, 'err', 'not_found'))
  }

  // تقديره هو يُحفظ في ملفّه ويُرفق بالمطلب: المرحلة، الطريقة، الطوابق والمدى
  const estimateId = run ? await storeSimulation(session.citizenId, run) : null
  if (run && !estimateId) redirect(withFlash(page, 'err', 'generic'))

  const { data, error } = await sb().rpc('create_housing_request', {
    p_citizen: session.citizenId,
    p_type: type,
    p_gov: governorate,
    p_area: area,
    p_level: level || null,
    p_description: opt(form, 'description'),
    p_actor: session.userId,
  })
  if (error || !data) redirect(withFlash(page, 'err', 'generic'))
  if (simulationId || estimateId || offerId || modelId || shopOrFence || budget !== null || answers || floors !== null) {
    await sb()
      .from('housing_requests')
      .update({
        ...(simulationId || estimateId ? { simulation_id: simulationId || estimateId } : {}),
        ...(offerId ? { offer_id: offerId } : {}),
        ...(modelId ? { model_id: modelId } : {}),
        ...(workKind === 'cloture' ? { work_kind: 'cloture', linear_meters: linear } : {}),
        ...(workKind === 'amenagement' ? { work_kind: 'amenagement', space_kind: spaceKind } : {}),
        ...(onPlan ? { work_kind: workKind } : {}),
        ...(floors !== null ? { floors } : {}),
        ...(answers ? answerColumns(answers) : {}),
        ...(budget !== null ? { budget_amount: budget } : {}),
      })
      .eq('id', data)
      .eq('citizen_id', session.citizenId)
  }

  // البلان المرفوع: وثيقة «بلان» في مطلبه، كما يرفعها من صفحة المطلب
  await attachPlan(String(data), answers?.plan ?? null, session.userId)

  // «وقتاش تحبّ تبدا؟» (V4، 07/12/2026): شهر من هذا الشهر إلى 24 بعده، وإلّا «ما نعرفش توّا»
  const wantedStart = parseWantedStart(str(form, 'wanted_start'))
  if (wantedStart) await sb().from('housing_requests').update({ wanted_start: wantedStart }).eq('id', data).eq('citizen_id', session.citizenId)

  // ما اختاره في لوحته يمشي مع المطلب (V4، الحلقة المغلقة): داره كما حسبها هنا، ثمّ تتجمّد اللوحة بقطعها ورقم المطلب
  if (run?.ok) {
    const stage = publicStage(run.stage)
    const sent = await sendDraftWithRequest(session.citizenId, String(data), {
      housing_type: run.type,
      area_m2: run.input.area,
      floors: run.input.floors,
      construction_method: run.method?.code ?? null,
      completion_stage: stage,
      estimate_choices: stage ? cleanEstimateChoices(form) : null,
    })
    if (sent) await audit(session, 'board.send', 'client_project', sent.projectId, { after: { request: String(data), choices: sent.lines, from: 'estimate' } })
  }

  await audit(session, 'request.deposit', 'housing_request', String(data))
  redirect(withFlash(`/${locale}/client/demandes/${data}`, 'ok', 'request_deposited'))
}

export async function uploadMyDocumentAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  const requestId = str(form, 'request_id')
  const home = `/${locale}/client`
  if (!isUuid(requestId)) redirect(withFlash(home, 'err', 'not_found'))
  const page = `${home}/demandes/${requestId}`

  // مطلبه هو، وما زال مفتوحاً
  const { data: request } = await sb().from('housing_requests').select('id, status').eq('id', requestId).eq('citizen_id', session.citizenId).maybeSingle()
  if (!request) redirect(withFlash(home, 'err', 'not_found'))
  if (!citizenCanUpload(request.status as string)) redirect(withFlash(page, 'err', 'request_closed'))

  const kind = str(form, 'kind')
  if (!isApplicationDocumentKind(kind)) redirect(withFlash(page, 'err', 'kind_required'))

  // صغير: مع النموذج؛ كبير: طلع قبل مباشرة للتخزين (large_path)
  const stored = await storeFormFile('citizen', form, 'file')
  if (!stored.ok) redirect(withFlash(page, 'err', stored.error))

  const title = str(form, 'title').slice(0, 120) || stored.name || kind
  const { error } = await sb()
    .from('application_documents')
    .insert({ request_id: requestId, kind, title, storage_path: stored.file.path, mime: stored.file.mime, size_bytes: stored.file.size, uploaded_by: session.userId })
  if (error) {
    await removeStored('citizen', stored.file.path)
    redirect(withFlash(page, 'err', 'generic'))
  }

  await sb().from('application_history').insert({ request_id: requestId, kind: 'document', note: title, created_by: session.userId })
  revalidatePath(page)
  redirect(`${withFlash(page, 'ok', 'document_added')}#documents`)
}

export async function markNotificationsReadAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  // إشعارات الحريف برك (04/12/2026): متاع الشركة والإدارة يتعلّمو مقروءين في فضاءاتهم
  await sb().from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', session.userId).eq('space', 'client').is('read_at', null)
  revalidatePath(`/${locale}/client`)
  redirect(`/${locale}/client`)
}
