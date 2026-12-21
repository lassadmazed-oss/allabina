import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { STAFF_NOTIFICATION_KINDS } from '@/lib/notifications'
import { CODE_DIGITS, CODE_MAX_ATTEMPTS, CODE_REFUSALS, RESEND_SECONDS, SENDER_PATTERN, SMS_DEFAULTS, clientDoor, codeText, isCodeRefusal, isPlain, maskPhone, parseWinSmsReply, segmentCount, smsEnvAllows, smsNumber } from '@/lib/sms'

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
const SECU = read('supabase/migrations/20261224090000_securite_sms.sql')
const CODES = read('lib/phone-codes.ts')
const LOGIN = read('lib/phone-login.ts')
const ACTIONS = read('lib/actions/phone-code.ts')
const DOOR = read('app/[locale]/client/entrer/page.tsx')
const CODE_PAGE = read('app/[locale]/client/entrer/code/page.tsx')
const FORM = read('components/PhoneDoor.tsx')
const SIM = read('app/[locale]/simulateur/simulateur-view.tsx')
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

  it('الحدود: دقيقة بين كودين، ثمّ الرقم، ثمّ الجهاز، ثمّ السقف اليومي — في القاعدة، في نفس اللحظة', () => {
    // الحساب في reserve_phone_code (السيكيوريتي، 24/11/2026)؛ هنا أجوبته وحدها
    expect([...CODE_REFUSALS]).toEqual(['code_wait', 'code_too_many', 'code_cap'])
    for (const r of CODE_REFUSALS) expect(isCodeRefusal(r)).toBe(true)
    for (const bad of [null, '', 'code_send_failed', 'x']) expect(isCodeRefusal(bad)).toBe(false)
    const reserve = SECU.slice(SECU.indexOf('create or replace function reserve_phone_code('), SECU.indexOf('create index if not exists phone_codes_created_idx'))
    const order = ["return 'code_wait'", 'v_phone_hour >= p_per_phone_hour or v_phone_day >= p_per_phone_day', 'v_ip_hour >= p_per_ip_hour', "return 'code_cap'"].map((s) => reserve.indexOf(s))
    expect(order.every((i) => i > 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    // an e-mailed code (14/12/2026) costs nothing: no wait after the SMS, the same hourly and daily limits
    expect(CODES).toContain("p_resend_seconds: channel === 'email' ? 0 : RESEND_SECONDS,")
    expect(RESEND_SECONDS).toBe(60)
    // صفر في السقف: ما تخرج حتّى رسالة (count >= 0)
    expect(reserve).toContain('if v_today >= p_daily_cap then')
    // والسقف يسكّر الباب قبل ما يُطلب كود لن يخرج — بنفس العدّ: الأكواد المحجوزة في 24 ساعة
    // speed 09/12/2026 (tests/speed-code-door.test.ts): the count starts with the settings, same cap check
    expect(CODES).toContain("if (live) return sent < settings.daily_cap ? 'live' : null")
    expect(CODES).toContain('return count ?? 0')
    expect(CODES).toContain("sb().from('phone_codes').select('id', { count: 'exact', head: true }).gte('created_at'")
    expect(reserve).toContain("select count(*) into v_today from phone_codes where created_at >= now() - interval '1 day';")
  })

  it('اسم المرسل الافتراضي = «AL LABINA» (نفس اللي محطوط حيّ ومقبول عند WinSMS)؛ عمود القاعدة مازال MAZED تاريخيًّا', () => {
    expect(SMS_DEFAULTS.sender).toBe('AL LABINA')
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
    // every live code of the same request is claimed, one try each (10/12/2026: a late SMS works, tests/sms-late-code-1012)
    expect(CODES).toContain("sb().rpc('claim_phone_code_attempt', { p_id: cid, p_max: CODE_MAX_ATTEMPTS })")
    expect(SECU).toContain('where id = p_id and used_at is null and expires_at > now() and attempts < p_max')
    expect(CODES).toContain(".update({ used_at: at }).eq('id', hit.id).is('used_at', null)")
    // كود جديد يُبطل ما قبله لنفس الرقم في القاعدة، وأكواد نفس الطلب ترجع (keepEarlierCodes)
    expect(SECU).toContain('update phone_codes set used_at = now() where phone = p_phone and used_at is null;')
    expect(CODES).toContain('await keepEarlierCodes(id, input)')
    // الجواب واحد: الشاشة لا تقول هل الكود خاطئ، منتهٍ، أو مستنفَد
    expect(ACTIONS.match(/'sms_code_invalid'/g)).toHaveLength(1)
  })

  it('المفتاح لا يُطبع، والكود لا يُكتب في السجلّ إلّا على جهاز التطوير', () => {
    expect(CODES).toContain("const scrub = (text: string, key: string): string => (key ? text.split(key).join('[api_key]') : text)")
    expect(CODES).not.toMatch(/console\.(log|error|warn)/)
    const dev = CODES.slice(CODES.indexOf("if (flow === 'dev') {"), CODES.indexOf('const to = smsNumber(input.phone)'))
    expect(dev).toContain("status: 'dev', provider_ref: code")
    // the SMS code and the e-mailed one (14/12/2026): written to the log on the dev machine only
    expect(CODES.match(/provider_ref: code\b/g)).toHaveLength(2)
    expect(CODES).toContain("sender: 'email', status: 'dev', provider_ref: code")
    // جهاز التطوير: نفس أقفال الدخول السريع
    expect(CODES).toContain("devLoginEnabled((await headers()).get('host'))")
    // السرعة 18 (21/12/2026): مع «الرقم معروف؟»
    expect(CODE_PAGE).toContain('const [devCode, known] = await Promise.all([devCodeFor(pending), ')
  })

  it('لا اسم ولا رقم في أيّ عنوان: معرّف طلب الكود وحدو، والرقم مخبّي على الشاشة', () => {
    expect(ACTIONS).toContain('redirect(`/${locale}/client/entrer/code?c=${asked.id}`)')
    expect(ACTIONS).not.toMatch(/[?&](phone|name|full_name|tel)=/)
    expect(maskPhone('20123456')).toBe('20 ••• 456')
    expect(CODE_PAGE).toContain('ltr(maskPhone(pending.phone))')
    // shown once, masked; the second is the server lookup for «ابعثلي الكود بالإيميل» (14/12/2026), never shown
    expect(CODE_PAGE.match(/pending\.phone/g)).toHaveLength(2)
    expect(CODE_PAGE).toContain('pending.email ? phoneKnown(pending.phone) : Promise.resolve(false)')
    // خانة وحدة (صاحب المشروع 08/12/2026، كانت ستّة): تاخذ الكود من الرسالة (one-time-code في CodeField)، والخادم يلمّ «code»
    expect(CODE_PAGE).toContain('<CodeField id="code-input" n={CODE_DIGITS} describedBy="otp-err" autoFocus />')
    expect(ACTIONS).toContain(".getAll('code')")
  })

  it('العمليات العمومية محروسة: خانة للروبوتات، والوجهة وجهة حريف من الموقع وحدها', () => {
    const request = ACTIONS.slice(ACTIONS.indexOf('export async function requestPhoneCodeAction('), ACTIONS.indexOf('export async function resendPhoneCodeAction('))
    expect(request.indexOf("str(form, 'company_url') !== ''")).toBeLessThan(request.indexOf('await requestCode('))
    expect(request.indexOf('if (!(await codeFlow()))')).toBeLessThan(request.indexOf('await requestCode('))
    expect(ACTIONS).toContain("const safeNext = (next: string, locale: string): string => (next !== '' && next.length <= 600 && citizenNext(next, locale) === next ? next : '')")
    expect(FORM).toContain('<input name="company_url" tabIndex={-1} autoComplete="off" />')
    expect(read('components/ds/auth/SignupFormDs.tsx')).toContain('<input name="company_url" tabIndex={-1} autoComplete="off" />')
    expect(clientDoor('ar', '/ar/simulateur?kind=construction', true)).toBe('/ar/client/entrer?next=%2Far%2Fsimulateur%3Fkind%3Dconstruction')
    expect(clientDoor('ar', '', false)).toBe('/ar/client/inscription')
  })
})

