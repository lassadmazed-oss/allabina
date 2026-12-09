import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { codeDigits, onlyDigits, telDigits, telSpaced } from '@/lib/typing'

/**
 * Owner 08/12/2026: «when filling the key or the number or the code I need to fill number by number; when I type
 * multiple numbers in one field it doesn't work, fix it».
 * - The SMS code (6) and the recovery key (8) are ONE field each (components/ds/auth/CodeField.tsx). Before, they were
 *   one box per digit that moved the focus after each digit.
 * - The phone fields never rewrite their value in the middle of a keyboard composition (Android sends digits that way).
 * - One cleaning rule for all of them: lib/typing.ts.
 * Measured in headless Chrome on :3300: typing at 0 ms, paste, Arabic digits, IME composition (see the commit).
 */

const read = (p: string) => readFileSync(p, 'utf8')

describe('lib/typing: what is typed or pasted becomes digits', () => {
  it('Arabic-Indic and Persian digits become 0–9, the rest goes', () => {
    expect(onlyDigits('٤٨٢٩١٥٧٣')).toBe('48291573')
    expect(onlyDigits('۴۸۲۹۱۵۷۳')).toBe('48291573')
    expect(onlyDigits('48 29-15 73')).toBe('48291573')
    expect(onlyDigits('')).toBe('')
  })

  it('a code keeps its n digits, whatever came with it', () => {
    expect(codeDigits('482915', 6)).toBe('482915')
    expect(codeDigits('482 915', 6)).toBe('482915')
    expect(codeDigits('482-915', 6)).toBe('482915')
    expect(codeDigits('Votre code : 482915', 6)).toBe('482915')
    expect(codeDigits('٤٨٢٩١٥', 6)).toBe('482915')
    expect(codeDigits('48291573', 6)).toBe('482915')
    expect(codeDigits('4829-1573', 8)).toBe('48291573')
  })

  it('a phone number pasted any way ends as its 8 local digits, «98 123 456»', () => {
    for (const pasted of ['+216 98 123 456', '0021698123456', '98-123-456', '٩٨١٢٣٤٥٦', '۹۸۱۲۳۴۵۶', '216 98123456', '98 123 456'])
      expect(telSpaced(telDigits(pasted)), pasted).toBe('98 123 456')
    // a local number that starts with 216 stays as it is (only a longer one carries the country code)
    expect(telDigits('21612345')).toBe('21612345')
    expect(telSpaced('981')).toBe('98 1')
  })
})

