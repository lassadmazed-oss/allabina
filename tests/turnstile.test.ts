import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { TURNSTILE_FIELD, tokenOf, turnstileOn, turnstilePassed } from '@/lib/turnstile-core'

/**
 * Cloudflare Turnstile (24/11/2026، «إيه، ابدا بـ Turnstile»): تثبّت خفيّ في كلّ فورم عمومي، فوق الخانة
 * المخبّية والحدود. مسكّر حتّى يتحطّو مفتاحين حساب Cloudflare.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const SERVER = read('lib/turnstile.ts')
const WIDGET = read('components/Turnstile.tsx')
const bodyOf = (file: string, name: string) => {
  const src = read(file)
  const start = src.indexOf(`export async function ${name}(`)
  const next = src.indexOf('\nexport async function', start + 10)
  return src.slice(start, next < 0 ? undefined : next)
}

/** كلّ فعل عمومي يبعث شيء (حساب، إيميل، رسالة SMS، تنبيه للفريق ولّا للشريك) — والسطر اللي قبلو يتثبّت */
const ACTIONS: [file: string, name: string, before: string][] = [
  ['lib/actions/phone-code.ts', 'requestPhoneCodeAction', 'await requestCode('],
  ['lib/actions/phone-code.ts', 'resendPhoneCodeAction', 'await requestCode('],
  ['lib/actions/phone-code.ts', 'emailPhoneCodeAction', 'await requestCode('],
  ['lib/actions/auth.ts', 'supplierSignupAction', "await takeFormSlot('partner_signup')"],
  ['lib/actions/citizen-portal.ts', 'citizenSignupAction', "await takeFormSlot('citizen_signup')"],
  // «ابعثلنا» من التقدير بلا كلمة سرّ (V4، 07/12/2026)
  ['lib/actions/send-estimate.ts', 'sendEstimateAction', "await takeFormSlot('citizen_signup')"],
  ['lib/actions/send-estimate.ts', 'resendEstimateCodeAction', 'await requestCode('],
  ['lib/actions/citizen-portal.ts', 'requestPasswordResetAction', "await takeFormSlot('password_reset')"],
  ['lib/actions/citizen-portal.ts', 'resetByEmailAction', "await takeFormSlot('password_reset')"],
  ['lib/actions/citizen-portal.ts', 'resetByAgentAction', 'after(async'],
  ['lib/actions/citizen-portal.ts', 'resetBySmsAction', "await takeFormSlot('password_reset')"],
  ['lib/actions/partners.ts', 'sendPartnerLeadAction', "await takeFormSlot('partner_lead')"],
  ['lib/actions/quotes.ts', 'requestQuoteAction', "await takeFormSlot('quote_request')"],
  ['lib/actions/pros.ts', 'submitProApplicationAction', "await takeFormSlot('pro_application')"],
  ['lib/actions/ads.ts', 'submitAdRequestAction', "await takeFormSlot('ad_request')"],
  ['lib/actions/partner-confirm.ts', 'resendPartnerConfirmAction', "await takeFormSlot('partner_confirm')"],
]

/** والفورمات اللي تبعثلهم: الويدجت فيهم (الملفّ، كم مرّة) */
const FORMS: [string, number][] = [
  ['components/PhoneDoor.tsx', 1],
  // «ابعثلنا» من التقدير (أمر F): الورقة والـ«عاود ابعث الكود»
  ['components/ds/calc/EstimateSendSheet.tsx', 2],
  ['app/[locale]/citoyen/entrer/code/page.tsx', 1],
  // التصميم (07/12/2026): «أنشئ حسابك» (inscription.html)، و«نسيت كلمة السرّ؟» (الرقم ولّا الإيميل) في شاشة الدخول
  // (connexion.html) وفي أوّل /citoyen/mot-de-passe — نفس الفورمولار ResetRequestFormDs
  ['components/ds/auth/SignupFormDs.tsx', 1],
  ['components/ds/auth/ResetRequestFormDs.tsx', 1],
  ['components/SignupForm.tsx', 1],
  ['components/ds/auth/SignupPassFormDs.tsx', 1],
  // الاختيار (كود SMS + عون يكلّمني)، الإيميل، و«عون يكلّمني» تحت الرمز
  ['app/[locale]/citoyen/mot-de-passe/page.tsx', 4],
  // صفحة الشريك والمعماري (07/12/2026، partenaire.html وarchitecte.html): الفورم في ملفّو
  ['components/ds/partenaire/PartnerAsk.tsx', 1],
  ['components/ds/architecte/ArchitectAsk.tsx', 1],
  ['app/[locale]/choix/[ref]/devis/quote-view.tsx', 1],
  ['app/[locale]/professionnels/page.tsx', 1],
  ['app/[locale]/publicite/page.tsx', 1],
  ['app/[locale]/fournisseur/inscription/verifier/page.tsx', 1],
]

