import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { STAFF_NOTIFICATION_KINDS } from '@/lib/notifications'
import { CODE_DIGITS, CODE_MAX_ATTEMPTS, RESEND_SECONDS, SENDER_PATTERN, SMS_DEFAULTS, clientDoor, codeRefusal, codeText, isPlain, maskPhone, parseWinSmsReply, segmentCount, smsEnvAllows, smsNumber } from '@/lib/sms'

/**
 * الدخول بكود SMS — صاحب المشروع، 23/11/2026: «يدخل باش يبدأ المشروع متاعو ونطلبو منه اسمه ورقم التليفون،
 * والميل اختياري … يولّي عنده كونت وينجّم يختار ويولّي في الباني متاعو … نتبعوه من أوّل لحظة». وبعد الرأي:
 * «حتّى أنا نمشي في الـSMS … يخدم على WinSMS … خلّي يجينا باسم المزاد، ومن بعد ناخذو الـID متاع اللَّبنة».
 *
 * كلّ رسالة بالفلوس، والكود مفتاح حساب: الاختبارات تحرس الكلفة (جزء واحد، حدود، مسكّر افتراضاً)
 * والأمان (بصمة لا كود، مرّة واحدة، لا رقم في عنوان).
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20261220090000_code_sms.sql')
const CODES = read('lib/phone-codes.ts')
const LOGIN = read('lib/phone-login.ts')
const ACTIONS = read('lib/actions/phone-code.ts')
const DOOR = read('app/[locale]/citoyen/entrer/page.tsx')
const CODE_PAGE = read('app/[locale]/citoyen/entrer/code/page.tsx')
const FORM = read('components/PhoneDoor.tsx')
const SIM = read('app/[locale]/simulateur/page.tsx')
const ADMIN = read('app/[locale]/admin/sms/page.tsx')

describe('كلّ رسالة بالفلوس', () => {
  it('نصّ الكود جزء واحد في اللغتين — والعربي يونيكود (70 حرفاً للجزء)', () => {
    for (const locale of ['ar', 'fr']) {
      const text = codeText('482913', locale, 'www.allabina.site')
      expect(segmentCount(text), locale).toBe(1)
      expect(text).toContain('482913')
      // السطر الثاني يخلّي التليفون يقترح الكود وحدو في الخانة
      expect(text.split('\n')[1]).toBe('@www.allabina.site #482913')
    }
    expect(isPlain(codeText('482913', 'fr', ''))).toBe(true)
    expect(isPlain(codeText('482913', 'ar', ''))).toBe(false)
    expect(segmentCount('ع'.repeat(70))).toBe(1)
    expect(segmentCount('ع'.repeat(71))).toBe(2)
    expect(segmentCount('a'.repeat(160))).toBe(1)
    expect(segmentCount('a'.repeat(161))).toBe(2)
  })

  it('لا رسالة تخرج بلا قرار صريح: الإذن والمفتاح معاً', () => {
    expect(smsEnvAllows({})).toBe(false)
    expect(smsEnvAllows({ SMS_ENABLED: 'true' })).toBe(false)
    expect(smsEnvAllows({ WINSMS_API_KEY: 'k' })).toBe(false)
    expect(smsEnvAllows({ SMS_ENABLED: 'false', WINSMS_API_KEY: 'k' })).toBe(false)
    expect(smsEnvAllows({ SMS_ENABLED: 'true', WINSMS_API_KEY: 'k' })).toBe(true)
    // والإعدادات مسكّرة افتراضاً: الإدارة هي التي تفتح
    expect(SMS_DEFAULTS.enabled).toBe(false)
    expect(SMS_DEFAULTS.gate_estimate).toBe(false)
    expect(SQL).toContain('enabled boolean not null default false,')
    expect(SQL).toContain('gate_estimate boolean not null default false,')
    expect(CODES).toContain('if (!settings.enabled) return null')
  })

  it('الحدود: دقيقة بين كودين، ثمّ الرقم، ثمّ الجهاز، ثمّ السقف اليومي', () => {
    const none = { phoneLastSeconds: null, phoneHour: 0, phoneDay: 0, ipHour: 0, today: 0 }
    expect(codeRefusal(none, SMS_DEFAULTS)).toBeNull()
    expect(codeRefusal({ ...none, phoneLastSeconds: RESEND_SECONDS - 1, phoneHour: 1, phoneDay: 1 }, SMS_DEFAULTS)).toBe('code_wait')
    expect(codeRefusal({ ...none, phoneLastSeconds: RESEND_SECONDS, phoneHour: 1, phoneDay: 1 }, SMS_DEFAULTS)).toBeNull()
    expect(codeRefusal({ ...none, phoneLastSeconds: 600, phoneHour: SMS_DEFAULTS.per_phone_hour, phoneDay: 3 }, SMS_DEFAULTS)).toBe('code_too_many')
    expect(codeRefusal({ ...none, phoneDay: SMS_DEFAULTS.per_phone_day }, SMS_DEFAULTS)).toBe('code_too_many')
    expect(codeRefusal({ ...none, ipHour: SMS_DEFAULTS.per_ip_hour }, SMS_DEFAULTS)).toBe('code_too_many')
    expect(codeRefusal({ ...none, today: SMS_DEFAULTS.daily_cap }, SMS_DEFAULTS)).toBe('code_cap')
    // صفر في السقف: ما تخرج حتّى رسالة
    expect(codeRefusal(none, { ...SMS_DEFAULTS, daily_cap: 0 })).toBe('code_cap')
    // والسقف يسكّر الباب قبل ما يُطلب كود لن يخرج
    expect(CODES).toContain("return (count ?? 0) < settings.daily_cap ? 'live' : null")
    // الفاشلة لا تُحسب: ما خرج وحده
    expect(CODES).toContain(".eq('status', 'sent').gte('created_at', dayAgo)")
  })

  it('اسم المرسل من الإعدادات: «MAZED» اليوم، واسم اللَّبنة كي يصادق عليه المزوّد', () => {
    expect(SMS_DEFAULTS.sender).toBe('MAZED')
    expect(SQL).toContain("sender text not null default 'MAZED' check (sender ~ '^[A-Za-z0-9 ]{3,11}$'),")
    for (const ok of ['MAZED', 'AL LABINA', 'ALLABINA']) expect(SENDER_PATTERN.test(ok), ok).toBe(true)
    for (const bad of ['اللبنة', 'AB', 'TROP LONG NOM', 'A-B']) expect(SENDER_PATTERN.test(bad), bad).toBe(false)
    expect(CODES).toContain("url.searchParams.set('from', sender)")
    expect(CODES).not.toMatch(/'MAZED'/)
  })

  it('الرقم كما يطلبه المزوّد، وردّه يُقرأ بلا تخمين', () => {
    expect(smsNumber('20123456')).toBe('21620123456')
    expect(smsNumber('2012345')).toBeNull()
    expect(parseWinSmsReply('{"code":"ok","reference":"abc"}')).toEqual({ ok: true, reference: 'abc' })
    expect(parseWinSmsReply('{"code":"105","message":"Insufficient balance"}')).toEqual({ ok: false, error: 'Insufficient balance' })
    expect(parseWinSmsReply('<html>').ok).toBe(false)
  })
})

describe('الكود مفتاح حساب', () => {
  it('بصمته وحدها في القاعدة، أجل قصير، مرّة واحدة، وخمس محاولات', () => {
    expect(CODE_DIGITS).toBe(6)
    expect(CODE_MAX_ATTEMPTS).toBe(5)
    expect(SQL).toContain('code_hash text not null,')
    expect(SQL).not.toMatch(/\bcode text\b/)
    expect(CODES).toContain('code_hash: hashOf(id, code),')
    expect(CODES).toContain('timingSafeEqual(x, y)')
    expect(CODES).toContain('pending.attempts >= CODE_MAX_ATTEMPTS')
    expect(CODES).toContain(".update({ used_at: new Date().toISOString() }).eq('id', id).is('used_at', null)")
    // كود جديد يُبطل ما قبله لنفس الرقم
    expect(CODES).toContain(".eq('phone', input.phone).is('used_at', null)")
    // الجواب واحد: الشاشة لا تقول هل الكود خاطئ، منتهٍ، أو مستنفَد
    expect(ACTIONS.match(/'sms_code_invalid'/g)).toHaveLength(1)
  })

  it('المفتاح لا يُطبع، والكود لا يُكتب في السجلّ إلّا على جهاز التطوير', () => {
    expect(CODES).toContain("const scrub = (text: string, key: string): string => (key ? text.split(key).join('[api_key]') : text)")
    expect(CODES).not.toMatch(/console\.(log|error|warn)/)
    const dev = CODES.slice(CODES.indexOf("if (flow === 'dev') {"), CODES.indexOf('const to = smsNumber(input.phone)'))
    expect(dev).toContain("status: 'dev', provider_ref: code")
    expect(CODES.match(/provider_ref: code\b/g)).toHaveLength(1)
    // جهاز التطوير: نفس أقفال الدخول السريع
    expect(CODES).toContain("devLoginEnabled((await headers()).get('host'))")
    expect(CODE_PAGE).toContain('const devCode = await devCodeFor(pending)')
  })

  it('لا اسم ولا رقم في أيّ عنوان: معرّف طلب الكود وحدو، والرقم مخبّي على الشاشة', () => {
    expect(ACTIONS).toContain('redirect(`/${locale}/citoyen/entrer/code?c=${asked.id}`)')
    expect(ACTIONS).not.toMatch(/[?&](phone|name|full_name|tel)=/)
    expect(maskPhone('20123456')).toBe('20 ••• 456')
    expect(CODE_PAGE).toContain('ltr(maskPhone(pending.phone))')
    expect(CODE_PAGE.match(/pending\.phone/g)).toHaveLength(1)
    expect(CODE_PAGE).toContain('autoComplete="one-time-code"')
  })

  it('العمليات العمومية محروسة: خانة للروبوتات، والوجهة وجهة حريف من الموقع وحدها', () => {
    const request = ACTIONS.slice(ACTIONS.indexOf('export async function requestPhoneCodeAction('), ACTIONS.indexOf('export async function resendPhoneCodeAction('))
    expect(request.indexOf("str(form, 'company_url') !== ''")).toBeLessThan(request.indexOf('await requestCode('))
    expect(request.indexOf('if (!(await codeFlow()))')).toBeLessThan(request.indexOf('await requestCode('))
    expect(ACTIONS).toContain("const safeNext = (next: string, locale: string): string => (next !== '' && next.length <= 600 && citizenNext(next, locale) === next ? next : '')")
    expect(FORM).toContain('<input name="company_url" tabIndex={-1} autoComplete="off" />')
    expect(clientDoor('ar', '/ar/simulateur?kind=construction', true)).toBe('/ar/citoyen/entrer?next=%2Far%2Fsimulateur%3Fkind%3Dconstruction')
    expect(clientDoor('ar', '', false)).toBe('/ar/citoyen/inscription')
  })
})

describe('الحساب من أوّل لحظة', () => {
  it('الاسم والرقم واجبان، والإيميل اختياري', () => {
    expect(FORM).toContain('name="full_name" required')
    expect(FORM).toContain('name="phone" type="tel" inputMode="numeric" dir="ltr" required')
    expect(FORM).not.toMatch(/name="email"[^>]*required/)
    expect(FORM).not.toContain('name="password"')
    expect(FORM).toContain('{s.consent}')
  })

  it('رقم جديد يُفتح له حساب وملفّ؛ ملفّ فتحته الإدارة يُربط؛ حساب موجود يدخل — ولا كلمة سرّ تتبدّل', () => {
    expect(LOGIN).toContain("password: randomBytes(32).toString('base64url')")
    expect(LOGIN).toContain(".update({ user_id: userId }).eq('id', citizenId).is('user_id', null)")
    expect(LOGIN).toContain(".insert({ user_id: userId, full_name: fullName, phone: input.phone, email: input.email, created_by: userId })")
    expect(LOGIN).toContain("if (!profile || profile.kind !== 'citizen' || profile.status !== 'active') return { ok: false, error: 'suspended' }")
    // الجلسة على عميل الجلسة، برمز يولّده الخادم لحسابه هو
    expect(LOGIN).toContain("sb().auth.admin.generateLink({ type: 'magiclink', email: phoneAlias(input.phone) })")
    expect(LOGIN).toContain('const client = await authClient()')
    expect(LOGIN).not.toContain('updateUserById')
    // الولاية ما عادش واجبة عند فتح الملفّ: تُسأل وقت «ابعثلنا»
    expect(SQL).toContain('alter table citizens alter column governorate_code drop not null;')
  })

  it('بعد الكود: اختياراته تدخل لوحته، وما حسبه يُحفظ في ملفّه — بحساب الخادم، لا برقم من العنوان', () => {
    const verify = ACTIONS.slice(ACTIONS.indexOf('export async function verifyPhoneCodeAction('), ACTIONS.indexOf('/** إعدادات الرسائل'))
    expect(verify.indexOf('await verifyCode(id, code)')).toBeLessThan(verify.indexOf('await signInByPhone('))
    expect(verify).toContain('await adoptVisitorBasket(login.citizenId)')
    expect(verify).toContain('await keepEstimate(login.citizenId, next, locale)')
    expect(verify).toContain('const run = await runSimulation(')
    expect(verify).toContain('if (run.ok) await storeSimulation(citizenId, run)')
  })

  it('الفريق يعرف بيه من أوّل لحظة: إشعار «حريف جديد» لمن يعالج المطالب', () => {
    expect(STAFF_NOTIFICATION_KINDS).toContain('staff.citizen_new')
    expect(SQL).toContain("perform notify_staff('citizens.manage', 'staff.citizen_new', jsonb_build_object('ref', new.ref, 'name', new.full_name), '/admin/citoyens/' || new.id);")
    expect(SQL).toContain('if new.user_id is null or new.created_by is distinct from new.user_id then')
    // قائمة الأنواع تحمل كذلك نوع ترحيل «استرجاع كلمة السرّ» (فرع آخر): لا ترحيل يرفض ما كتبه الآخر
    expect(SQL).toContain("'staff.password_reset', 'staff.citizen_new'")
    for (const dict of [ar, fr]) expect((dict.notify.kinds as Record<string, string>)['staff.citizen_new']).toBeTruthy()
  })
})

describe('الأبواب', () => {
  it('«ادخل برقمك»: الحريف الداخل يتعدّى، حساب آخر يبدّل الحساب، وبلا كود يرجع الباب القديم', () => {
    expect(DOOR).toContain("if (session?.kind === 'citizen') redirect(next || `/${locale}/citoyen`)")
    expect(DOOR).toContain('<AlreadyIn locale={locale} t={t} session={session} back="connexion" next={next || undefined} />')
    expect(DOOR).toContain('if (!(await codeFlow())) redirect(clientDoor(locale, next, false))')
    // وباب التسجيل القديم يحوّل للجديد كي يكون الكود مفتوحاً: كلّ رابط قديم يوصل، بنفس الوجهة
    expect(read('app/[locale]/citoyen/inscription/page.tsx')).toContain("if (await codeFlow()) redirect(clientDoor(locale, asked !== '' && citizenNext(asked, locale) === asked ? asked : '', true))")
    expect(read('app/[locale]/connexion/page.tsx')).toContain('<Link id="login-code" href={clientDoor(locale, typeof next === \'string\' ? next : \'\', true)}')
  })

  it('قبل التقدير: الزائر وحده، بإعداد من الإدارة — ولا رقم يُعرض قبل الدخول', () => {
    expect(SIM).toContain("const gated = view === 'result' && smsSettings.gate_estimate && !session && (kind === 'construction' || (kind === 'cloture' && clotureTotal !== null))")
    expect(SIM).toContain("{view === 'result' && !gated && (")
    const gate = SIM.slice(SIM.indexOf('<section id="sim-gate"'), SIM.indexOf("{view === 'result' && !gated && ("))
    expect(gate).not.toContain('formatMoney(')
    expect(gate).not.toContain('<AmountWords')
    expect(gate).toContain('<PhoneDoor locale={locale} t={t} next={resultHref} idPrefix="gate" submit={t.sms.gateSubmit} />')
    // الكود مسكّر والباب مفتوح: التسجيل بكلمة السرّ، بنفس الوجهة
    expect(gate).toContain('href={clientDoor(locale, resultHref, false)}')
  })

  it('الإدارة: الإعدادات لمن يسيّر الحسابات، والمفتاح يُقال هل هو موجود ولا يُعرض', () => {
    expect(ADMIN).toContain("await requireStaff(locale, 'users.manage')")
    expect(ADMIN).not.toContain('WINSMS_API_KEY')
    expect(ADMIN).toContain('const envReady = smsEnvAllows(process.env)')
    const save = ACTIONS.slice(ACTIONS.indexOf('export async function saveSmsSettingsAction('))
    expect(save).toContain("const actor = await requireStaff(locale, 'users.manage')")
    expect(save).toContain("await audit(actor, 'sms.settings', 'sms_settings', null,")
    expect(read('app/[locale]/admin/layout.tsx')).toContain("if (has('users.manage')) items.push({ href: `${base}/sms`, label: t.nav.sms, icon: 'phone', group: settings })")
  })

  it('الكلمات بالعربي والفرنسي، بنفس المفاتيح', () => {
    expect(Object.keys(fr.sms).sort()).toEqual(Object.keys(ar.sms).sort())
    for (const v of Object.values(ar.sms)) expect(v).toBeTruthy()
    for (const key of ['your_name_required', 'code_wait', 'code_too_many', 'code_cap', 'code_unavailable', 'code_send_failed', 'sms_code_invalid', 'sms_sender', 'account_suspended'] as const) {
      expect((ar.err as Record<string, string>)[key], key).toBeTruthy()
      expect((fr.err as Record<string, string>)[key], key).toBeTruthy()
    }
    expect(ar.sms.title).toBe('ادخل برقمك')
  })
})
