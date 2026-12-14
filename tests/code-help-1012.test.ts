import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * «ما وصلكش الكود؟» (manager 10/12/2026, live: WinSMS slow): under «تأكيد», the resend line with its countdown; 30 s
 * later (at once when the code is past its time) a calm box: a late SMS still works, WhatsApp to the team, and the
 * password door unless a new account waits for this code. One screen at 375 (measured: the card ends at 561 px).
 */
const read = (p: string) => readFileSync(p, 'utf8')
const PAGE = read('app/[locale]/citoyen/entrer/code/page.tsx')
const HELP = read('components/ds/auth/CodeHelp.tsx')
const CSS = read('styles/v4/auth-code-help.css')

describe('the code screen · «ما وصلكش الكود؟»', () => {
  it('sits under «تأكيد», keeps the one resend button and its countdown', () => {
    expect(PAGE.indexOf('<CodeHelp locale={locale} wait={expired ? 0 : 45} now={expired} password={password} mail={mail} />')).toBeGreaterThan(PAGE.indexOf('<AxSubmit id="code-submit"'))
    expect(PAGE).not.toContain('data-resend')
    expect(HELP.match(/ data-resend /g)).toHaveLength(1)
    expect(HELP).toContain('form="code-resend-form" data-resend data-wait={wait}')
  })

  it('says a late SMS still works, offers WhatsApp to the company, and the password door when it applies', () => {
    expect(HELP).toContain('حتّى كان طلبت واحد جديد')
    expect(HELP).toContain("href={companyWhatsappHref(L('سلام، كود الـSMS ما وصلنيش.'")
    expect(HELP).toContain('{password && (')
    // a NEW account waits for this code: its password is only set after it, so no password door
    expect(PAGE).toContain('const signup = await readDoorSignup(pending.id)')
    expect(PAGE).toContain('const password = signup ? null : `/${locale}/connexion')
  })

  it('opens by itself after 30 s (at once when expired), and nothing in it is reachable before', () => {
    expect(CSS).toContain('animation: ax-nocode-box .3s ease 30s both;')
    expect(CSS).toContain('animation: ax-nocode-late .35s ease 30s both;')
    expect(CSS).toContain('from { max-height: 0; opacity: 0; visibility: hidden; }')
    expect(CSS).toContain(':where(.ds-c-auth) .ax-nocode[data-now] :is(.ax-nocode-box, .ax-nocode-late) { animation-delay: 0s; }')
    // its own class: .ax-help is the «تحتاج معاونة؟» line of the auth shell (styles/ds/auth.css)
    expect(CSS).not.toMatch(/\.ax-help\b/)
  })
})
