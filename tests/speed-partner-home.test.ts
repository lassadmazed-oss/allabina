import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Speed (manager 09/12/2026, report #2 P1): the partner's pages waited for the company's state (getPartnerState, two
 * rounds) before starting their own reads. They now start with it; only what needs the state waits for it. The gate
 * stays first: requireSupplier, before any read.
 */
const HOME = readFileSync('app/[locale]/fournisseur/(portal)/page.tsx', 'utf8')

describe('partner home: its reads start with the state', () => {
  it('the gate, then the state and the page’s reads in one Promise.all', () => {
    const body = HOME.slice(HOME.indexOf('const session = await requireSupplier(locale)'))
    expect(body.indexOf('const stateRead = getPartnerState(session.supplierId, session.supplierStatus)')).toBeGreaterThan(0)
    expect(body).toContain('const [state, leads, tabs, news, renewal, governorates, archPair] = await Promise.all([\n    stateRead,')
    expect(HOME).not.toContain('= await getPartnerState(')
  })

  it('the company file: its own row starts with the state; the supplier-only reads wait for it', () => {
    const page = readFileSync('app/[locale]/fournisseur/(portal)/entreprise/page.tsx', 'utf8')
    expect(page).toContain('const stateRead = getPartnerState(session.supplierId, session.supplierStatus)')
    expect(page).toContain("const [state, { data: supplier }, governorates, categories, scope] = await Promise.all([\n    stateRead,\n    sb().from('suppliers').select(")
    for (const read of ['getGovernorates()', 'getCategories()', 'getScope(session.supplierId)']) expect(page).toContain(`sellsRead.then((sells) => (sells ? ${read} :`)
    expect(page).not.toContain('= await getPartnerState(')
  })

  it('the bank’s clients page: the bank check stays first, it decides whether the leads are read', () => {
    const page = readFileSync('app/[locale]/fournisseur/(portal)/clients/page.tsx', 'utf8')
    expect(page.indexOf("if (state.kind !== 'bank') notFound()")).toBeLessThan(page.indexOf('getPartnerLeads('))
  })

  it('only the architect’s mission and the project types wait for the state', () => {
    expect(HOME).toContain("const archRead = stateRead.then((s) => (s.kind === 'architect' ? Promise.all([getArchitectHome(session.supplierId), getProjectTypes()]) : null))")
    expect(HOME).toContain('const arch = archPair?.[0] ?? null')
    expect(HOME).toContain('const types = archPair?.[1] ?? []')
  })
})
