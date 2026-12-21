import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { fillText } from '@/lib/format'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { HIDDEN_PHONE_CODE, canMailCode, isCodeChannel, spacedPhoneCode } from '@/lib/sms'

/**
 * «ابعثلي الكود بالإيميل» (Saif 14/12/2026: «الميساج راهو ما يوصلش»). Live: WinSMS says «sent» and some codes never
 * reach the phone (today a supplier sign-up on Orange and a 130 m² house request on Télécom). A NEW number can get the
 * code on the e-mail typed with it. A known number never: anyone could type it with their own e-mail and enter
 * someone else's account. The e-mailed code proves only the mailbox, so the new file's phone stays unproven.
 */
const read = (p: string) => readFileSync(p, 'utf8')
const CODES = read('lib/phone-codes.ts')
const LOGIN = read('lib/phone-login.ts')
const ACTIONS = read('lib/actions/phone-code.ts')
const PAGE = read('app/[locale]/client/entrer/code/page.tsx')
const HELP = read('components/ds/auth/CodeHelp.tsx')
const CSS = read('styles/v4/auth-code-help.css')
const MIGRATION = read('supabase/migrations/20270503090000_code_par_email.sql')

const between = (src: string, from: string, to: string) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)))

describe('who may get the code by e-mail', () => {
  it('a new number with a real e-mail only', () => {
    expect(canMailCode({ email: 'someone@gmail.com', phoneKnown: false })).toBe(true)
    expect(canMailCode({ email: 'someone@gmail.com', phoneKnown: true })).toBe(false)
    expect(canMailCode({ email: null, phoneKnown: false })).toBe(false)
    expect(canMailCode({ email: '', phoneKnown: false })).toBe(false)
    expect(canMailCode({ email: 'not-an-email', phoneKnown: false })).toBe(false)
  })

  it('a known number = a client file (with or without an account) or an account on it, checked on the server only', () => {
    const known = between(LOGIN, 'export async function phoneKnown', '\n}\n')
    expect(known).toContain("sb().from('citizens').select('id').eq('phone', phone)")
    expect(known).toContain("sb().from('users').select('id').eq('phone', phone)")
    // never a server action: it would tell anyone which numbers have an account
    expect(LOGIN.startsWith("import 'server-only'")).toBe(true)
    expect(ACTIONS).not.toContain('export async function phoneKnown')
  })
})

describe('the e-mailed code', () => {
  it('is marked `email`, leaves by sendSecretEmail with the outbox copy hidden, and dies when not sent', () => {
    expect(CODES).toContain("export async function requestCode(input: CodeRequest, channel: CodeChannel = 'sms')")
    expect(CODES).toContain("if (channel === 'email') return mailCode(id, code, input, settings.code_ttl_minutes, flow)")
    const mail = between(CODES, 'async function mailCode(', '\n}\n')
    expect(mail).toContain("update({ channel: 'email' }).eq('id', id)")
    expect(mail).toContain('data: { company: input.fullName ?? \'\', notice: notice(HIDDEN_PHONE_CODE) }')
    expect(mail).toContain('secretData: { company: input.fullName ?? \'\', notice: notice(spacedPhoneCode(code)) }')
    expect(mail).toContain("if (outcome !== 'sent') {\n    await kill()")
    // on the dev machine nothing leaves: the code is shown on the screen, as for an SMS
    expect(mail.indexOf("if (flow === 'dev') {")).toBeLessThan(mail.indexOf('sendSecretEmail('))
    expect(between(mail, "if (flow === 'dev') {", 'return { ok: true, id }')).not.toContain('sendSecretEmail')
  })

  it('reads «123 456», and the outbox copy has no digit', () => {
    expect(spacedPhoneCode('123456')).toBe('123 456')
    expect(HIDDEN_PHONE_CODE).not.toMatch(/\d/)
    expect(isCodeChannel('email')).toBe(true)
    expect(isCodeChannel('whatsapp')).toBe(false)
  })

  it('the matched code says what it proved', () => {
    expect(CODES).toContain("select('id, channel')")
    expect(CODES).toContain("return { ...asked, used_at: at, channel: isCodeChannel(hitChannel) ? hitChannel : 'sms' }")
    expect(MIGRATION).toContain("alter table phone_codes add column if not exists channel text not null default 'sms';")
    expect(MIGRATION).toContain("check (channel in ('sms', 'email'))")
  })
})

