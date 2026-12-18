'use server'

import { revalidatePath, revalidatePublic } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireCitizen, requireStaff } from '@/lib/auth'
import { adoptVisitorBasket } from '@/lib/board-draft'
import { normalizePhone } from '@/lib/citizens'
import { signupEmailError } from '@/lib/email-check'
import { citizenNext, isEmailAddress, isUuid, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { clearDoorSignup, keepDoorSignup, readDoorSignup } from '@/lib/door-signup'
import { codeFlow, getPendingCode, requestCode, verifyCode } from '@/lib/phone-codes'
import { phoneKnown, setFirstPassword, signInByPhone } from '@/lib/phone-login'
import { choicesFrom, runSimulation, storeSimulation } from '@/lib/simulator-data'
import { SENDER_PATTERN, canMailCode, clientDoor, emailStep } from '@/lib/sms'
import { sb } from '@/lib/supabase'
import { humanCheck } from '@/lib/turnstile'

/**
 * «ادخل برقمك» — الاسم والرقم، ثمّ كود SMS (صاحب المشروع، 23/11/2026: «نطلبو منه اسمه ورقم التليفون،
 * والميل اختياري … يولّي عنده كونت وينجّم يختار … نتبعوه من أوّل لحظة»).
 *
 * العمليات الثلاث الأولى عمومية (الزائر ما عندوش حساب بعد): محروسة بخانة للروبوتات، بحدود الأكواد
 * (lib/phone-codes.ts) وبأنّ الرقم والاسم لا يمشيان في أيّ عنوان — معرّف طلب الكود وحدو.
 */


/**
 * الرقم عندو حساب: ملفّ حريف مربوط بحساب، ولّا حساب (حريف، شركة، فريق) فيه الرقم هذا. ملفّ فتحتو الإدارة بلا
 * حساب موش «مستعمل»: الكود يثبت إنّو متاعو، ويتربط بحسابو الجديد (lib/phone-login.ts).
 */
async function phoneHasAccount(phone: string): Promise<boolean> {
  const [{ data: file }, { data: user }] = await Promise.all([
    sb().from('citizens').select('id').eq('phone', phone).not('user_id', 'is', null).limit(1).maybeSingle(),
    sb().from('users').select('id').eq('phone', phone).limit(1).maybeSingle(),
  ])
  return Boolean(file || user)
}

/** الوجهة كما وصلت، إن كانت وجهة حريف من الموقع؛ وإلّا فارغ */
const safeNext = (next: string, locale: string): string => (next !== '' && next.length <= 600 && citizenNext(next, locale) === next ? next : '')

export async function requestPhoneCodeAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const next = safeNext(str(form, 'next'), locale)
  const door = clientDoor(locale, next, true)
  // بلا كود (الإدارة سكّرته، أو المفتاح ناقص): الباب القديم — التسجيل بكلمة السرّ
  if (!(await codeFlow())) redirect(clientDoor(locale, next, false))
  // خانة لا يراها الناس: من ملأها روبوت — نفس الجواب بلا كود ولا رسالة
  if (str(form, 'company_url') !== '') redirect(door)

  // «أنشئ حسابك» كيما التصميم (inscription.html، 07/12/2026): الاسم واللقب في خانتين — يتلمّو في اسم واحد، بنفس الفحص
  const fullName = (str(form, 'full_name') || `${str(form, 'first')} ${str(form, 'last')}`.trim()).slice(0, 120)
  const phone = normalizePhone(str(form, 'phone'))
  const email = str(form, 'email').toLowerCase()
  if (fullName.length < 2) redirect(withFlash(door, 'err', 'your_name_required'))
  if (!phone) redirect(withFlash(door, 'err', 'phone_invalid'))
  // required (owner 10/12/2026: «make it NECESSARY, even at the account creation phase»)
  const mailError = signupEmailError(email)
  if (mailError) redirect(withFlash(door, 'err', mailError))
  // «أنشئ حسابك» على طريقة مزاد (03/12/2026): كلمة السرّ (8 على الأقلّ)، الولاية، والموافقة — قبل ما يخرج أيّ كود
  const full = str(form, 'door') === 'full'
  const password = full ? String(form.get('password') ?? '') : ''
  const governorate = full ? str(form, 'governorate').slice(0, 10) : ''
  if (full && (password.length < 8 || password.length > 72)) redirect(withFlash(door, 'err', 'password_short'))
  if (full && str(form, 'accepted') !== 'on') redirect(withFlash(door, 'err', 'terms_required'))

  // Cloudflare Turnstile (24/11/2026): إنسان موش روبوت — يتقبل وحدو ما دام المفاتيح موش موجودين
  if (!(await humanCheck(form))) redirect(withFlash(door, 'err', 'human_check'))
  // «أنشئ حسابك» برقم عندو حساب (Saif 10/12/2026: «make sure they don't use a phone number that is already used»):
  // يتقالو قبل أيّ SMS — يدخل بيه ولّا يسترجع كلمة السرّ. «ادخل برقمك» (بلا `full`) يبقى دخول بالكود كيما هو
  if (full && (await phoneHasAccount(phone))) redirect(withFlash(door, 'err', 'phone_known'))
  const asked = await requestCode({ phone, fullName, email: email || null, next: next || null, locale })
  if (!asked.ok) redirect(withFlash(door, 'err', asked.error))
  if (full) await keepDoorSignup({ codeId: asked.id, password, governorate: governorate || null })
  redirect(`/${locale}/client/entrer/code?c=${asked.id}`)
}

