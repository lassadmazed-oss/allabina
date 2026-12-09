import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { isEmail } from '@/lib/email-core'
import { cleanRoleEmail } from '@/lib/email-senders'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { EMAIL_RULE } from '@/lib/input-rules'
import { fill } from '@/lib/lbina-text'

/**
 * Settings sweep C (manager 09/12): the SMS settings and the roles' e-mail addresses say what is wrong under the box, in
 * our words; a wrong address names its role, on the page and in the server's refusal.
 */
const read = (path: string) => readFileSync(path, 'utf8')

describe('the e-mail roles', () => {
  // the browser anchors a pattern and compiles it with the `v` flag
  const browser = new RegExp(`^(?:${EMAIL_RULE})$`, 'v')

  it('the page keeps exactly the addresses the server keeps', () => {
    for (const s of [
      'achats@allabina.site',
      'a.b-c@x.tn',
      'nom@allabina',
      'nom@@x.tn',
      '@x.tn',
      'nom@.tn',
      'nom@x.',
      'n m@x.tn',
      'a<b@x.tn',
      'nom@x.y.z',
      'x@y.z',
    ])
      expect(browser.test(s), s).toBe(cleanRoleEmail(s).ok)
    // the test send («ابعث تجربة») keeps the same addresses (isEmail, lib/email-core.ts)
    for (const s of ['achats@allabina.site', 'nom@allabina', 'a<b@x.tn', 'x@y.z']) expect(browser.test(s), s).toBe(isEmail(s))
    expect(browser.test('nom@allabina')).toBe(false)
  })

  it('the refusal names the role: the server sends ?role=, the page says it', () => {
    const action = read('lib/actions/emails.ts')
    expect(action).toContain("redirect(`${withFlash(`${page}?role=${encodeURIComponent(r.code)}`, 'err', 'role_email_invalid')}#roles`)")
    const page = read('app/[locale]/admin/emails/page.tsx')
    expect(page).toContain("const refused = sp.err === 'role_email_invalid' ? roles.find((r) => r.code === sp.role) : undefined")
    expect(page).toMatch(/\{refused \? \(\s*<p className="ak-notice ak-notice--bad" role="alert">\s*\{badAddress\(refused\)\}/)
  })

  it('every role box: the server rule, our words naming the role under it', () => {
    const page = read('app/[locale]/admin/emails/page.tsx')
    expect(page).toMatch(/name=\{`role_\$\{r\.code\}`\}\s*type="email"\s*dir="ltr"\s*maxLength=\{254\}\s*pattern=\{EMAIL_RULE\}/)
    expect(page).toContain(
      '<FieldMessages messages={Object.fromEntries(roles.map((r) => [`role_${r.code}`, badAddress(r)]))} fallback={t.err.generic} />',
    )
    expect(fill(ar.err.role_email_named, { role: 'مسؤول مشتريات' })).toBe(
      'عنوان «مسؤول مشتريات» غير صالح. اكتبه كاملاً (مثلاً achats@allabina.site)، أو اتركه فارغاً.',
    )
    expect(fill(fr.err.role_email_named, { role: 'Responsable achats' })).toBe(
      'Adresse de « Responsable achats » invalide. Écrivez-la en entier (par ex. achats@allabina.site), ou laissez la case vide.',
    )
  })

  it('FieldMessages hears the boxes that join the form from outside it (form="roles-form")', () => {
    const src = read('components/admin/kit/FieldMessages.tsx')
    expect(src).toContain('const outside = [...form.elements].filter((el) => !form.contains(el))')
    expect(src).toContain("el.addEventListener('invalid', onInvalid)")
    expect(src).toContain("el.removeEventListener('invalid', onInvalid)")
  })
})

describe('the test send («ابعث تجربة»)', () => {
  it('its address box: the server rule, our words under it (manager 09/12)', () => {
    const page = read('app/[locale]/admin/emails/page.tsx')
    expect(page).toMatch(/<form\s*id="test-form"\s*action=\{sendTestToAction\}/)
    expect(page).toContain('<FieldMessages messages={{ to: t.err.email_to_invalid }} fallback={t.err.generic} />')
    expect(page).toMatch(/id="test-to"\s*name="to"\s*type="email"\s*dir="ltr"\s*required\s*maxLength=\{254\}\s*pattern=\{EMAIL_RULE\}/)
  })
})

describe('the SMS settings', () => {
  const page = read('app/[locale]/admin/sms/page.tsx')

  it('each number box says its own range, the same as the server', () => {
    const server = [...read('lib/actions/phone-code.ts').matchAll(/int\('(\w+)', (\d+), (\d+)\)/g)].map((m) => m.slice(1).join(' '))
    const shown = [...page.matchAll(/\['(\w+)', s\.\w+, s\.\w+, (\d+), (\d+)\]/g)].map((m) => m.slice(1).join(' '))
    expect(server).toHaveLength(5)
    expect(shown).toEqual(server)
    expect(page).toContain('fill(t.err.whole_number_between, { min: formatNumber(min), max: formatNumber(max) })')
    expect(ar.err.whole_number_between).toBe('عدد صحيح من {min} إلى {max}.')
    expect(fr.err.whole_number_between).toBe('Un nombre entier de {min} à {max}.')
  })

  it('the sender in our words, everything under its box', () => {
    expect(page).toContain('<form id="sms-settings-form" action={saveSmsSettingsAction}')
    expect(page).toMatch(/<FieldMessages\s*messages=\{\{\s*sender: t\.err\.sms_sender,/)
  })
})