describe('المفتاح', () => {
  it('محلول كان المفتاحين موجودين وبركة', () => {
    expect(turnstileOn({})).toBe(false)
    expect(turnstileOn({ NEXT_PUBLIC_TURNSTILE_SITE_KEY: 'site' })).toBe(false)
    expect(turnstileOn({ TURNSTILE_SECRET_KEY: 'secret' })).toBe(false)
    expect(turnstileOn({ NEXT_PUBLIC_TURNSTILE_SITE_KEY: ' ', TURNSTILE_SECRET_KEY: 'secret' })).toBe(false)
    expect(turnstileOn({ NEXT_PUBLIC_TURNSTILE_SITE_KEY: 'site', TURNSTILE_SECRET_KEY: 'secret' })).toBe(true)
  })

  it('ردّ Cloudflare: success صريح وحدو', () => {
    expect(turnstilePassed({ success: true })).toBe(true)
    for (const bad of [{ success: false }, { success: 'true' }, {}, null, 'ok', undefined]) expect(turnstilePassed(bad)).toBe(false)
  })

  it('الرمز: نصّ موش فارغ، 2048 حرف على الأكثر', () => {
    const f = (v?: string) => {
      const d = new FormData()
      if (v !== undefined) d.set(TURNSTILE_FIELD, v)
      return d
    }
    expect(tokenOf(f('abc'))).toBe('abc')
    expect(tokenOf(f(''))).toBeNull()
    expect(tokenOf(f())).toBeNull()
    expect(tokenOf(f('x'.repeat(2049)))).toBeNull()
  })
})

describe('الخادم', () => {
  it('مسكّر يتقبل، بلا رمز يترفض، وCloudflare ما جاوبش يتقبل (الحدود باقيين)', () => {
    expect(SERVER).toContain('if (!turnstileOn(process.env)) return true')
    expect(SERVER).toContain('if (!token) return false')
    expect(SERVER).toContain('if (!res.ok) return true')
    expect(SERVER).toContain('signal: AbortSignal.timeout(5000)')
    expect(SERVER).toContain('return turnstilePassed(await res.json())')
    // السرّ ما يتطبعش
    expect(SERVER).not.toMatch(/console\./)
    expect(SERVER).toContain("import 'server-only'")
  })

  it.each(ACTIONS)('%s · %s يتثبّت قبل ما يبعث', (file, name, before) => {
    const body = bodyOf(file, name)
    const check = body.indexOf('await humanCheck(form)')
    expect(check, name).toBeGreaterThan(-1)
    expect(check, name).toBeLessThan(body.indexOf(before))
  })

  it('السرّ للخادم وحدو، ومفتاح الموقع عمومي', () => {
    expect(read('.env.example')).toContain('NEXT_PUBLIC_TURNSTILE_SITE_KEY=\nTURNSTILE_SECRET_KEY=\n')
    expect(WIDGET).not.toContain('TURNSTILE_SECRET_KEY')
    expect(WIDGET).toContain('process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY')
  })
})

describe('الفورمات', () => {
  it.each(FORMS)('%s فيه الويدجت', (file, times) => {
    const src = read(file)
    expect(src.match(/<Turnstile \/>/g)?.length ?? 0, file).toBe(times)
    expect(src).toContain("import Turnstile from '@/components/Turnstile'")
  })

  it('خفيّ، مرسوم بيدنا (التنقّل في الموقع ما يحلّش الصفحة من جديد)، ويتجدّد بعد كلّ إرسال', () => {
    expect(WIDGET).toContain('/turnstile/v0/api.js?render=explicit')
    expect(WIDGET).toContain("appearance: 'interaction-only'")
    expect(WIDGET).toContain("form?.addEventListener('submit', renew)")
    expect(WIDGET).toContain('if (id) window.turnstile?.remove(id)')
    expect(WIDGET).toContain('if (!siteKey) return null')
  })

  it('CSP: Cloudflare وحدو (والموقع نفسو للإطارات)، وكان المفتاح موجود', () => {
    const config = read('next.config.mjs')
    expect(config).toContain('`script-src \'self\' \'unsafe-inline\'${dev ? " \'unsafe-eval\'" : \'\'}${turnstile}`')
    // «وثائقي» (11/12/2026): ملفّ الحريف (PDF) يتحلّ في إطار من الموقع نفسو، حتّى كي يتشعل Turnstile
    expect(config).toContain("...(turnstile ? [`frame-src 'self'${turnstile}`] : []),")
  })

  it('الكلمة بالعربي والفرنسي', () => {
    for (const dict of [ar, fr]) {
      const err = dict.err as Record<string, string>
      expect(err.human_check).toBeTruthy()
      expect(err.human_check).toContain(dict.legal.contactTitle)
    }
  })
})