describe('the code and the key: one field each', () => {
  const FIELD = read('components/ds/auth/CodeField.tsx')
  const RUNTIME = read('components/ds/auth/AuthRuntime.tsx')

  it('one input named «code», digits keyboard, SMS autofill, no maxLength (a paste is cleaned, not cut)', () => {
    expect(FIELD).toContain('name="code"')
    expect(FIELD).toContain('inputMode="numeric"')
    expect(FIELD).toContain('autoComplete="one-time-code"')
    expect(FIELD).toContain('dir="ltr"')
    expect(FIELD).toContain('data-codebox={n}')
    expect(FIELD).not.toMatch(/maxLength=|pattern=/)
    expect(FIELD).toContain("import '@/styles/v4/auth-code.css'")
    expect(read('styles/v4/auth-code.css')).toContain(':where(.ds-c-auth) .ax-code {')
  })

  it('the SMS code page and the recovery key use it; no box-per-digit row is left', () => {
    const CODE = read('app/[locale]/citoyen/entrer/code/page.tsx')
    const REDEEM = read('components/ds/auth/RedeemFormDs.tsx')
    expect(CODE).toContain('<CodeField id="code-input" n={CODE_DIGITS} describedBy="otp-err" autoFocus />')
    expect(REDEEM).toContain('<CodeField id="rc-code" n={digits} describedBy="rc-otp-hint rc-otp-err" />')
    for (const src of [CODE, REDEEM, RUNTIME]) expect(src).not.toMatch(/data-otp|Array\.from\(\{ length: (CODE_DIGITS|digits) \}/)
    // the server still gathers every «code» value: one field is the same as before
    expect(read('lib/actions/phone-code.ts')).toMatch(/\.getAll\('code'\)/)
    expect(read('lib/actions/citizen-portal.ts')).toMatch(/\.getAll\('code'\)/)
  })

  it('the runtime cleans the field after typing, never mid-composition, and the SMS code sends itself when complete', () => {
    expect(RUNTIME).toContain("import { codeDigits, onlyDigits, paintAfterTyping, telDigits, telSpaced } from '@/lib/typing'")
    expect(RUNTIME).toContain("$$<HTMLInputElement>('[data-codebox]').forEach((box) => {")
    expect(RUNTIME).toContain('paintAfterTyping(box, paint, on)')
    expect(RUNTIME).toContain("if (v.length === N && f && f.dataset.form === 'code')")
    expect(RUNTIME).toContain('code: (form) => need([codeMsg(form)]),')
    // no focus jumping or select() left from the boxes
    expect(RUNTIME).not.toMatch(/b\.select\(\)|boxes\[i \+ 1\]\.focus\(\)/)
  })
})

describe('phone fields: never rewritten during a composition', () => {
  it('lib/typing.paintAfterTyping skips input while composing, then paints on compositionend and blur', () => {
    const T = read('lib/typing.ts')
    expect(T).toContain("input.addEventListener('compositionstart', () => (composing = true), on)")
    expect(T).toContain('if (composing || (e as InputEvent).isComposing) return')
  })

  it('the sign-in, sign-up and settings-style auth phone fields ([data-tel]) go through it', () => {
    const RUNTIME = read('components/ds/auth/AuthRuntime.tsx')
    expect(RUNTIME).toContain('paintAfterTyping(inp, () => paintTel(inp), on)')
    expect(RUNTIME).not.toContain("inp.addEventListener('input', () => paintTel(inp), on)")
  })

  it('the partner and architect pages: a pasted «+216…» or Arabic digits come out right, no rewrite mid-composition', () => {
    for (const f of ['components/ds/partenaire/PartnerAsk.tsx', 'components/ds/architecte/ArchitectAsk.tsx']) {
      const src = read(f)
      expect(src, f).toContain('setTel((e.nativeEvent as InputEvent).isComposing ? e.target.value : telFmt(telDigits(e.target.value)))')
      expect(src, f).toContain('onCompositionEnd={(e) => setTel(telFmt(telDigits(e.currentTarget.value)))}')
      expect(src, f).not.toContain(".replace(/\\D/g, '').slice(0, 8)")
    }
  })
})

describe('«الإعدادات»: the code that confirms a new phone number', () => {
  it('Arabic digits count, any speed, no rewrite mid-composition, and a full code is sent once', () => {
    const RUNTIME = read('components/espaces/client/SettingsRuntime.tsx')
    expect(RUNTIME).toContain("import { codeDigits, paintAfterTyping } from '@/lib/typing'")
    expect(RUNTIME).toContain('const digits = codeDigits(inp.value, n)')
    expect(RUNTIME).toMatch(/paintAfterTyping\(\s*inp,/)
    expect(RUNTIME).toContain('if (digits.length === n && digits !== sent) {')
    // the old cleaning dropped «٤٨٢٩١٥» entirely
    expect(RUNTIME).not.toContain(".replace(/\D/g, '').slice(0, inp.maxLength")
    expect(codeDigits('٤٨٢٩١٥', 6)).toBe('482915')
  })

  it('no maxLength or pattern on the field: a pasted «482 915» or Arabic digits reach the runtime whole', () => {
    const PAGE = read('app/[locale]/citoyen/(espace)/profil/page.tsx')
    const RUNTIME = read('components/espaces/client/SettingsRuntime.tsx')
    const field = PAGE.slice(PAGE.indexOf('id="st-code"'), PAGE.indexOf('/>', PAGE.indexOf('id="st-code"')))
    expect(field).toContain('data-code={CODE_DIGITS}')
    expect(field).not.toContain('maxLength')
    expect(field).not.toContain('pattern=')
    expect(RUNTIME).toContain('const n = Number(inp.dataset.code) || 6')
    expect(codeDigits('482 915', 6)).toBe('482915')
  })
})