describe('الحساب من أوّل لحظة', () => {
  it('الاسم والرقم والإيميل واجبين (الإيميل من 10/12/2026)', () => {
    expect(FORM).toContain('name="full_name" required')
    expect(FORM).toContain('name="phone" type="tel" inputMode="numeric" dir="ltr" required')
    expect(FORM).toMatch(/name="email" type="email" dir="ltr" required/)
    // «أنشئ حسابك» على طريقة مزاد (03/12/2026): كلمة السرّ والولاية والموافقة في النموذج الكامل برك — المحاكي يقعد قصير
    expect(FORM).toContain('{full ? (')
    expect(FORM.indexOf('name="password"')).toBeGreaterThan(FORM.indexOf('{full ? ('))
    expect(read('app/[locale]/simulateur/simulateur-view.tsx')).toContain('<PhoneDoor locale={locale} t={t} next={resultHref} idPrefix="gate" submit={t.sms.gateSubmit} />')
    expect(FORM).toContain('{s.consent}')
  })

  it('رقم جديد يُفتح له حساب وملفّ؛ ملفّ فتحته الإدارة يُربط؛ حساب ثبت رقمه يدخل — وكلمة السرّ ما تتبدّل كان أوّل مرّة', () => {
    expect(LOGIN).toContain("password: randomBytes(32).toString('base64url')")
    expect(LOGIN).toContain(".update({ user_id: userId, phone_verified_at: new Date().toISOString() }).eq('id', citizenId).is('user_id', null)")
    expect(LOGIN).toContain(".insert({ user_id: userId, full_name: fullName, phone: input.phone, email: input.email, created_by: userId, phone_verified_at: proof === 'sms' ? new Date().toISOString() : null })")
    expect(LOGIN).toContain("if (!profile || profile.status !== 'active') return { ok: false, error: 'suspended' }")
    // الحساب الواحد: شركة تسجّلت بالرقم تدخل بالكود؛ حساب بالإيميل (فريق، شريك قديم) لا
    expect(LOGIN).toContain("if (profile.kind === 'staff') return { ok: false, error: 'team' }")
    // a team account isn't «stopped»: it gets its own message (team_password), a company still has to be the same number
    expect(LOGIN).toContain("if (auth.user?.email !== phoneAlias(input.phone)) return { ok: false, error: 'suspended' }")
    // الجلسة على عميل الجلسة، برمز يولّده الخادم لحسابه هو
    expect(LOGIN).toContain("sb().auth.admin.generateLink({ type: 'magiclink', email: phoneAlias(input.phone) })")
    expect(LOGIN).toContain('const client = await authClient()')
    // كلمة السرّ تتبدّل في موضع واحد: أوّل مرّة يثبت الرقم على حساب موجود (tests/securite-sms.test.ts)
    // + «أنشئ حسابك» على طريقة مزاد (03/12/2026): كلمة السرّ اللي اختارها، على الحساب الجديد برك (login.created)
    expect(LOGIN.match(/updateUserById/g)).toHaveLength(2)
    expect(read('lib/actions/phone-code.ts')).toContain('if (signup && login.created) {')
    expect(LOGIN).toContain('if (!existing?.phone_verified_at && citizenId) {')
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
    expect(DOOR).toContain("if (session?.citizenId) redirect(next || `/${locale}/client`)")
    // داخل بلا ملفّ حريف: «افتح فضاء الحريف» في نفس الحساب (الحساب الواحد، الدفعة الثانية)
    expect(DOOR).toContain('if (session) redirect(clientDoor(locale, next, false))')
    expect(DOOR).toContain('if (!flow) redirect(clientDoor(locale, next, false))')
    // وباب التسجيل القديم يحوّل للجديد كي يكون الكود مفتوحاً: كلّ رابط قديم يوصل، بنفس الوجهة
    expect(read('app/[locale]/client/inscription/page.tsx')).toContain("if (await codeFlow()) redirect(clientDoor(locale, asked !== '' && citizenNext(asked, locale) === asked ? asked : '', true))")
    // الشاشتين في LoginViews (السرعة #4، 10/12/2026): الصفحة الحيّة ونسختها المخبّية connexion/porte يستعملوها
    expect(read('components/ds/auth/LoginViews.tsx')).toContain('<Link id="login-code" href={clientDoor(locale, typeof next === \'string\' ? next : \'\', true)}')
  })

  it('قبل التقدير: الزائر وحده، بإعداد من الإدارة — ولا رقم يُعرض قبل الدخول', () => {
    // ونفس الباب على «كيفاش نخلّص؟» (24/11/2026): فيها أرقام التقدير
    // «الحاسبة الذكية» (05/12/2026، صاحب المشروع: «المبلغ يبان بالكل … الكود بركة كي يبعث المطلب»): الدار ما تتسكّرش
    // وهي تحسب؛ المحاكي القديم (الحاسبة مسكّرة من الإدارة) يقعد بالباب كيما قبل
    expect(SIM).toContain("const gated = (view === 'result' || view === 'pay') && smsSettings.gate_estimate && !session && ((kind === 'construction' && !smart) || (kind === 'cloture' && clotureTotal !== null))")
    // التصميم (07/12/2026): الباب بطاقة وحدها في بلاصة «التقدير المفصّل»، والبطاقات ما تتعرضش معاه
    expect(SIM).toContain("{!gated && view === 'result' && kind === 'construction' && houseSheet()}")
    expect(SIM).toContain("{!gated && view === 'pay' && paySheet()}")
    expect(SIM).toContain('{gated && gate()}')
    const gate = SIM.slice(SIM.indexOf('const gate = () =>'), SIM.indexOf('const fresh = '))
    expect(gate).not.toContain('<Dt ')
    expect(gate).not.toContain('<Words ')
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
    expect((read('app/[locale]/admin/layout.tsx') + read('lib/admin-nav.ts'))).toContain("if (has('users.manage')) items.push({ href: `${base}/sms`, label: t.nav.sms, icon: 'phone', group: settings })")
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