/** «عاود ابعث»: نفس الرقم والاسم والوجهة، بكود جديد — وبنفس الحدود */
export async function resendPhoneCodeAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const id = str(form, 'code_id')
  const pending = isUuid(id) ? await getPendingCode(id) : null
  if (!pending) redirect(clientDoor(locale, '', true))
  const page = `/${locale}/client/entrer/code?c=${pending.id}`
  // Cloudflare Turnstile (24/11/2026): إنسان موش روبوت — يتقبل وحدو ما دام المفاتيح موش موجودين
  if (!(await humanCheck(form))) redirect(withFlash(page, 'err', 'human_check'))
  const kept = await readDoorSignup(pending.id)
  const asked = await requestCode({ phone: pending.phone, fullName: pending.full_name, email: pending.email, next: pending.next, locale })
  if (!asked.ok) redirect(withFlash(page, 'err', asked.error))
  if (kept) await keepDoorSignup({ ...kept, codeId: asked.id })
  redirect(withFlash(`/${locale}/client/entrer/code?c=${asked.id}`, 'ok', 'code_resent'))
}

/**
 * «ابعثلي الكود بالإيميل» (Saif 14/12/2026: «الميساج راهو ما يوصلش»): the same request, a new code, on the e-mail typed
 * with it — only for a NEW number (lib/sms.ts canMailCode). A known number is told to use its password or WhatsApp.
 * The SMS codes of the same request still work if they arrive late.
 */
export async function emailPhoneCodeAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const id = str(form, 'code_id')
  const pending = isUuid(id) ? await getPendingCode(id) : null
  if (!pending) redirect(clientDoor(locale, '', true))
  const page = `/${locale}/client/entrer/code?c=${pending.id}`
  // Cloudflare Turnstile (24/11/2026): إنسان موش روبوت — يتقبل وحدو ما دام المفاتيح موش موجودين
  if (!(await humanCheck(form))) redirect(withFlash(page, 'err', 'human_check'))
  if (!canMailCode({ email: pending.email, phoneKnown: await phoneKnown(pending.phone) })) redirect(withFlash(page, 'err', 'code_mail_unavailable'))
  const kept = await readDoorSignup(pending.id)
  const asked = await requestCode({ phone: pending.phone, fullName: pending.full_name, email: pending.email, next: pending.next, locale }, 'email')
  if (!asked.ok) redirect(withFlash(page, 'err', asked.error))
  if (kept) await keepDoorSignup({ ...kept, codeId: asked.id })
  redirect(withFlash(`/${locale}/client/entrer/code?c=${asked.id}`, 'ok', 'code_mailed'))
}

