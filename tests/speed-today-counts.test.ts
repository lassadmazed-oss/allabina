import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Speed (manager 09/12/2026, report #3): «توّا» re-ran ~18 of the menu's counters on every load (countByStage alone up to
 * 1000 + 2000 + 5000 rows), next to the menu's 20 s cached copy. Now both read the same cache entry (lib/admin-nav.ts
 * adminCounts), so Today and the badges always show the same numbers.
 */
const read = (f: string) => readFileSync(f, 'utf8')
const NAV = read('lib/admin-nav.ts')
const QUEUE = read('lib/today-queue.ts')

/** «has('a') && has('b')» → ['a', 'b'] (a negated `!has(...)` is only a further narrowing, left out) */
const atoms = (cond: string) => [...cond.matchAll(/(?<!!)has\('([a-z]+\.[a-z_]+)'\)/g)].map((m) => m[1])

describe('«توّا» reads the menu’s cached counters', () => {
  it('one shared reader: React cache per request, the 20 s cache across requests', () => {
    expect(NAV).toContain('export const adminCounts = cache(async (session: Session) => {')
    expect(NAV).toContain('await adminCounts(session)')
    expect(QUEUE).toContain("import { adminCounts } from '@/lib/admin-nav'")
    expect(QUEUE).toContain('const counts = adminCounts(session)')
    // no menu counter is run again by «توّا»
    for (const fn of ['countByStage', 'countPendingResets', 'countModelProposals', 'countPendingEstimates', 'countPendingRequests', 'countPendingNeeds', 'countPendingTransports', 'countPackFollowup(', 'countArticlesToDecide', 'countNewAdRequests', 'countNewProApplications', 'countPendingPrices', 'countSocialToDo', 'countToSort'])
      expect(QUEUE, fn).not.toContain(`${fn.replace(/\($/, '')}(`)
  })

  it('each counter is asked only where the menu asks for the same NAME, so the cache holds the number', () => {
    const menu = new Map([...NAV.matchAll(/^    ([a-zA-Z]+): (has\(.+\)),$/gm)].map((m) => [m[1], m[2]]))
    const used = [...QUEUE.matchAll(/when\((.+?), \(\) => counts\.then\(\(c\) => c\.([a-zA-Z]+)\), (?:0|null)\),/g)]
    expect(used.length).toBe(14)
    for (const [, cond, name] of used) {
      expect(menu.has(name), name).toBe(true)
      for (const atom of atoms(menu.get(name) ?? '')) expect(atoms(cond), `${name}: ${atom}`).toContain(atom)
    }
  })
})
