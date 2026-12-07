'use server'

import { randomUUID } from 'node:crypto'
import { after } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { checkCode, checkUserCode, spendCode, spendUserCode } from '@/lib/account-codes'
import { isEmail } from '@/lib/email-core'
import { decideEmail, isAccountIdentifier, normalizeEmail, sameEmail } from '@/lib/password-reset'
import { askAgent, emailAccountCode, emailResetCode, getResetRequest } from '@/lib/reset-flow'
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

/**
 * يتثبّت من كلمة السرّ بعميل لا يحفظ جلسة ولا يمسّ كعكات صاحب الطلب.
 * والخروج «local»: يُنهي جلسة الفحص وحدها، لا جلسات المواطن.
 */
async function passwordMatches(phone: string, password: string): Promise<boolean> {
  if (!password) return false
  const probe = createClient(process.env.SUPABASE_URL ?? '', process.env.SUPABASE_PUBLISHABLE_KEY ?? '', { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await probe.auth.signInWithPassword({ email: phoneAlias(phone), password })
  if (error || !data.session) return false
  await probe.auth.signOut({ scope: 'local' })
  return true
}

// ───────────────────────────────────────────────── التسجيل

export type CitizenSignupState = {
  error?: 'citizen_name' | 'phone_invalid' | 'zone_required' | 'email_invalid' | 'password_short' | 'password_mismatch' | 'phone_known' | 'form_too_many' | 'form_busy' | 'human_check' | 'generic'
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
  // الإيميل اختياري: فارغ مقبول، ومكتوب لازم يكون صالح
  if (values.email && !isEmailAddress(values.email)) return { error: 'email_invalid', values }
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
  const page = `/${locale}/citoyen/mot-de-passe`
  // Cloudflare Turnstile (24/11/2026): إنسان موش روبوت — يتقبل وحدو ما دام المفاتيح موش موجودين
  if (!(await humanCheck(form))) redirect(withFlash(page, 'err', 'human_check'))
  // السبام (24/11/2026): حدّ لكلّ جهاز وسقف للنهار، قبل أيّ قراءة — نفس الجواب لكلّ رقم، معروف ولّا لا
  const slot = await takeFormSlot('password_reset')
  if (slot !== 'ok') redirect(withFlash(page, 'err', slot === 'busy' ? 'form_busy' : 'form_too_many'))
  // شريك ولّا عضو فريق: يدخل بإيميلو، والرمز يمشيلو على إيميل الدخول (resetAccountByEmail، أسفله)
  if (isAccountIdentifier(str(form, 'phone'))) return resetAccountByEmail(page, str(form, 'phone'))
  const phone = normalizePhone(str(form, 'phone'))
  if (!phone) redirect(withFlash(page, 'err', 'phone_invalid'))

  let id: string = randomUUID()
  const { data: citizen } = await sb().from('citizens').select('id').eq('phone', phone).maybeSingle()
  if (citizen) {
    // طلبٌ معلَّق واحد لكلّ رقم: إعادة الإرسال لا تملأ القائمة
    const { data: pending } = await sb().from('password_reset_requests').select('id').eq('phone', phone).eq('status', 'pending').order('created_at', { ascending: false }).limit(1).maybeSingle()
    const { data: created } = pending ? { data: pending } : await sb().from('password_reset_requests').insert({ phone, citizen_id: citizen.id }).select('id').single()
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
  const page = `/${locale}/citoyen/mot-de-passe`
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
      // طلب غير موجود أو عولج (ورقم بلا ملفّ لا طلب له): لا شيء يُبعث
      if (!request || request.status !== 'pending' || !request.citizen) return
      const knownDevice = await isKnownDevice(request.citizen.id, token)
      const decision = decideEmail({ accountEmail: request.citizen.email, typedEmail: email, knownDevice, sends: request.code_sends, lastSentAt: request.code_sent_at, now: Date.now() })
      if (decision === 'wait') return
      let sent = false
      if (decision === 'send' || decision === 'send_new') {
        // المسجّل يأخذ رمزه على عنوان الحساب؛ والجديد — من جهاز معروف، لحساب بلا إيميل — على ما كتبه
        const to = decision === 'send' ? (request.citizen.email as string) : email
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
  const page = `/${locale}/citoyen/mot-de-passe`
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

export type RedeemState = {
  error?: 'phone_invalid' | 'email_invalid' | 'password_short' | 'password_short_staff' | 'password_mismatch' | 'account_code_invalid' | 'form_too_many' | 'form_busy' | 'generic'
  phone?: string
}

// ───────────────────────────────────────────────── حسابات الشركاء والفريق («إيه، زيدهم»، 23/11/2026)

/**
 * الشريك وعضو الفريق يدخلو بإيميلهم: الرمز يمشي لإيميل الدخول نفسه (lib/reset-flow.ts)، لا عنوان آخر.
 * نفس الشاشة لإيميل بحساب ولّا بلاش، والبعث بعد الردّ: الصفحة لا تكشف أيّ إيميل عندو حساب.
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
 * رمز الإيميل + كلمة سرّ جديدة لحساب شريك ولّا فريق. الرمز يتثبّت منه قبل قاعدة الطول (12 حرف للفريق):
 * الطول ما يكشفش من هو عضو فريق، ورمز صحيح مع كلمة قصيرة يبقى صالح. يُستهلك قبل التبديل، مرّة واحدة.
 */
async function redeemAccountCode(locale: Locale, rawEmail: string, code: string, password: string, password2: string): Promise<RedeemState> {
  const email = normalizeEmail(rawEmail)
  if (!isEmail(email)) return { error: 'email_invalid', phone: rawEmail }
  if (password.length < PASSWORD_MIN) return { error: 'password_short', phone: rawEmail }
  if (password !== password2) return { error: 'password_mismatch', phone: rawEmail }

  // إيميل بلا حساب، حساب موقوف، ورمز خاطئ: نفس الجواب
  const { data } = await sb().from('users').select('id, kind, full_name').eq('email', email).in('kind', ['staff', 'supplier']).eq('status', 'active').limit(2)
  const rows = (data ?? []) as { id: string; kind: 'staff' | 'supplier'; full_name: string }[]
  if (rows.length !== 1) return { error: 'account_code_invalid', phone: rawEmail }
  const user = rows[0]
  const codeRow = await checkUserCode(user.id, code)
  if (!codeRow) return { error: 'account_code_invalid', phone: rawEmail }
  if (user.kind === 'staff' && password.length < STAFF_PASSWORD_MIN) return { error: 'password_short_staff', phone: rawEmail }
  if (!(await spendUserCode(codeRow))) return { error: 'account_code_invalid', phone: rawEmail }

  // شريك ما أكّدش إيميلو: الرمز وصلو على نفس إيميل الدخول — هذا تأكيد، والكلمة الجديدة تعوّض اللي
  // تكتبت وقت التسجيل (تأكيد الإيميل، 24/11/2026)
  if (user.kind === 'supplier') {
    const { data: partner } = await sb().from('suppliers').select('id').eq('user_id', user.id).maybeSingle()
    if (partner) await confirmPartnerAccount(partner.id as string, { welcome: true })
  }

  // كلمة اختارها هو: تُنهي صفة «مؤقّتة» إن كانت
  const { error } = await sb().auth.admin.updateUserById(user.id, { password, app_metadata: { temp_password: false } })
  if (error) return { error: 'generic', phone: rawEmail }
  await audit({ userId: user.id, fullName: user.full_name }, 'user.password_reset', 'user', user.id)

  const client = await authClient()
  const { error: signInError } = await client.auth.signInWithPassword({ email, password })
  if (!signInError) await markSignedIn()
  redirect(withFlash(user.kind === 'staff' ? `/${locale}/admin/compte` : `/${locale}/fournisseur/entreprise`, 'ok', 'password_set'))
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

  // شريك ولّا عضو فريق: الرمز وصلو على إيميل دخوله
  if (isAccountIdentifier(rawPhone)) return redeemAccountCode(locale, rawPhone, code, password, String(form.get('password2') ?? ''))
  if (!phone) return { error: 'phone_invalid', phone: rawPhone }
  if (password.length < PASSWORD_MIN) return { error: 'password_short', phone: rawPhone }
  if (password !== String(form.get('password2') ?? '')) return { error: 'password_mismatch', phone: rawPhone }

  // رقم غير معروف ورمز خاطئ: نفس الجواب
  const { data: citizen } = await sb().from('citizens').select('id, user_id, full_name, email').eq('phone', phone).maybeSingle()
  if (!citizen) return { error: 'account_code_invalid', phone: rawPhone }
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
  // يكتب فيه أيّ واحد يعرف الرقم (السيكيوريتي، 24/11/2026).
  if (checked.sentTo && !sameEmail(citizen.email as string | null, checked.sentTo)) {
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
  // عضو فريق جاء من حساب عادي (24/11/2026): يرجع لـ«حسابي» في الإدارة، موش لفضاء الحريف
  const { data: owner } = await sb().from('users').select('kind').eq('id', userId).maybeSingle()
  redirect(withFlash(owner?.kind === 'staff' ? `/${locale}/admin/compte` : `/${locale}/citoyen`, 'ok', 'password_set'))
}

// ───────────────────────────────────────────────── معطياتي

export async function saveMyProfileAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  const page = `/${locale}/citoyen/profil`

  const fullName = str(form, 'full_name')
  const email = str(form, 'email').toLowerCase()
  const governorate = str(form, 'governorate_code')
  if (fullName.length < 2) redirect(withFlash(page, 'err', 'citizen_name'))
  if (email && !isEmailAddress(email)) redirect(withFlash(page, 'err', 'email_invalid'))
  const { data: gov } = await sb().from('governorates').select('code').eq('code', governorate).maybeSingle()
  if (!gov) redirect(withFlash(page, 'err', 'zone_required'))

  // رقم الهاتف هو مفتاح الدخول: لا يتبدّل من هنا
  const { error } = await sb()
    .from('citizens')
    .update({ full_name: fullName.slice(0, 120), email: email || null, governorate_code: governorate, address: opt(form, 'address') })
    .eq('id', session.citizenId)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await sb().from('users').update({ full_name: fullName.slice(0, 120) }).eq('id', session.userId)

  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'saved'))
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
  if (!isUuid(requestId)) redirect(withFlash(`/${locale}/citoyen`, 'err', 'not_found'))
  const tracking = `/${locale}/citoyen/demandes/${requestId}`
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
    redirect(withFlash(code === 'not_found' ? `/${locale}/citoyen` : tracking, 'err', code))
  }

  // السجلّ يشهد أنّه كمّل — ولا يحمل أرقامه
  await audit(session, 'request.details_submit', 'housing_request', requestId)
  revalidatePath(tracking)
  redirect(withFlash(tracking, 'ok', 'details_submitted'))
}

export async function changeMyPasswordAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  const page = `/${locale}/citoyen/profil`
  const password = String(form.get('password') ?? '')
  if (password.length < PASSWORD_MIN) redirect(withFlash(page, 'err', 'password_short'))
  if (password !== String(form.get('password2') ?? '')) redirect(withFlash(page, 'err', 'password_mismatch'))

  // جلسة مفتوحة على جهاز منسيّ لا تكفي لتبديل الكلمة: الحالية أوّلاً
  const { data: me } = await sb().from('citizens').select('phone').eq('id', session.citizenId).maybeSingle()
  if (!me || !(await passwordMatches(me.phone as string, String(form.get('current') ?? '')))) redirect(withFlash(page, 'err', 'password_wrong'))

  const { error } = await sb().auth.admin.updateUserById(session.userId, { password })
  if (error) redirect(withFlash(page, 'err', 'generic'))

  // تبديل الكلمة يُسقط كلّ الجلسات القديمة (ومنها هذه): يدخل من جديد بالكلمة الجديدة
  const client = await authClient()
  const { error: signInError } = await client.auth.signInWithPassword({ email: phoneAlias(me.phone as string), password })
  if (!signInError) await markSignedIn()

  await audit(session, 'citizen.password_change', 'citizen', session.citizenId)
  redirect(`${withFlash(page, 'ok', 'password_set')}#password`)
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

  const run = await runSimulation({ type: form.get('type'), stage: form.get('stage'), area: form.get('area'), floors: form.get('floors'), choices: choicesFrom(form), method: form.get('method') })
  if (!run.ok) redirect(`${withFlash(simulator, 'err', run.reason === 'unpublished' ? 'simulator_closed' : 'simulator_invalid')}#sim-steps`)

  const id = await storeSimulation(session.citizenId, run)
  if (!id) redirect(`${withFlash(simulator, 'err', 'generic')}#sim-steps`)

  // «transmettre son projet à AL LABINA pour étude technique» (§6.3)
  if (str(form, 'then') === 'request') redirect(`/${locale}/citoyen/demandes/nouvelle?simulation=${id}`)
  redirect(withFlash(`/${locale}/citoyen`, 'ok', 'simulation_saved'))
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
  const page = `/${locale}/citoyen/demandes/nouvelle${again.size ? `?${again.toString()}` : ''}`
  if (!isRequestWorkKind(workKind)) redirect(withFlash(page, 'err', 'generic'))
  const onPlan = isPlanWorkKind(workKind)
  const house = workKind === 'construction'

  const run = fromEstimate ? await runSimulation({ type: form.get('type'), stage: form.get('stage'), area: form.get('area'), floors: form.get('floors'), choices: choicesFrom(form), method: form.get('method') }) : null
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
  redirect(withFlash(`/${locale}/citoyen/demandes/${data}`, 'ok', 'request_deposited'))
}

export async function uploadMyDocumentAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  const requestId = str(form, 'request_id')
  const home = `/${locale}/citoyen`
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
  revalidatePath(`/${locale}/citoyen`)
  redirect(`/${locale}/citoyen`)
}
