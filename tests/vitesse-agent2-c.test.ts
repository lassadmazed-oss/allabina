import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Admin speed, agent 2, third batch (11/12/2026, owner: «routing is super slow… no behaviour change»): the remaining
 * pages of the partners office and of the money that waited three or four times start their session-free reads with
 * the session check (lib/early-read.ts `started`); what depends on the viewer still waits for the session.
 */

const page = (p: string) => readFileSync(`app/[locale]/admin/${p}/page.tsx`, 'utf8')
/** `first` comes before `second` in the source */
const before = (src: string, first: string, second: string) => {
  expect(src, first).toContain(first)
  expect(src, second).toContain(second)
  expect(src.indexOf(first), `${first} before ${second}`).toBeLessThan(src.indexOf(second))
}

describe('session-free reads start with the session check', () => {
  it.each([
    ['prospection/import', 'const reads = started(Promise.all([getProspectOwners(), getGovernorates()]))', "await requireStaff(locale, 'suppliers.followup')"],
    ['prospection/ouverture', 'const reads = started(Promise.all([getOpeningSettings(), getOpeningPartners(), getVisibleExamples(), getTrials(), getGovernorates()]))', "await requireStaff(locale, 'suppliers.read')"],
    ['prospection/rapport', 'Promise.all([getProspects(), getGovernorates(), getReportLogs(from, to)])', "await requireStaff(locale, 'suppliers.read')"],
    ['prospection/mission', 'const agentsRead = started(getProspectOwners())', "await requireStaff(locale, 'suppliers.followup')"],
    ['cartes', 'const figuresRead = started(', "await requireStaff(locale, 'citizens.requests')"],
    ['depenses', 'const otherReads = started(', "await requireStaff(locale, 'budgets.read')"],
    ['sms', 'const reads = started(', "await requireStaff(locale, 'users.manage')"],
    ['prix-marche/nouveau', 'const materialsRead = started(getReferential())', "await requireStaff(locale, 'prices.manage')"],
  ])('%s', (p, start, gate) => before(page(p), start, gate))
})

describe('what depends on the viewer still waits for the session', () => {
  it('the expenses search (its rights) — with no text typed, no search, as searchIds gives', () => {
    const src = page('depenses')
    before(src, "await requireStaff(locale, 'budgets.read')", "searching ? searchIds(session, locale, 'expense', sp.q) : Promise.resolve(null)")
    expect(src).toContain("const searching = typeof sp.q === 'string' && sp.q.trim() !== ''")
    expect(src).toContain('const earlyList = searching ? null : started(listOf(null))')
    // the same list: project, general, the search's ids, the same order and cap
    expect(src).toContain("if (found) query = query.in('id', searchedIds(found))")
    expect(src).toContain(".order('expense_date', { ascending: false }).order('created_at', { ascending: false }).limit(300)")
  })

  it('a mission’s company search reads by the viewer, after the session', () => {
    const src = page('prospection/mission')
    before(src, "await requireStaff(locale, 'suppliers.followup')", 'findProspects(sp.q ?? \'\', session.userId)')
    expect(src).toContain("const ownerId = company ? ((owner.data as { owner_id: string | null } | null)?.owner_id ?? '') : ''")
  })

  it('the report keeps its manager-only part on the session', () => {
    before(page('prospection/rapport'), "const session = await requireStaff(locale, 'suppliers.read')", "session.permissions.has('suppliers.followup')")
  })

  it('the opening page keeps its manager flag on the session', () => {
    before(page('prospection/ouverture'), "const session = await requireStaff(locale, 'suppliers.read')", "const canManage = session.permissions.has('suppliers.followup')")
  })
})