export async function verifyPhoneCodeAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const id = str(form, 'code_id')
  if (!isUuid(id)) redirect(clientDoor(locale, '', true))
  const page = `/${locale}/client/entrer/code?c=${id}`
  // خانة وحدة (المحاكي) ولّا ستّة بنفس الاسم (شاشة الكود متاع التصميم، 07/12/2026): الأرقام تتلمّ
  const code = form
    .getAll('code')
    .map((v) => String(v))
    .join('')
    .replace(/\s/g, '')
    .slice(0, 32)

  const pending = await verifyCode(id, code)
  if (!pending) redirect(withFlash(page, 'err', 'sms_code_invalid'))

  // an e-mailed code proves the mailbox, not the phone: only a number nobody has yet (lib/phone-login.ts)
  const byMail = pending.channel === 'email'
  if (byMail && (await phoneKnown(pending.phone))) redirect(withFlash(clientDoor(locale, '', true), 'err', 'code_mail_unavailable'))
  const login = await signInByPhone({ phone: pending.phone, fullName: pending.full_name, email: pending.email, locale: pending.locale, proof: byMail ? 'email' : 'sms' })
  if (!login.ok) redirect(withFlash(clientDoor(locale, '', true), 'err', login.error === 'team' ? 'team_password' : login.error === 'suspended' ? 'account_suspended' : 'generic'))

  // «أنشئ حسابك» (على طريقة مزاد، 03/12/2026): الحساب الجديد ياخذ كلمة السرّ والولاية اللي كتبهم قبل الكود — المرّة
  // الجاية يدخل بالتليفون وكلمة السرّ بلا SMS. حساب كان موجود ما يتبدّلّوش شيء: كلمة السرّ تتبدّل من «نسيت كلمة السرّ؟».
  const signup = await readDoorSignup(id)
  await clearDoorSignup()
  if (signup && login.created) {
    const { data: file } = await sb().from('citizens').select('user_id, governorate_code').eq('id', login.citizenId).maybeSingle()
    const userId = (file?.user_id as string | null | undefined) ?? null
    if (userId) {
      await setFirstPassword(userId, pending.phone, signup.password)
    }
    if (signup.governorate && !file?.governorate_code) {
      const { data: gov } = await sb().from('governorates').select('code').eq('code', signup.governorate).maybeSingle()
      if (gov) await sb().from('citizens').update({ governorate_code: signup.governorate }).eq('id', login.citizenId)
    }
  }

  // ما اختاره زائراً يدخل لوحته (الاختيار بلا حساب)، وما حسبه يُحفظ في ملفّه: الفريق يلقاه من أوّل لحظة
  const adopted = await adoptVisitorBasket(login.citizenId)
  const next = safeNext(pending.next ?? '', locale)
  await keepEstimate(login.citizenId, next, locale)

  // أوّل مرّة يثبت فيها رقمه على حساب تفتح قبل، والإيميل المكتوب قبل تنحّى (lib/phone-login.ts): يتقالو
  const welcome = login.emailRemoved ? 'welcome_email_removed' : adopted > 0 ? 'welcome_choices' : 'welcome'
  // المعاملة الكلّ بالإيميل (صاحب المشروع، 28/11/2026): ما عندوش إيميل؟ أوّل شاشة بعد الكود تطلبو، و«من بعد» يكمّل
  const { data: me } = await sb().from('citizens').select('email').eq('id', login.citizenId).maybeSingle()
  if (!me?.email) redirect(withFlash(emailStep(locale, next), 'ok', welcome))
  redirect(flashed(next || `/${locale}/client`, welcome))
}

/**
 * الإيميل بعد الكود: الحريف داخل حسابو (رقمو ثبت)، يكتب إيميلو مرّة، ويشوفو فوق في الشاشة الجاية باش
 * يلقى الغلطة كان فمّا. الإيميل ما يمشيش في أيّ عنوان ولا في السجلّ.
 */
