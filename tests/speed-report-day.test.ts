import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { accessOf, stepOf } from '@/lib/sites'

/**
 * Speed (Agent 1, 11/12/2026): the day report page starts its reads before the session (what needs only the site and the
 * day) and beside the access check (what needs a right). Same gates, same order; every read is used only through its own
 * door after the check, as before. These pins keep the rights it starts with equal to (or wider than) the doors.
 */
const PAGE = readFileSync('app/[locale]/admin/chantiers/[id]/rapport/[date]/page.tsx', 'utf8')

describe('day report page: reads start early, are used only after the check', () => {
  it('gates in the same order: session, id + date, access, project, the day', () => {
    const at = (s: string) => PAGE.indexOf(s)
    expect(at("const session = await requireStaff(locale, 'sites.work')")).toBeLessThan(at('if (!valid) notFound()'))
    expect(at('if (!valid) notFound()')).toBeLessThan(at('const access = await getSiteAccess(session, id)'))
    expect(at('if (!access) notFound()')).toBeLessThan(at('await Promise.all([baseRead.then((b) => b!), restRead])'))
    expect(at('await Promise.all([baseRead.then((b) => b!), restRead])')).toBeLessThan(at('if (!project) notFound()'))
    expect(PAGE).toContain("import { started } from '@/lib/early-read'")
  })

  it('every right-gated read is used only through its door', () => {
    for (const line of [
      'const costs = access.costs || access.validator ? costsAll : []',
      'const labor = access.pay ? laborAll : []',
      'const lots = access.validator ? lotsAll : []',
      'const known = access.pay ? knownAll : []',
      'const lastCrew = access.pay ? lastCrewAll : null',
      "const hints = access.expenses ? hintsAll : { labels: [], payees: [] }",
      "const approvedAll = step === 'frais' && access.expenses ? approvedRead : []",
      "const templatesAll = step === 'jour' ? templatesRead : []",
      "const tasksAll = step === 'jour' ? tasksRead : []",
    ])
      expect(PAGE, line).toContain(line)
  })

  it('the rights it starts with cover every door, for every permission set and team role', () => {
    const perms = ['sites.all', 'sites.validate', 'sites.pay', 'sites.costs']
    for (let mask = 0; mask < 1 << perms.length; mask++)
      for (const role of [null, 'chef_chantier'])
        for (const raw of [undefined, 'jour', 'equipe', 'frais', 'photos', 'x']) {
          const set = new Set(['sites.work', ...perms.filter((_, i) => mask & (1 << i))])
          const access = accessOf(set, role)
          if (!access) continue
          const may = { pay: set.has('sites.pay'), expenses: set.has('sites.costs') }
          const mayValidate = set.has('sites.validate')
          expect(access.pay).toBe(may.pay)
          expect(access.expenses).toBe(may.expenses)
          expect(stepOf(raw, may)).toBe(stepOf(raw, access))
          if (access.costs || access.validator) expect(may.pay || may.expenses || mayValidate).toBe(true)
          if (access.validator) expect(mayValidate).toBe(true)
        }
    expect(PAGE).toContain("const may = { pay: session.permissions.has('sites.pay'), expenses: session.permissions.has('sites.costs') }")
    expect(PAGE).toContain("const mayValidate = session.permissions.has('sites.validate')")
    expect(PAGE).toContain('const mayStep = stepOf(sp.step, may)')
  })
})
