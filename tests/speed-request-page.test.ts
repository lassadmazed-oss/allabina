import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Speed (manager 09/12/2026, report #5): the admin request page waited two more rounds after its main reads (the
 * calculator's wilaya, then the project's metres and latest quote), and always read the simulator's settings (~8 calls).
 * Now what needs the request starts as soon as the request arrives, beside the other reads, and the settings are read only
 * when the request carries an estimate.
 */
const PAGE = readFileSync('app/[locale]/admin/demandes/[id]/page.tsx', 'utf8')

describe('admin request page: the session, then one round', () => {
  it('reads that need the request are chained on it, inside the same Promise.all', () => {
    // 11/12/2026: started with the session, and read ONCE (a supabase query re-runs on every .then; Promise.resolve keeps one)
    expect(PAGE).toContain('const requestRead = started(\n    Promise.resolve(')
    expect(PAGE).toContain('const pathRead = requestRead.then(({ data }) => {')
    expect(PAGE).toContain('const governoratesRead = started(simulationRead.then((s) => (s?.result?.hasiba?.wilaya ? getGovernorates() : null)))')
    expect(PAGE).toContain('    governoratesRead,\n    pathRead,\n  ])')
    expect(PAGE).not.toContain('await getGovernorates()')
    expect(PAGE).not.toContain('await pathRead')
  })

  it('the simulator settings only for a request with an estimate', () => {
    expect(PAGE).toContain('const configRead = started(simulationRead.then((s) => (s ? getSimulatorConfig() : null)))')
    expect(PAGE.match(/getSimulatorConfig\(\)/g)).toHaveLength(1)
    expect(PAGE).toContain('const advancePercent = simulation && simulatorConfig ? simulatorConfig.settings.advance_percent : 0')
  })

  it('after the session, the page body waits once (the other await sits inside a chained read)', () => {
    const body = PAGE.slice(PAGE.indexOf("const session = await requireStaff(locale, 'citizens.read')"), PAGE.indexOf('return ('))
    expect(body.match(/= await /g)).toHaveLength(2)
  })
})

describe('a saved fold opens again here too (manager 09/12/2026, KeepFold roll-out)', () => {
  it('under the page’s message, once', () => {
    expect(PAGE).toContain("import KeepFold from '@/components/admin/kit/KeepFold'")
    expect(PAGE).toContain('      <Flash ok={sp.ok} err={sp.err} t={t} />\n      <KeepFold />\n')
    expect(PAGE.match(/<KeepFold \/>/g)).toHaveLength(1)
  })
})
