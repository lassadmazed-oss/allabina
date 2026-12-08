import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { backTarget, parentOf } from '@/lib/back'
import { v4settingsAr, v4settingsFr } from '@/lib/i18n/v4/settings'

/**
 * «الإعدادات» متاع الحريف (agent 3, owner 08/12/2026: change password, change phone number with an SMS code, delete the
 * account, cleanly). These pins keep the safety rules of app/[locale]/citoyen/(espace)/profil and its actions in place:
 * the client only ever touches their own account, a new number is proven by a code sent to it, and closing an account
 * never deletes a business record.
 */

const PAGE = readFileSync('app/[locale]/citoyen/(espace)/profil/page.tsx', 'utf8')
const ACTIONS = readFileSync('lib/actions/citizen-account.ts', 'utf8')
const HELPERS = readFileSync('lib/citizen-account.ts', 'utf8')
const RUNTIME = readFileSync('components/espaces/client/SettingsRuntime.tsx', 'utf8')
const AUTH_RUNTIME = readFileSync('components/ds/auth/AuthRuntime.tsx', 'utf8')
const BYE = readFileSync('app/[locale]/citoyen/au-revoir/page.tsx', 'utf8')
const SQL = readFileSync('supabase/migrations/20270410090000_v4_client_account_close.sql', 'utf8')

const bodyOf = (src: string, name: string): string => {
  const start = src.indexOf(`export async function ${name}(`)
  expect(start, name).toBeGreaterThan(-1)
  const next = src.indexOf('\nexport ', start + 10)
  return src.slice(start, next === -1 ? undefined : next)
}

const keysOf = (o: unknown, at = ''): string[] =>
  o && typeof o === 'object'
    ? Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => [`${at}${k}`, ...keysOf(v, `${at}${k}.`)])
    : []

const ACTION_NAMES = [
  'saveMyDetailsAction',
  'setMyPasswordAction',
  'requestPhoneChangeAction',
  'resendPhoneChangeAction',
  'cancelPhoneChangeAction',
  'confirmPhoneChangeAction',
  'closeMyAccountAction',
]

describe('«الإعدادات»: النصوص', () => {
  it('العربي والفرنسي نفس المفاتيح، وحتّى نصّ فارغ', () => {
    expect(keysOf(v4settingsFr).sort()).toEqual(keysOf(v4settingsAr).sort())
    for (const t of [v4settingsAr, v4settingsFr]) {
      const walk = (o: unknown): void => {
        if (typeof o === 'string') expect(o.trim().length).toBeGreaterThan(0)
        else if (o && typeof o === 'object') Object.values(o).forEach(walk)
      }
      walk(t)
    }
  })

  it('كلّ رسالة ترجّعها العمليات عندها نصّ', () => {
    const codes = new Set([...ACTIONS.matchAll(/back\(locale, '\w+', '(?:ok|err)', '(\w+)'\)/g)].map((m) => m[1]))
    // أخطاء الكود (lib/phone-codes.ts CodeError) تمرّ كما هي
    for (const c of ['code_wait', 'code_too_many', 'code_cap', 'code_unavailable', 'code_send_failed']) codes.add(c)
    // the sign-in limit is told apart from a wrong password (lib/citizen-account.ts passwordMatches → 'busy')
    expect(HELPERS).toContain("if (error?.status === 429) return 'busy'")
    expect(ACTIONS.match(/pw === 'busy' \? 'password_busy' : 'password_wrong'/g)).toHaveLength(3)
    codes.add('password_busy')
    expect(codes.size).toBeGreaterThan(20)
    for (const c of codes) expect(v4settingsAr.flash, c).toHaveProperty(c)
  })

  it('الصفحة ما فيهاش عنوان ولا معطيات ماليّة (المالية عند الفريق)', () => {
    expect(PAGE).not.toMatch(/name="(address|income|spouse_income|charges|personal_contribution|family_status|dependents)"/)
    expect(PAGE).toContain('name="full_name"')
    expect(PAGE).toContain('name="email"')
    expect(PAGE).toContain('name="governorate_code"')
  })
})

describe('«الإعدادات»: الحريف يبدّل حسابو هو برك', () => {
  it('كلّ عملية تطلب جلسة الحريف، وما تقرا حتّى معرّف من النموذج', () => {
    for (const name of ACTION_NAMES) {
      const body = bodyOf(ACTIONS, name)
      expect(body.slice(0, 300), name).toContain('await requireCitizen(locale)')
    }
    expect(ACTIONS).not.toMatch(/form\.get\('(citizen_id|user_id|id)'\)|str\(form, '(citizen_id|user_id|id)'\)/)
    expect(ACTIONS).toContain('session.citizenId')
    expect(ACTIONS).toContain('session.userId')
  })

  it('كلمة السرّ بنفس قواعد التسجيل: 8 لـ72، الحالية قبل كلّ تبديل', () => {
    expect(HELPERS).toMatch(/PASSWORD_LIMITS = \{ min: 8, max: 72 \}/)
    const body = bodyOf(ACTIONS, 'setMyPasswordAction')
    expect(body.indexOf('passwordMatches(')).toBeGreaterThan(-1)
    expect(body.indexOf('passwordMatches(')).toBeLessThan(body.indexOf('updateUserById('))
    // فحص الكلمة ما يسكّرش جلساتو الأخرى
    expect(HELPERS).toContain("signOut({ scope: 'local' })")
  })

  it('مؤشّر القوّة والشروط هي نفسها متاع التسجيل', () => {
    const rules = (src: string) => src.match(/const RULES: Record<string, \(p: string\) => boolean> = \{[^\n]+\}/)?.[0]
    expect(rules(RUNTIME)).toBeTruthy()
    expect(rules(RUNTIME)).toBe(rules(AUTH_RUNTIME))
    expect(PAGE).toContain("(['len', 'num', 'abc'] as const)")
  })
})

