import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { v4espacesAr, v4espacesFr } from '@/lib/i18n/v4/espaces'

/**
 * V4 agent 2, door «My page», tab «Company file»: the people and the papers only. Name, phone, address and about are
 * «My page»'s, so this form must never write them (the older company form rewrote all nine fields at once).
 */
const read = (file: string) => readFileSync(file, 'utf8')
const PAGE = read('app/[locale]/fournisseur/(portal)/entreprise/page.tsx')
const ACTIONS = read('app/[locale]/fournisseur/_lib/actions.ts')
const body = (() => {
  const start = ACTIONS.indexOf('export async function saveBusinessAction(')
  expect(start).toBeGreaterThan(-1)
  const next = ACTIONS.indexOf('\nexport async function', start + 10)
  return ACTIONS.slice(start, next < 0 ? undefined : next)
})()

describe('Company file', () => {
  it('the page posts its own action, with the five fields and nothing of «My page»', () => {
    expect(PAGE).toContain('<form action={saveBusinessAction}')
    expect(PAGE).not.toContain('saveCompanyAction')
    for (const name of ['contact_name', 'whatsapp', 'email', 'tax_id', 'payment_terms']) expect(PAGE, name).toContain(`name="${name}"`)
    for (const name of ['company_name', 'phone', 'address', 'presentation', 'governorate_code']) expect(PAGE, name).not.toContain(`name="${name}"`)
  })

  it('the action: session first, its five columns only, the company from the session', () => {
    expect(body.indexOf('await requireSupplier(locale)')).toBeGreaterThan(-1)
    expect(body.indexOf('await requireSupplier(locale)')).toBeLessThan(body.indexOf("from('suppliers')"))
    const payload = body.slice(body.indexOf('const payload'), body.indexOf('}', body.indexOf('const payload')))
    // `key: value` or the shorthand `key,`
    expect([...payload.matchAll(/^\s+(\w+)(?::|,$)/gm)].map((m) => m[1])).toEqual(['contact_name', 'email', 'whatsapp', 'tax_id', 'payment_terms'])
    expect(body).toContain(".eq('id', session.supplierId)")
    expect(body).not.toMatch(/form\.get\('supplier_id'\)|str\(form, 'supplier_id'\)/)
  })

  it('a new tax id or e-mail: the team checks again', () => {
    expect(body).toContain("(['tax_id', 'email'] as const).some(")
    expect(body).toContain('payload.coordinates_verified_at = null')
    expect(body).toContain("if (email && !isEmailAddress(email)) redirect(withFlash(page, 'err', 'email_invalid'))")
    expect(body).toContain("if (rawWa && !whatsapp) redirect(withFlash(page, 'err', 'phone_invalid'))")
  })

  it('«My page» is the tab above and the head line, never a row again', () => {
    expect(PAGE).not.toContain('/vitrine`}')
    expect(PAGE).toContain("<DoorHead title={state.kind === 'architect' ? w.titleOffice : w.title} lead={w.lead}>")
    expect(PAGE).toContain('<PageTabs locale={locale} t={t} kind={state.kind} on="company" />')
  })

  it('what is sold and where it goes: suppliers only, in its sheet', () => {
    // speed P1 (09/12/2026): still only once the state says it is a supplier
    expect(PAGE).toContain("const sellsRead = stateRead.then((st) => st.kind === 'supplier')")
    expect(PAGE).toContain('sellsRead.then((sells) => (sells ? getScope(session.supplierId) : null))')
    expect(PAGE).toContain('<Sheet id={SCOPE}')
  })

  it('both languages say it', () => {
    for (const key of ['title', 'lead', 'whatsapp', 'scope', 'scopeLine', 'recheck'] as const) {
      expect(v4espacesAr.company[key], key).toBeTruthy()
      expect(v4espacesFr.company[key], key).toBeTruthy()
    }
  })
})
