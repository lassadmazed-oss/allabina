import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cleanEmail, emailProblem, emailSuggestion } from '@/lib/email-check'
import { emailRequiredText } from '@/lib/i18n/v4/email-required'

/**
 * Owner 10/12/2026: «for any user who did not enter his email, make it NECESSARY, even at the account creation phase;
 * for the ones that don't have it, a FORCED popup to fill the email, cannot get past it; once filled, never show it
 * again». One person = one e-mail for all his spaces; no «already used» check.
 */
const read = (file: string) => readFileSync(file, 'utf8')

describe('the shared e-mail rules', () => {
  it('trimmed and lowercase; empty, malformed or a known slip in the domain is refused', () => {
    expect(cleanEmail('  Ali.Ben@GMAIL.com ')).toBe('ali.ben@gmail.com')
    expect(cleanEmail(null)).toBe('')
    expect(emailProblem('')).toBe('email_required')
    expect(emailProblem('ali@')).toBe('email_invalid')
    expect(emailProblem('ali gmail.com')).toBe('email_invalid')
    expect(emailProblem('ali@gmial.com')).toBe('email_typo')
    expect(emailProblem('ali@gmail.com')).toBeNull()
    expect(emailProblem('contact@societe.tn')).toBeNull()
  })
  it('suggests the address meant', () => {
    expect(emailSuggestion('ali@gmial.com')).toBe('ali@gmail.com')
    expect(emailSuggestion('ali@GMAIL.CON')).toBe('ali@gmail.com')
    expect(emailSuggestion('ali@hotmial.com')).toBe('ali@hotmail.com')
    expect(emailSuggestion('ali@topnet.tm')).toBe('ali@topnet.tn')
    expect(emailSuggestion('ali@gmail.com')).toBeNull()
    expect(emailSuggestion('gmial.com')).toBeNull()
  })
  it('the sheet speaks both languages', () => {
    expect(emailRequiredText('ar').title).toBe('أكمل إيميلك')
    expect(emailRequiredText('fr').title).toBe('Complétez votre e-mail')
    expect(emailRequiredText('fr').typo('ali@gmail.com')).toBe('Vouliez-vous dire ali@gmail.com ?')
    expect(emailRequiredText('ar').typo('ali@gmail.com')).toBe('تقصد ali@gmail.com؟')
  })
})

describe('the forced sheet', () => {
  it('reads one e-mail across the client file and the company, and fills every empty one', () => {
    const lib = read('lib/person-email.ts')
    expect(lib).toContain("sb().from('citizens').select('email').eq('user_id', userId).is('deleted_at', null)")
    expect(lib).toContain("sb().from('suppliers').select('email').eq('user_id', userId)")
    expect(lib).toContain("sb().from('citizens').update({ email }).eq('user_id', userId).is('deleted_at', null).or(empty)")
    expect(lib).toContain("sb().from('suppliers').update({ email }).eq('user_id', userId).or(empty)")
    const action = read('lib/actions/person-email.ts')
    expect(action).toContain("if (!session || session.kind === 'staff') return { error: 'generic' }")
    expect(action).toContain('const problem = emailProblem(email)')
    expect(action).not.toMatch(/taken|already/i)
  })
  it('cannot be closed: a modal, Esc does nothing, closed anyway it opens again; saved, the page reloads', () => {
    const sheet = read('components/EmailRequiredSheet.tsx')
    expect(sheet).toContain('d.showModal()')
    expect(sheet).toContain('onCancel={(e) => e.preventDefault()}')
    expect(sheet).toContain('if (!done.current) ref.current?.showModal()')
    expect(sheet).toContain('router.refresh()')
    expect(sheet).not.toMatch(/closeLabel|aria-label="close"|>×</)
  })
  it('the client space and the partner space (suppliers, architects, banks) mount it when the person has none; never the team', () => {
    for (const file of ['app/[locale]/citoyen/(espace)/layout.tsx', 'app/[locale]/fournisseur/(portal)/layout.tsx']) {
      const src = read(file)
      expect(src, file).toContain("session.kind === 'staff' ? Promise.resolve('staff') : personEmail(session.userId),")
      expect(src, file).toContain('{!email && <EmailRequiredSheet locale={locale} />}')
    }
  })
})