describe('«الإعدادات»: تبديل الرقم بكود SMS للرقم الجديد', () => {
  const ask = bodyOf(ACTIONS, 'requestPhoneChangeAction')
  const confirm = bodyOf(ACTIONS, 'confirmPhoneChangeAction')

  it('الطلب: الرقم صحيح وجديد، كلمة السرّ، الروبوتات، الرقم موش مستعمل، ثمّ الكود من وحدتنا', () => {
    const order = ['normalizePhone(', 'passwordMatches(', 'humanCheck(', 'phoneTaken(', 'codeFlow(', 'requestCode(', 'keepPhoneChange(']
    let at = -1
    for (const step of order) {
      const i = ask.indexOf(step)
      expect(i, step).toBeGreaterThan(at)
      at = i
    }
    // ما يمشي حتّى شيء شخصي في الرابط: الرقم الجديد في كعكة مختومة، والرابط فيه الجزء والرسالة برك
    expect(ACTIONS).not.toMatch(/[?&](phone|tel|code)=/)
    expect(HELPERS).toContain('sealWith(')
    expect(HELPERS).toContain('httpOnly: true')
  })

  it('التثبيت: الكود يتعدّ في القاعدة، الرقم يتعاود يتفحص، ثمّ الدخول والملفّ والحساب يتبدّلو مع بعض', () => {
    const order = ['readPhoneChange(', 'verifyCode(', 'phoneTaken(', 'phoneAlias(', ".from('citizens')", 'phone_verified_at', ".from('users')", 'clearPhoneChange(']
    let at = -1
    for (const step of order) {
      const i = confirm.indexOf(step, at + 1)
      expect(i, step).toBeGreaterThan(at)
      at = i
    }
    expect(confirm).toContain('pending.phone !== kept.phone')
    expect(confirm).toContain("audit(")
  })

  it('محلّياً الكود يتسجّل في sms_log برك (codeFlow «dev»)، ما يتبعث حتّى SMS', () => {
    // devCodeFor (lib/phone-codes.ts) ما يرجّع شيء كان codeFlow() === 'dev': جهاز التطوير، القاعدة المحلّية، localhost
    expect(PAGE).toContain('devCodeFor(pending)')
    expect(PAGE).toContain('id="code-dev"')
  })
})

describe('«الإعدادات»: تسكير الحساب بلا ما يتفسخ حتّى سجلّ', () => {
  const close = bodyOf(ACTIONS, 'closeMyAccountAction')
  const fn = SQL.slice(SQL.indexOf('function close_citizen_account'))

  it('كلمة السرّ و«فهمت» قبل أيّ تبديل، والتسكير في دالّة وحدة في القاعدة', () => {
    expect(close.indexOf('passwordMatches(')).toBeLessThan(close.indexOf("rpc('close_citizen_account'"))
    expect(close.indexOf("'confirm'")).toBeLessThan(close.indexOf("rpc('close_citizen_account'"))
    expect(close).toContain("ban_duration: '876000h'")
    expect(close).toContain('closedLogin(')
    expect(close).toContain('signOut(')
  })

  it('مشروع، مطلب مقبول ولّا عرض مقبول، ولّا حساب مشترك مع الفريق → «كلّمنا» وما يتسكّرش', () => {
    expect(SQL).toMatch(/project_id is not null/)
    expect(SQL).toMatch(/'accepted_conditional', 'in_progress', 'completed'/)
    expect(SQL).toMatch(/client_offers[\s\S]*status = 'accepted'/)
    expect(SQL).toContain("'shared'")
    expect(fn.indexOf('citizen_close_blocker(')).toBeLessThan(fn.indexOf('update citizens'))
    expect(PAGE).toContain('id="delete-blocked"')
  })

  it('ما يتفسخ حتّى مطلب، عرض، ديفي، عقد ولّا خلاص — المطالب تمشي للسلّة برك', () => {
    expect(fn).not.toMatch(/delete from (housing_requests|client_offers|projects|estimates?|client_payments|contracts|payments|invoices|audit_logs|users|citizens)\b/)
    expect(fn).toMatch(/update housing_requests\s+set deleted_at/)
    expect(fn).toContain("full_name = 'حساب محذوف'")
    expect(fn).toContain("status = 'suspended'")
  })

  it('الدالّة ما تتنادى كان من الخادم (service_role)', () => {
    expect(SQL).toContain('revoke execute on all functions in schema public from public, anon, authenticated')
    expect(SQL).not.toMatch(/\bpublic\.\w/)
  })

  it('صفحة «بالسلامة» تبان كان بعد التسكير، لهالمتصفّح', () => {
    expect(BYE).toContain("get(BYE_COOKIE)?.value !== '1'")
    expect(close).toContain('BYE_COOKIE')
    expect(close).toContain('/citoyen/au-revoir')
  })

  it('فلاش «حسابك تسكّر» يمشي للصفحة الأولى، موش للفضاء اللي يرجّع للدخول (manager 08/12)', () => {
    expect(parentOf('/ar/citoyen/au-revoir')).toBe('/ar')
    expect(parentOf('/fr/citoyen/au-revoir')).toBe('/fr')
    expect(backTarget(['/ar', '/ar/citoyen/profil', '/ar/citoyen/au-revoir'], 2, false)).toBeNull()
    expect(backTarget(['/ar', '/ar/citoyen/profil', '/ar/citoyen/au-revoir'], 2, true)).toBeNull()
  })
})
