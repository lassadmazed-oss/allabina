import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FORM_LIMITS, slotAnswer } from '@/lib/form-limit-rules'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * حماية الفورمات العمومية من السبام (24/11/2026، «إيه، ابدا بحماية الفورمات من السبام»): كلّ فورم يبعثو
 * زائر بلا حساب عندو حدّ لكلّ جهاز وسقف للنهار، يُعدّان ويُكتبان في نفس اللحظة في القاعدة.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const SQL = read('supabase/migrations/20261225090000_limites_formulaires.sql')
const LIMITS = read('lib/form-limits.ts')
const bodyOf = (file: string, name: string) => {
  const src = read(file)
  const start = src.indexOf(`export async function ${name}(`)
  const next = src.indexOf('\nexport async function', start + 10)
  return src.slice(start, next < 0 ? undefined : next)
}

/** كلّ فعل عمومي وفورمو — ما يتنسى حتّى واحد */
const PUBLIC_FORMS: [string, string, string][] = [
  ['lib/actions/auth.ts', 'supplierSignupAction', 'partner_signup'],
  ['lib/actions/citizen-portal.ts', 'citizenSignupAction', 'citizen_signup'],
  // «ابعثلنا» من التقدير بلا كلمة سرّ (V4، 07/12/2026): يفتح حساب كيما التسجيل، بنفس الحدّ
  ['lib/actions/send-estimate.ts', 'sendEstimateAction', 'citizen_signup'],
  ['lib/actions/citizen-portal.ts', 'requestPasswordResetAction', 'password_reset'],
  ['lib/actions/citizen-portal.ts', 'resetByEmailAction', 'password_reset'],
  ['lib/actions/partners.ts', 'sendPartnerLeadAction', 'partner_lead'],
  ['lib/actions/quotes.ts', 'requestQuoteAction', 'quote_request'],
  ['lib/actions/pros.ts', 'submitProApplicationAction', 'pro_application'],
  ['lib/actions/ads.ts', 'submitAdRequestAction', 'ad_request'],
]

describe('القاعدة: العدّ والكتابة في نفس اللحظة', () => {
  it('جدول مقفول، بصمات وحدها، وقفل قصير لكلّ فورم', () => {
    expect(SQL).toContain('alter table form_hits enable row level security;')
    expect(SQL).toContain("key_hash text check (key_hash is null or key_hash ~ '^[0-9a-f]{64}$')")
    expect(SQL).not.toMatch(/\bip\s+text\b|ip_address/)
    const fn = SQL.slice(SQL.indexOf('create or replace function take_form_slot('), SQL.indexOf('end $$;'))
    expect(fn.indexOf("perform pg_advisory_xact_lock(hashtext('form_hits:' || p_form));")).toBeGreaterThan(-1)
    expect(fn.indexOf('pg_advisory_xact_lock')).toBeLessThan(fn.indexOf('select count(*)'))
    expect(fn.indexOf("return 'key'")).toBeLessThan(fn.indexOf("return 'day'"))
    expect(fn.indexOf("return 'day'")).toBeLessThan(fn.indexOf('insert into form_hits'))
    // ما فات يومين يتمحى: الجدول ما يكبرش
    expect(fn).toContain("delete from form_hits where form = p_form and created_at < now() - interval '2 days';")
    expect(SQL).toContain('revoke execute on all functions in schema public from public, anon, authenticated;')
    expect(SQL).not.toMatch(/security definer/i)
  })

  it('الجواب: الجهاز، النهار، ولّا يتقبل — والقاعدة كي تطيح ما تحبسش حريف حقيقي', () => {
    expect(slotAnswer(null)).toBe('ok')
    expect(slotAnswer('key')).toBe('too_many')
    expect(slotAnswer('day')).toBe('busy')
    expect(slotAnswer(undefined)).toBe('ok')
    // أوديت 06/12/2026: الفورمات اللي تبعث إيميل تتسكّر كي القاعدة تطيح (slotOnError، tests/audit-0612.test.ts)
    expect(LIMITS).toContain('return error ? slotOnError(form) : slotAnswer(data)')
    expect(LIMITS).toContain('} catch {\n    return slotOnError(form)')
  })

  it('الحدود: الجهاز واسع، والسقف اليومي هو اللي يحبس — والدخول بلا سقف يومي', () => {
    for (const [name, l] of Object.entries(FORM_LIMITS)) {
      expect(l.perKey, name).toBeGreaterThan(0)
      expect(l.windowMinutes, name).toBeGreaterThan(0)
      if (l.perDay !== null) expect(l.perDay, name).toBeGreaterThan(l.perKey)
    }
    expect(FORM_LIMITS.login_ip.perDay).toBeNull()
    expect(FORM_LIMITS.login_id.perDay).toBeNull()
    // تسجيل الشريك يبعث إيميل للعنوان المكتوب: أصغر سقف
    expect(FORM_LIMITS.partner_signup.perDay).toBe(Math.min(...Object.values(FORM_LIMITS).map((l) => l.perDay ?? Infinity)))
  })

  it('نفس بصمة الجهاز متاع كود الـSMS', () => {
    expect(read('lib/phone-codes.ts')).toContain('const ipHash = clientIpHash')
    expect(LIMITS).toContain("createHash('sha256').update(`${value}:${process.env.SUPABASE_SECRET_KEY ?? ''}`).digest('hex')")
  })
})

