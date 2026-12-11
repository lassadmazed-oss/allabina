import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import {
  ACCOUNT_CODES_PER_HOUR,
  EMAIL_CODE_TTL_MINUTES,
  EMAIL_RESEND_GAP_SECONDS,
  EMAIL_SENDS_PER_REQUEST,
  HIDDEN_CODE,
  decideAccountCode,
  decideEmail,
  isAccountIdentifier,
  isResetStep,
  maskEmail,
  normalizeEmail,
  sameEmail,
  spacedCode,
} from '@/lib/password-reset'
import { STAFF_NOTIFICATION_KINDS, notificationLine } from '@/lib/notifications'
import { buildNotice } from '@/lib/notify-email-text'

/**
 * استرجاع كلمة السرّ بالإيميل — صاحب المشروع (23/11/2026): «نسيت كلمة المرور … يا إمّا جيميل ولّا يكلّمو
 * عون من اللَّبنة … يجيه ميل ويكلّمو عون … وإذا ما عندوش ميل نحلّولو الصفحة متاع الميل باش يدخّل الميل
 * متاعو … وإذا تعرّض مشكلة يكلّموه ولّا هو يكلّم عون من اللَّبنة».
 *
 * ما يُحرس هنا قبل كلّ شيء: الرمز لا يمشي وحده إلّا للإيميل المسجَّل في الحساب — أو، بكلمته «نحبّ حلّ
 * أسرع»، للإيميل اللي يكتبو حريف **بلا إيميل مسجّل** من جهاز دخل منّو لحسابه قبل.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const PORTAL = read('lib/actions/citizen-portal.ts')
const STAFF = read('lib/actions/citizens.ts')
const FLOW = read('lib/reset-flow.ts')
const PAGE = read('app/[locale]/citoyen/mot-de-passe/page.tsx')
const SQL = read('supabase/migrations/20261219090000_recuperation_email.sql')
const bodyOf = (source: string, name: string): string => {
  const start = source.indexOf(`export async function ${name}(`)
  expect(start, name).toBeGreaterThan(-1)
  const next = source.indexOf('\nexport ', start + 10)
  return source.slice(start, next === -1 ? undefined : next)
}

describe('القاعدة: الرمز يمشي وحده للإيميل المسجَّل فقط', () => {
  const now = Date.parse('2026-11-23T12:00:00Z')
  const base = { sends: 0, lastSentAt: null, now }

  it('الإيميل المسجّل: يُبعث — بلا فرق في الحروف الكبيرة ولا فراغات الأطراف', () => {
    expect(decideEmail({ ...base, accountEmail: 'Ali@Gmail.com', typedEmail: ' ali@gmail.com ' })).toBe('send')
    expect(sameEmail('Ali@Gmail.com', 'ali@gmail.com')).toBe(true)
    expect(normalizeEmail('  A@B.TN ')).toBe('a@b.tn')
  })

  it('إيميل آخر، أو بلا إيميل مسجّل: لا يُبعث شيء — عون يتأكّد أوّلاً', () => {
    // من يعرف نومرو حريف ويكتب إيميله هو: لا رمز
    expect(decideEmail({ ...base, accountEmail: 'ali@gmail.com', typedEmail: 'voleur@gmail.com' })).toBe('ask_agent')
    // «ما عندوش ميل»: الإيميل اللي يكتبو يستنّى اتّصال العون
    expect(decideEmail({ ...base, accountEmail: null, typedEmail: 'ali@gmail.com' })).toBe('ask_agent')
    expect(decideEmail({ ...base, accountEmail: '', typedEmail: '' })).toBe('ask_agent')
    expect(sameEmail(null, null)).toBe(false)
    expect(sameEmail('', '')).toBe(false)
  })

  it('الإعادة محدودة: دقيقة بين رمزين، وثلاثة في الطلب', () => {
    const match = { accountEmail: 'ali@gmail.com', typedEmail: 'ali@gmail.com', now }
    expect(decideEmail({ ...match, sends: 1, lastSentAt: new Date(now - (EMAIL_RESEND_GAP_SECONDS - 5) * 1000).toISOString() })).toBe('wait')
    expect(decideEmail({ ...match, sends: 1, lastSentAt: new Date(now - (EMAIL_RESEND_GAP_SECONDS + 5) * 1000).toISOString() })).toBe('send')
    expect(decideEmail({ ...match, sends: EMAIL_SENDS_PER_REQUEST, lastSentAt: null })).toBe('limit')
    expect(EMAIL_CODE_TTL_MINUTES).toBe(60)
  })

  it('العملية تبعث للإيميل المسجّل في الحساب — لا لما كُتب في النموذج', () => {
    const body = bodyOf(PORTAL, 'resetByEmailAction')
    // المسجّل: إيميل حقيقي على نفس الحساب يطابق المكتوب (ملفّ الحريف، ملفّ الشركة، الدخول)، وإلّا إيميل ملفّ الحريف (10/12/2026)
    expect(body).toContain('const accountEmail = owner?.emails.find((e) => sameEmail(e, email)) ?? request.citizen.email')
    expect(body).toContain('decideEmail({ accountEmail, typedEmail: email,')
    expect(body).toContain("if (decision === 'send' || decision === 'send_new') {")
    // المسجّل على عنوان الحساب؛ المكتوب لا يصل إلى دالّة البعث إلّا بقرار «send_new» (جهاز معروف، حساب بلا إيميل)
    expect(body).toContain("const to = decision === 'send' ? (accountEmail as string) : email")
    expect(body).toContain('emailResetCode(request.citizen, to, request.citizen.locale, null)')
    expect(body.match(/emailResetCode\(/g)?.length).toBe(1)
    // الكعكة تُقرأ قبل الردّ، وتُفحص مع ملفّ هذا الطلب وحده
    expect(body.indexOf('const token = await deviceToken()')).toBeLessThan(body.indexOf('after(async () => {'))
    expect(body).toContain('const knownDevice = await isKnownDevice(request.citizen.id, token)')
    // ما مشاش وحده ← الفريق يُبلَّغ
    expect(body).toContain('await askAgent({ ...request, email })')
  })

  it('الإيميل الجديد يمشي له الرمز بيد عون له صلاحيته، بعد ما يتأكّد — ويتسجّل في الملفّ كي يستعمل الرمز', () => {
    const body = bodyOf(STAFF, 'emailResetCodeAction')
    expect(body).toContain("await requireStaff(locale, 'citizens.access')")
    expect(body.indexOf('await requireStaff(')).toBeLessThan(body.indexOf('emailResetCode('))
    expect(body).toContain("if (outcome !== 'sent') redirect(")
    // السيكيوريتي (24/11/2026): العنوان اللي شافو العون، وتأكيد المكالمة للجديد، والتسجيل في الملفّ عند الاستعمال
    expect(body).toContain("const to = normalizeEmail(str(form, 'email'))")
    expect(body.indexOf("form.get('confirmed') !== 'on'")).toBeLessThan(body.indexOf('emailResetCode('))
    expect(body).not.toContain("from('citizens').update({ email")
    // ملفّ بلا حساب يُفعَّل برمز العون، لا بالإيميل
    expect(body).toContain("if (!citizen.user_id) redirect(")
    // لا رمز ولا إيميل كامل في سجلّ التدقيق ولا في العنوان
    expect(body).toContain('after: { email: maskEmail(to) }')
    expect(body).not.toMatch(/redirect\([^\n]*\$\{(to|issued|outcome)\b/)
  })
})

describe('«نحبّ حلّ أسرع»: الجهاز المعروف', () => {
  const now = Date.parse('2026-11-23T12:00:00Z')
  const base = { sends: 0, lastSentAt: null, now }
  const DEVICES = read('lib/citizen-devices.ts')

  it('حساب بلا إيميل + جهاز دخل منّو قبل: الرمز يمشي للإيميل اللي يكتبو توّا', () => {
    expect(decideEmail({ ...base, accountEmail: null, typedEmail: 'ali@gmail.com', knownDevice: true })).toBe('send_new')
    expect(decideEmail({ ...base, accountEmail: '', typedEmail: 'ali@gmail.com', knownDevice: true })).toBe('send_new')
  })

  it('جهاز غير معروف، ولّا حساب عندو إيميل آخر: العون يتأكّد — الجهاز ما يبدّلش إيميل مسجّل', () => {
    expect(decideEmail({ ...base, accountEmail: null, typedEmail: 'ali@gmail.com', knownDevice: false })).toBe('ask_agent')
    expect(decideEmail({ ...base, accountEmail: null, typedEmail: 'ali@gmail.com' })).toBe('ask_agent')
    expect(decideEmail({ ...base, accountEmail: 'ali@gmail.com', typedEmail: 'autre@gmail.com', knownDevice: true })).toBe('ask_agent')
    // والمسجّل يبقى على عنوان الحساب، بجهاز معروف أو لا
    expect(decideEmail({ ...base, accountEmail: 'ali@gmail.com', typedEmail: 'ALI@gmail.com', knownDevice: true })).toBe('send')
    // نفس حدود الإعادة
    expect(decideEmail({ accountEmail: null, typedEmail: 'ali@gmail.com', knownDevice: true, sends: EMAIL_SENDS_PER_REQUEST, lastSentAt: null, now })).toBe('limit')
  })

  it('الجهاز يتذكَّر بعد دخول ناجح فقط: دخول، تسجيل، وكلمة سرّ جديدة برمز', () => {
    const login = read('lib/actions/auth.ts')
    const body = login.slice(login.indexOf('export async function loginAction('), login.indexOf('export async function logoutAction('))
    expect(body.indexOf('signInWithPassword(')).toBeLessThan(body.indexOf('await rememberDevice('))
    expect(body.indexOf("profile.status !== 'active'")).toBeLessThan(body.indexOf('await rememberDevice('))
    // حريف دخل بتليفونو (مع باني الزائر في نفس الشرط، دمج 23/11/2026)
    expect(body).toContain("if (profile.kind === 'citizen') {")
    expect(body).toContain('if (citizen && phone) await rememberDevice(citizen.id as string)')
    const signup = bodyOf(PORTAL, 'citizenSignupAction')
    expect(signup.indexOf('signInWithPassword(')).toBeLessThan(signup.indexOf('await rememberDevice(citizen.id as string)'))
    const redeem = bodyOf(PORTAL, 'redeemCodeAction')
    expect(redeem.indexOf('consumeCode(')).toBeLessThan(redeem.indexOf('await rememberDevice(citizen.id as string)'))
    // لا تذكّر قبل الهويّة: طلب الاسترجاع نفسه لا يحطّ الكعكة
    for (const name of ['requestPasswordResetAction', 'resetByEmailAction', 'resetByAgentAction']) expect(bodyOf(PORTAL, name), name).not.toContain('rememberDevice(')
  })

  it('الكعكة رمز عشوائي بلا اسم ولا رقم، والقاعدة تحفظ بصمته فقط', () => {
    expect(DEVICES).toContain("randomBytes(32).toString('hex')")
    expect(DEVICES).toContain("{ httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: YEAR_SECONDS }")
    expect(DEVICES).toContain('token_hash: hashOf(token)')
    expect(DEVICES).not.toMatch(/token_hash: token\b|\btoken: token\b/)
    // معروف = نفس الحساب، نفس البصمة، وفي العام الأخير
    expect(DEVICES).toContain(".eq('citizen_id', citizenId).eq('token_hash', hashOf(token)).gte('last_seen_at', since)")
    expect(SQL).toContain('create table if not exists citizen_devices (')
    expect(SQL).toContain('primary key (citizen_id, token_hash)')
    expect(SQL).toContain('alter table citizen_devices enable row level security;')
  })

  it('الإيميل يتسجّل في الملفّ كي يستعمل الرمز — العنوان اللي تحفظ مع الرمز، موش اللي في الطلب', () => {
    const redeem = bodyOf(PORTAL, 'redeemCodeAction')
    const adopt = 'if (checked.sentTo && !sameEmail(citizen.email as string | null, checked.sentTo) && !otherFileEmail) {'
    expect(redeem).toContain(adopt)
    expect(redeem).toContain(".update({ email: checked.sentTo }).eq('id', citizen.id)")
    // الطلب ينجم يكتب فيه أيّ واحد يعرف الرقم: ما يُقرأش منه الإيميل (السيكيوريتي، 24/11/2026)
    expect(redeem).not.toContain(".eq('channel', 'email')")
    // بعد التثبّت من الرمز، وقبل ما يتسكّر الطلب
    expect(redeem.indexOf('consumeCode(')).toBeLessThan(redeem.indexOf(adopt))
    expect(redeem.indexOf(adopt)).toBeLessThan(redeem.indexOf(".update({ status: 'handled'"))
  })

  it('سياسة الخصوصية تذكر الكعكة، والصفحة تقولها للحريف', () => {
    expect(ar.legal.cookies).toContain('تتذكّر جهازك')
    expect(fr.legal.cookies).toContain('reconnaît votre appareil')
    expect(ar.space.resetEmailLede).toContain('نفس التليفون')
  })
})

describe('الصفحة لا تكشف من له ملفّ ولا أيّ إيميل مسجّل', () => {
  it('نفس التحويل في كلّ الحالات، والبعث بعد الردّ', () => {
    const email = bodyOf(PORTAL, 'resetByEmailAction')
    expect(email.match(/redirect\(done\)/g)?.length).toBe(1)
    expect(email).toContain('const done = `${page}?demande=${id}&etape=code&via=email`')
    // كلّ ما يفرّق بين الحالات داخل after: لا فرق في الجواب ولا في وقته
    expect(email.indexOf('after(async () => {')).toBeLessThan(email.indexOf('getResetRequest(id)'))
    const agent = bodyOf(PORTAL, 'resetByAgentAction')
    expect(agent.match(/redirect\(done\)/g)?.length).toBe(1)
    expect(agent.indexOf('after(async () => {')).toBeLessThan(agent.indexOf('getResetRequest(id)'))
  })

  it('رقم بلا ملفّ: معرّف عشوائي، نفس الشاشات، ولا سطر في القاعدة', () => {
    const request = bodyOf(PORTAL, 'requestPasswordResetAction')
    expect(request).toContain('let id: string = randomUUID()')
    // شركة ولّا مهندس بلا ملفّ حريف والرقم على ملفّ الشركة: طلب بلا ملفّ (10/12/2026)؛ رقم بلا حتّى حساب: لا سطر
    expect(request).toContain('const company = citizen ? null : await resetAccountForPhone(phone)')
    expect(request).toContain('insert({ phone, citizen_id: citizen?.id ?? null })')
    expect(request.indexOf('if (citizen || company) {')).toBeLessThan(request.indexOf('.insert('))
  })

  it('الصفحة لا تقرأ الطلب ولا الحريف: لا رقم ولا إيميل يُعرض منها', () => {
    expect(PAGE).not.toMatch(/getResetRequest|from\('citizens'\)|from\('password_reset_requests'\)|maskEmail/)
    expect(PAGE).toContain("const id = isUuid(sp.demande ?? '') ? (sp.demande as string) : null")
    expect(isResetStep('email') && isResetStep('agent') && isResetStep('code') && isResetStep('choix')).toBe(true)
    expect(isResetStep('admin')).toBe(false)
  })

  it('شاشة بشاشة: الرقم، الاختيار، الإيميل، ثمّ الرمز — ورقم الشركة تحت كلّ نتيجة', () => {
    for (const marker of ["{step === 'phone' && (", "{step === 'choix' && (", "{step === 'email' && (", "{(step === 'agent' || step === 'code') && ("]) expect(PAGE, marker).toContain(marker)
    expect(PAGE).toContain('<Link id="reset-by-email" href={at(\'email\')}')
    expect(PAGE).toContain('<button id="reset-by-agent" type="submit"')
    expect(PAGE).toContain('<a href={companyPhoneHref()}')
    // النتيجة فوق النموذج
    const result = PAGE.slice(PAGE.indexOf("{(step === 'agent' || step === 'code') && ("))
    expect(result.indexOf('{s.resetAgentSent}')).toBeLessThan(result.indexOf('{redeem('))
    expect(result.indexOf('{s.resetEmailSent}')).toBeLessThan(result.indexOf('{redeem('))
  })
})

describe('الرمز لا يُكتب في أيّ مكان يُقرأ', () => {
  it('سجلّ الإيميلات يحفظ نسخة بلا الرمز، والرسالة لا تُعاد وحدها', () => {
    const emails = read('lib/emails.ts')
    const secret = emails.slice(emails.indexOf('export async function sendSecretEmail('), emails.indexOf('// ───────────────────────────────────────────────── من يُراسَل'))
    expect(secret).toContain('const stored = renderEmail(input.kind, input.locale, signed(input.data), siteUrl())')
    expect(secret).toContain('const real = renderEmail(input.kind, input.locale, signed(input.secretData), siteUrl())')
    expect(secret).toContain('body_text: stored.text,')
    expect(secret).toContain('body_html: stored.html,')
    expect(secret).toContain('attempts: RETRY_ATTEMPTS,')
    expect(secret).toContain('text: real.text, html: real.html')
    expect(secret).not.toMatch(/body_(text|html): real\./)
  })

  it('المحفوظ بلا أرقام، والمبعوث بالرمز؛ وإيميل لم يخرج يُبطل رمزه', () => {
    expect(FLOW).toContain('data: { company: citizen.full_name, notice: notice(HIDDEN_CODE) },')
    expect(FLOW).toContain('secretData: { company: citizen.full_name, notice: notice(spacedCode(issued.code)) },')
    expect(FLOW).toContain("if (outcome !== 'sent') await cancelCodes(citizen.id)")
    expect(FLOW).toContain("issueCode(citizen.id, 'reset', actorId, EMAIL_CODE_TTL_MINUTES, to)")
    expect(HIDDEN_CODE).not.toMatch(/\d/)
    expect(spacedCode('12345678')).toBe('1234 5678')
    expect(maskEmail('mohamed@gmail.com')).toBe('m•••@gmail.com')
    expect(maskEmail('x')).toBe('•••')
  })

  it('رمز الإيميل ساعة، ورمز العون يوم', () => {
    const codes = read('lib/account-codes.ts')
    expect(codes).toContain('actorId: string | null, ttlMinutes: number = CODE_TTL_HOURS * 60')
    expect(codes).toContain('new Date(now.getTime() + ttlMinutes * 60_000)')
    expect(codes).toContain('export async function cancelCodes(citizenId: string)')
  })
})

describe('الفريق يُبلَّغ: إشعار وإيميل، مرّة واحدة لكلّ طلب', () => {
  it('النوع الجديد في القاعدة وفي الكود وفي القاموسين', () => {
    expect(STAFF_NOTIFICATION_KINDS).toContain('staff.password_reset')
    expect(SQL).toContain("'staff.password_reset'")
    for (const dict of [ar, fr]) expect((dict.notify.kinds as Record<string, string>)['staff.password_reset']).toBeTruthy()
    const line = notificationLine({ id: 1, kind: 'staff.password_reset', request_id: null, payload: { name: 'سالم' }, link: '/admin/citoyens/x#account', read_at: null, created_at: '2026-11-23' }, ar, 'ar')
    expect(line.text).toContain('سالم')
    expect(line.href).toBe('/ar/admin/citoyens/x#account')
  })

  it('مرّة واحدة: الطلب يُعلَّم قبل الإشعار، ورقم بلا ملفّ حريف ولا شركة لا يبلّغ أحداً', () => {
    const ask = FLOW.slice(FLOW.indexOf('export async function askAgent('))
    expect(ask).toContain('if (request.agent_asked_at) return')
    // رقم بلا ملفّ حريف: نبحث عن حساب شركة واحد؛ ما لقيناش = لا مطالبة ولا إشعار
    expect(ask).toContain('if (!request.citizen) {')
    expect(ask).toContain('if (!supplier) return')
    expect(ask).toContain(".is('agent_asked_at', null)")
    expect(ask).toContain("p_permission: 'citizens.access', p_kind: 'staff.password_reset'")
    // شركة تدخل بالإيميل (تكملة #5، 11/12/2026): فريق الشركاء، والرابط لملفّ الشركة
    expect(ask).toContain("p_permission: 'suppliers.approve', p_kind: 'staff.password_reset'")
    expect(ask).toContain('/admin/fournisseurs/${s.id}#account-reset')
    expect(ask.indexOf('if (!claimed) return')).toBeLessThan(ask.indexOf("rpc('notify_staff'"))
  })

  it('إيميل الفريق: من هو، رقمه، والإيميل اللي كتبو — وما يلزم يعمل', () => {
    const ctx = { t: ar, locale: 'ar' as const, site: 'https://www.allabina.site', governorate: () => null, name: null }
    const plain = buildNotice({ audience: 'team', kind: 'password_reset', payload: { client: 'سالم', phone: '29000001' }, link: '/admin/citoyens/x#account' }, ctx)
    expect(plain?.subject).toBe(ar.notify.email.resetSubject)
    expect(plain?.next).toEqual([ar.notify.email.resetNext])
    expect(plain?.link?.[1]).toBe('https://www.allabina.site/ar/admin/citoyens/x#account')
    const typed = buildNotice({ audience: 'team', kind: 'password_reset', payload: { client: 'سالم', phone: '29000001', email: 'a@b.tn' }, link: null }, ctx)
    expect(typed?.next).toEqual([ar.notify.email.resetNextEmail])
    expect(typed?.recap.some(([label]) => label === ar.notify.email.resetEmail)).toBe(true)
  })
})

describe('الترحيل والنصوص', () => {
  it('أعمدة اختيارية أو بقيمة أصلية: ما سبق من طلبات يبقى «عون يكلّمو»', () => {
    expect(SQL).toContain("add column if not exists channel text not null default 'agent' check (channel in ('agent', 'email'))")
    for (const column of ['email text', 'code_sent_at timestamptz', 'code_sends smallint not null default 0', 'agent_asked_at timestamptz']) expect(SQL, column).toContain(`add column if not exists ${column}`)
    // لا اسم مخطّط مكتوب (tests/deploy.test.ts): الترحيل يمشي في مخطّط الإنتاج كما هو
    expect(SQL).not.toMatch(/\bpublic\./)
  })

  it('كلّ نصّ جديد بالعربية والفرنسية، والإيميل يقول «ما تعطي الرمز لحدّ»', () => {
    const keys = ['resetChooseTitle', 'resetByEmail', 'resetByAgent', 'resetEmailTitle', 'resetEmailLede', 'resetEmailSent', 'resetAgentSent', 'resetCallUs', 'resetCodeTitle', 'resetMailSubject', 'resetMailIntro', 'resetMailNext', 'resetMailNotYou', 'addEmailTitle'] as const
    for (const dict of [ar, fr]) for (const key of keys) expect(dict.space[key], key).toBeTruthy()
    expect(ar.space.resetMailNext).toContain('ما تعطي الرمز لحدّ')
    // الجواب بعد الإيميل لا يؤكّد شيئاً: «كان هذا هو الإيميل المسجّل…»
    expect(ar.space.resetEmailSent.startsWith('كان هذا هو الإيميل المسجّل في حسابك، ولّا كنت على نفس التليفون')).toBe(true)
    expect(fr.space.resetEmailSent.startsWith('Si c’est l’e-mail enregistré')).toBe(true)
  })

  it('فضاء الحريف يذكّر من ما كتبش إيميله', () => {
    const home = read('app/[locale]/citoyen/(espace)/page.tsx')
    expect(home).toContain('addEmail={me && !me.email ? emailStep(locale, base) : null}')
    expect(readFileSync('components/espaces/client/ClientHome.tsx', 'utf8')).toContain('<p className="es-quiet-line" id="add-email">')
  })
})

describe('«إيه، زيدهم»: الشركاء والفريق برمز على إيميل الدخول', () => {
  const CODES = read('lib/account-codes.ts')
  const account = FLOW.slice(FLOW.indexOf('export async function emailUserCode('), FLOW.indexOf('export async function askAgent('))
  const helperOf = (name: string): string => {
    const start = PORTAL.indexOf(`async function ${name}(`)
    expect(start, name).toBeGreaterThan(-1)
    return PORTAL.slice(start, PORTAL.indexOf('\n}\n', start) + 2)
  }

  it('نفس الخانة: فيها @ = حساب شريك ولّا فريق، وإلّا تليفون حريف', () => {
    expect(isAccountIdentifier('Partenaire@Gmail.com')).toBe(true)
    expect(isAccountIdentifier('20 111 222')).toBe(false)
    const request = bodyOf(PORTAL, 'requestPasswordResetAction')
    expect(request.indexOf("if (isAccountIdentifier(str(form, 'phone'))) return resetAccountByEmail(page, str(form, 'phone'))")).toBeLessThan(request.indexOf('normalizePhone('))
    const redeem = bodyOf(PORTAL, 'redeemCodeAction')
    expect(redeem.indexOf('if (isAccountIdentifier(rawPhone)) return redeemAccountCode(')).toBeLessThan(redeem.indexOf("if (!phone) return { error: 'phone_invalid'"))
  })

  it('الرمز يمشي لإيميل حقيقي مكتوب على الحساب، لحساب مفعَّل (كلّ الأنواع من 10/12/2026)', () => {
    // الحساب من إيميل الدخول ولّا ملفّ الحريف ولّا ملفّ الشركة (lib/reset-accounts.ts)، موقوف: لا
    expect(account).toContain("const to = account.emails.find((e) => sameEmail(e, typed))")
    expect(account).toContain("if (!to) return 'none'")
    expect(account).toMatch(/\n    to,\n/)
    expect(account).not.toMatch(/to: typed/)
    expect(FLOW).toContain('const account = await resetAccountForEmail(typedEmail)')
    expect(FLOW).toContain("if (!account) return 'none'")
    // نسخة السجلّ بلا أرقام، والإيميل اللي ما خرجش يُبطل رمزه
    expect(account).toContain('data: { company: account.fullName, notice: notice(HIDDEN_CODE) },')
    expect(account).toContain('secretData: { company: account.fullName, notice: notice(spacedCode(issued.code)) },')
    expect(account).toContain("if (outcome !== 'sent') await cancelUserCodes(account.userId)")
    expect(account).toContain('issueUserCode(account.userId, EMAIL_CODE_TTL_MINUTES)')
    expect(account).toContain("next: [via === 'email' ? s.resetMailNextAccount : s.resetMailNext,")
  })

  it('حدّ الإعادة: ثلاثة رموز في الساعة، وبينها دقيقة', () => {
    const now = Date.parse('2026-11-23T12:00:00Z')
    expect(ACCOUNT_CODES_PER_HOUR).toBe(3)
    expect(decideAccountCode({ sentInHour: 0, lastSentAt: null, now })).toBe('send')
    expect(decideAccountCode({ sentInHour: 1, lastSentAt: new Date(now - 30_000).toISOString(), now })).toBe('wait')
    expect(decideAccountCode({ sentInHour: 2, lastSentAt: new Date(now - (EMAIL_RESEND_GAP_SECONDS + 1) * 1000).toISOString(), now })).toBe('send')
    expect(decideAccountCode({ sentInHour: ACCOUNT_CODES_PER_HOUR, lastSentAt: null, now })).toBe('limit')
    expect(account.indexOf("if (decision !== 'send') return decision")).toBeLessThan(account.indexOf('issueUserCode('))
  })

  it('نفس الشاشة لإيميل بحساب ولّا بلاش، والبعث بعد الردّ', () => {
    const helper = helperOf('resetAccountByEmail')
    expect(helper.indexOf('after(async () => {')).toBeLessThan(helper.indexOf('emailAccountCode(email)'))
    expect(helper).toContain('redirect(`${page}?etape=code&via=compte`)')
    // لا شيء من الحساب في العنوان ولا في الجواب
    expect(helper.match(/redirect\(/g)?.length).toBe(2)
    expect(PAGE).toContain("const forAccount = sp.via === 'compte'")
    const result = PAGE.slice(PAGE.indexOf("{(step === 'agent' || step === 'code') && ("))
    expect(result.indexOf('{s.resetAccountSent}')).toBeLessThan(result.indexOf('{redeem('))
  })

  it('الرمز: بصمة مفصولة عن الحريف، يتثبّت منه قبل قاعدة الطول، ويُستهلك مرّة واحدة', () => {
    expect(CODES).toContain("createHash('sha256').update(`user:${userId}:${code}`)")
    expect(CODES).toContain("insert({ user_id: userId, purpose: 'reset', code_hash: userHashOf(userId, code)")
    const spend = CODES.slice(CODES.indexOf('export async function spendUserCode('))
    expect(spend).toMatch(/\.update\(\{ used_at:[^}]+\}\)\s*\.eq\('id', rowId\)\s*\.is\('used_at', null\)/)
    const check = CODES.slice(CODES.indexOf('export async function checkUserCode('), CODES.indexOf('export async function spendUserCode('))
    expect(check).toContain('await claimAttempt({ userId })')
    expect(check).not.toContain('used_at:')
    const redeem = helperOf('redeemAccountCode')
    expect(redeem.indexOf('checkUserCode(account.userId, code)')).toBeLessThan(redeem.indexOf('STAFF_PASSWORD_MIN'))
    expect(redeem.indexOf('STAFF_PASSWORD_MIN')).toBeLessThan(redeem.indexOf('spendUserCode(codeRow)'))
    expect(redeem.indexOf('spendUserCode(codeRow)')).toBeLessThan(redeem.indexOf('updateUserById('))
    expect(redeem).toContain("if (!account) return { error: 'account_code_invalid'")
    expect(redeem).toContain('app_metadata: { temp_password: false }')
    expect(redeem).not.toContain('rememberDevice(')
  })

  it('الترحيل: الرمز لحريف ولّا لحساب، واحد منهم بالضبط', () => {
    expect(SQL).toContain('alter table account_codes alter column citizen_id drop not null;')
    expect(SQL).toContain('add column if not exists user_id uuid references users (id) on delete cascade')
    expect(SQL).toContain('check ((citizen_id is null) <> (user_id is null))')
    for (const dict of [ar, fr]) for (const key of ['resetIdentifier', 'resetAccountEmail', 'resetAccountSent', 'resetAccountLede', 'resetAccountPasswordHint', 'resetMailNextAccount'] as const) expect(dict.space[key], key).toBeTruthy()
    expect((ar.journal.actions as Record<string, string>)['user.password_reset']).toBeTruthy()
    expect((fr.journal.actions as Record<string, string>)['user.password_reset']).toBeTruthy()
  })
})