export async function saveDoorEmailAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  const next = safeNext(str(form, 'next'), locale)
  const page = emailStep(locale, next)
  const email = str(form, 'email').toLowerCase()
  if (!email || !isEmailAddress(email)) redirect(withFlash(page, 'err', 'email_invalid'))

  const { data: before } = await sb().from('citizens').select('email').eq('id', session.citizenId).maybeSingle()
  const { error } = await sb().from('citizens').update({ email }).eq('id', session.citizenId)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await audit(session, 'citizen.email_added', 'citizen', session.citizenId, { after: { had_email: Boolean(before?.email), by: 'door' } })

  revalidatePath(`/${locale}/client`)
  redirect(emailStep(locale, next, true))
}

/** الرسالة في العنوان قبل «#…»: ما يُكتب بعده لا يصل الخادم */
function flashed(target: string, code: string): string {
  const at = target.indexOf('#')
  return at < 0 ? withFlash(target, 'ok', code) : `${withFlash(target.slice(0, at), 'ok', code)}${target.slice(at)}`
}

/**
 * الوجهة تقدير دار في المحاكي (أو «ابعثلنا» بمدخلاته)؟ يُعاد حسابه هنا ويُحفظ في ملفّه — لا رقم من العنوان
 * يُصدَّق. بهذا يلقى الفريق ما حسبه الحريف، ولو ما بعثش مطلبه.
 */
async function keepEstimate(citizenId: string, next: string, locale: string): Promise<void> {
  if (!next.startsWith(`/${locale}/simulateur?`) && !next.startsWith(`/${locale}/client/demandes/nouvelle?`)) return
  const params = new URLSearchParams(next.slice(next.indexOf('?') + 1))
  const house = params.get('kind') === 'construction' || params.get('travaux') === 'construction'
  if (!house || !params.get('area')) return
  const run = await runSimulation({ type: params.get('type'), stage: params.get('stage'), area: params.get('area'), floors: params.get('floors'), choices: choicesFrom(Object.fromEntries(params)), method: params.get('method'), normalOnly: true })
  if (run.ok) await storeSimulation(citizenId, run)
}

/** إعدادات الرسائل: مفتوح أو مسكّر، الباب قبل التقدير وقبل الاختيار، اسم المرسل، والحدود — «كلّ شيء بارامترابل» */
export async function saveSmsSettingsAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'users.manage')
  const page = `/${locale}/admin/sms`

  const sender = str(form, 'sender')
  if (!SENDER_PATTERN.test(sender)) redirect(withFlash(page, 'err', 'sms_sender'))
  const int = (name: string, min: number, max: number): number | null => {
    const n = Number.parseInt(str(form, name), 10)
    return Number.isFinite(n) && n >= min && n <= max ? n : null
  }
  const values = {
    enabled: form.get('enabled') === 'on',
    gate_estimate: form.get('gate_estimate') === 'on',
    sender,
    code_ttl_minutes: int('code_ttl_minutes', 2, 60),
    per_phone_hour: int('per_phone_hour', 1, 20),
    per_phone_day: int('per_phone_day', 1, 50),
    per_ip_hour: int('per_ip_hour', 1, 200),
    daily_cap: int('daily_cap', 0, 100000),
  }
  if (Object.values(values).some((v) => v === null)) redirect(withFlash(page, 'err', 'quantity_invalid'))

  const { data: before } = await sb().from('sms_settings').select('enabled, gate_estimate, sender, daily_cap').eq('id', true).maybeSingle()
  const { error } = await sb()
    .from('sms_settings')
    .update({ ...values, updated_by: actor.userId, updated_at: new Date().toISOString() })
    .eq('id', true)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, 'sms.settings', 'sms_settings', null, { before, after: { enabled: values.enabled, gate_estimate: values.gate_estimate, sender: values.sender, daily_cap: values.daily_cap } })
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'saved'))
}