describe('كلّ فورم عمومي', () => {
  it.each(PUBLIC_FORMS)('%s · %s ← %s', (file, name, form) => {
    const body = bodyOf(file, name)
    expect(body).toContain(`await takeFormSlot('${form}')`)
    // الحدّ قبل ما يتكتب شيء ولّا يتبعث
    const slot = body.indexOf(`await takeFormSlot('${form}')`)
    for (const write of ['.insert(', 'createUser(', 'after(async', 'resetAccountByEmail(']) {
      const at = body.indexOf(write)
      if (at > -1 && !(write === 'after(async' && body.indexOf('after(() => flushNotificationEmails())') === at)) expect(slot, `${name}: ${write}`).toBeLessThan(at)
    }
    // والجواب يتقال للزائر
    expect(body).toMatch(/form_busy'? : '?form_too_many|'form_busy' : 'form_too_many'/)
  })

  it('الدخول: كلّ محاولة تُحسب قبل ما نسألو خادم التوثيق، للجهاز وللحساب', () => {
    const login = bodyOf('lib/actions/auth.ts', 'loginAction')
    expect(login).toContain("await takeFormSlot('login_ip')")
    expect(login).toContain("await takeFormSlot('login_id', keyHash(`login:${phone ?? email}`))")
    expect(login.indexOf("takeFormSlot('login_id'")).toBeLessThan(login.indexOf('signInWithPassword('))
    expect(login).toContain("return { error: 'too_many', email }")
    expect(read('components/ds/auth/LoginFormDs.tsx')).toMatch(/state\.error === 'too_many' \? \(\s+x\.tooMany\s+\)/)
    // الشاشتين في LoginViews (السرعة #4، 10/12/2026): الصفحة الحيّة ونسختها المخبّية connexion/porte يستعملوها
    expect(read('components/ds/auth/LoginViews.tsx')).toContain('tooMany: t.auth.tooMany,')
  })

  it('الخانة المخبّية للروبوت في فورمات التسجيل، والسيرفر يقراها', () => {
    for (const f of ['components/SignupForm.tsx', 'components/PhoneDoor.tsx', 'components/ds/auth/SignupFormDs.tsx', 'components/ds/auth/fields.tsx']) {
      expect(read(f), f).toContain('<input name="company_url" tabIndex={-1} autoComplete="off" />')
    }
    // التسجيل بكلمة السرّ و«افتح فضاء الحريف» (07/12/2026): نفس الخانة من fields.tsx
    for (const f of ['components/ds/auth/SignupPassFormDs.tsx', 'components/ds/auth/ClientLinkFormDs.tsx']) expect(read(f), f).toContain('<BotField />')
    expect(bodyOf('lib/actions/auth.ts', 'supplierSignupAction')).toContain("if (String(form.get('company_url') ?? '') !== '') return { error: 'generic', values }")
    expect(bodyOf('lib/actions/citizen-portal.ts', 'citizenSignupAction')).toContain("if (str(form, 'company_url') !== '') return { error: 'generic', values }")
  })

  it('الكلمات بالعربي والفرنسي', () => {
    for (const dict of [ar, fr]) {
      const err = dict.err as Record<string, string>
      expect(err.form_too_many).toBeTruthy()
      expect(err.form_busy).toBeTruthy()
      expect(dict.auth.tooMany).toBeTruthy()
      // الصفحة اللي نبعثولها تبان بنفس الاسم في القائمة
      expect(err.form_busy).toContain(dict.legal.contactTitle)
      expect(err.form_too_many).toContain(dict.legal.contactTitle)
    }
  })
})
