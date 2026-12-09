import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * «حساب موظّف جديد» (manager 09/12, settings sweep B). A refusal closed the fold, emptied the form, put the message 4400 px
 * above it, and spoke of two name boxes for one. Now the server's rules are checked on the page in our words (at least
 * one role included), a refusal from the server opens the fold again with the message at its top, and what was typed
 * comes back (never the password).
 */
const page = readFileSync('app/[locale]/admin/utilisateurs/page.tsx', 'utf8')
const actions = readFileSync('lib/actions/users.ts', 'utf8')
const create = actions.slice(
  actions.indexOf('export async function createStaffAction'),
  actions.indexOf('export async function setUserRolesAction'),
)

describe('the server sends every refusal back to the fold', () => {
  it('?open=staff#new-staff, with the one-name wording', () => {
    expect(create).toContain("const again = withOpen(`${page}#new-staff`, 'staff')")
    expect(create).not.toMatch(/withFlash\(page, 'err'/)
    expect(create.match(/withFlash\(again, 'err'/g)).toHaveLength(6)
    expect(create).toContain("redirect(withFlash(again, 'err', 'full_name_required'))")
    expect(create).not.toContain("'name_required'")
  })

  it('one name box, one name in the words', () => {
    expect(ar.err.full_name_required).toBe('الاسم الكامل: حرفان على الأقلّ.')
    expect(fr.err.full_name_required).toBe('Le nom complet : 2 caractères au minimum.')
    expect(ar.err.full_name_required).not.toMatch(/بالعربية|بالفرنسية/)
  })
})

describe('the page', () => {
  it('a save opens again the fold it came from (KeepFold, under the Notice; it never scrolls, BringIntoView does)', () => {
    expect(page).toMatch(/<Notice ok=\{sp\.ok\} err=\{staffRefused \? undefined : sp\.err\} t=\{t\} \/>\s*<KeepFold \/>/)
    expect(page).toContain("import KeepFold from '@/components/admin/kit/KeepFold'")
  })

  it('opens the fold on a refusal, the message at its top and not at the page top', () => {
    expect(page).toContain("const staffRefused = sp.open === 'staff' && !!sp.err")
    expect(page).toContain('<Notice ok={sp.ok} err={staffRefused ? undefined : sp.err} t={t} />')
    expect(page).toMatch(
      /<details id="new-staff" className="ak-fold mb-0" open=\{staffRefused\}>\s*<summary>\{t\.users\.newTitle\}<\/summary>\s*<div>\s*\{staffRefused && <Notice err=\{sp\.err\} t=\{t\} \/>\}\s*\{staffRefused && <BringIntoView id="new-staff" \/>\}\s*<form id="new-staff-form"/,
    )
    // a redirect loses its #anchor: the fold 4400 px down is brought into view (1366 and 375 checked)
    expect(readFileSync('components/admin/kit/BringIntoView.tsx', 'utf8')).toContain("scrollIntoView({ block: 'start' })")
  })

  it('checks on the page: two letters, the e-mail, the password, at least one role; our words', () => {
    expect(page).toMatch(/id="u-name" name="full_name" required minLength=\{2\}/)
    expect(page).toContain('<OneChecked name="roles" message={t.err.role_required} />')
    for (const pair of [
      'full_name: t.err.full_name_required',
      'email: t.err.email_invalid',
      'password: t.err.password_short_staff',
      'roles: t.err.role_required',
    ])
      expect(page, pair).toContain(pair)
  })

  it('what was typed comes back after a refusal, under a key the ?open= does not change', () => {
    expect(page).toContain('<KeepAnswers formId="new-staff-form" screen={`/${locale}/admin/utilisateurs#new-staff`} />')
    const keep = readFileSync('components/KeepAnswers.tsx', 'utf8')
    expect(keep).toContain('keepKey(formId, screen ?? screenOf(window.location.pathname + window.location.search))')
    // never a password (lib/keep-answers.ts)
    expect(readFileSync('lib/keep-answers.ts', 'utf8')).toMatch(/SKIPPED_TYPES = \['password'/)
  })
})

describe('the kit', () => {
  it('OneChecked marks the first box while none is ticked, and checks again right before a send', () => {
    const src = readFileSync('components/admin/kit/OneChecked.tsx', 'utf8')
    expect(src).toContain("first.setCustomValidity(wrong ? message : '')")
    expect(src).toContain("form.addEventListener('change', onChange, true)")
    expect(src).toContain("form.addEventListener('click', onClick, true)")
  })

  it('FieldMessages writes a group note under the group', () => {
    const src = readFileSync('components/admin/kit/FieldMessages.tsx', 'utf8')
    expect(src).toContain("field.type === 'checkbox' || field.type === 'radio' ? field.closest('fieldset') : null")
  })
})