describe('signing in with it', () => {
  it('the action checks the number again, then asks for an e-mailed code of the same request', () => {
    const act = between(ACTIONS, 'export async function emailPhoneCodeAction', '\n}\n')
    expect(act).toContain('if (!(await humanCheck(form)))')
    expect(act).toContain("if (!canMailCode({ email: pending.email, phoneKnown: await phoneKnown(pending.phone) })) redirect(withFlash(page, 'err', 'code_mail_unavailable'))")
    expect(act).toContain("email: pending.email, next: pending.next, locale }, 'email')")
    expect(act).toContain("'ok', 'code_mailed'")
    expect(act).not.toMatch(/[?&](phone|email|name)=/)
  })

  it('a known number is refused at the code, and again inside the sign-in', () => {
    expect(ACTIONS).toContain("if (byMail && (await phoneKnown(pending.phone))) redirect(withFlash(clientDoor(locale, '', true), 'err', 'code_mail_unavailable'))")
    expect(ACTIONS).toContain("proof: byMail ? 'email' : 'sms' })")
    expect(LOGIN).toContain("if (proof === 'email' && (await phoneKnown(input.phone))) return { ok: false, error: 'generic' }")
    // the new file keeps its phone unproven: the owner of the number gets the account back with an SMS code (takeBack)
    expect(LOGIN).toContain("phone_verified_at: proof === 'sms' ? new Date().toISOString() : null")
    expect(LOGIN).toContain("by: proof } })")
  })
})

describe('the code screen', () => {
  it('offers the button in «ما وصلكش الكود؟» with the masked e-mail, through the resend form', () => {
    // السرعة 18 (21/12/2026): «الرقم معروف؟» يتقرا مع «الكود على الشاشة؟»، وكي فمّا إيميل برك
    expect(PAGE).toContain('pending.email ? phoneKnown(pending.phone) : Promise.resolve(false)')
    expect(PAGE).toContain('const mail = pending.email && canMailCode({ email: pending.email, phoneKnown: known }) ? maskEmail(pending.email) : null')
    expect(HELP).toContain('<button id="code-help-mail" type="submit" form="code-resend-form" formAction={emailPhoneCodeAction}>')
    expect(HELP).toContain("{L('ابعثلي الكود بالإيميل', 'Recevoir le code par e-mail')}")
    expect(HELP).toContain('<bdi className="ax-nocode-to" dir="ltr">')
    expect(HELP.indexOf('code-help-mail')).toBeLessThan(HELP.indexOf('code-help-whatsapp'))
    expect(CSS).toContain(':where(.ds-c-auth) .ax-nocode-more button { background: none; border: 0;')
  })

  it('after the e-mail, it says where the code went and where to look', () => {
    expect(PAGE).toContain("const byMail = pending.channel === 'email' && pending.email ? maskEmail(pending.email) : null")
    expect(PAGE).toContain("{L('بعثنا 6 أرقام للإيميل', 'Nous avons envoyé 6 chiffres à')} <b dir=\"ltr\">{byMail}</b>")
    expect(PAGE).toContain('Spam')
  })
})

describe('texts', () => {
  it('the e-mail in both languages, with the minutes counted', () => {
    for (const d of [ar, fr]) {
      for (const k of ['mailSubject', 'mailIntro', 'mailCode', 'mailValid', 'mailValidFor', 'mailNext', 'mailNotYou'] as const) expect(d.sms[k].length).toBeGreaterThan(2)
      expect((d.msg as Record<string, string>).code_mailed.length).toBeGreaterThan(5)
      expect((d.err as Record<string, string>).code_mail_unavailable.length).toBeGreaterThan(5)
    }
    expect(fillText(ar.sms.mailValidFor, { n: 10 })).toBe('10 دقايق، ويُستعمل مرّة واحدة')
    expect(fillText(fr.sms.mailValidFor, { n: 10 })).toBe('10 minutes, une seule fois')
    expect(ar.err.code_mail_unavailable).toContain('كلمة السرّ')
  })
})
