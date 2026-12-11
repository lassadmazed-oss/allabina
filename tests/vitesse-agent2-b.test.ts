import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

/**
 * Admin speed, agent 2, second batch (11/12/2026, owner: «routing is super slow… no behaviour change»): the pages start
 * their session-free reads together with the session check (lib/early-read.ts `started`), and a few reads that waited
 * for an earlier one now come embedded by a named key. Same rows, same rights, same texts.
 */

vi.mock('server-only', () => ({}))

/** a fake PostgREST: each read answers from `answers` by table and by a word of its select */
type Answer = { table: string; has?: string; data: unknown }
let answers: Answer[] = []
const reads: string[] = []
vi.mock('@/lib/supabase', () => ({
  sb: () => ({
    from: (table: string) => {
      let cols = ''
      const q: Record<string, unknown> = {}
      for (const m of ['eq', 'is', 'in', 'order', 'limit', 'not', 'neq', 'gte']) q[m] = () => q
      q.select = (c: string) => ((cols = c), reads.push(`${table}: ${c}`), q)
      const answer = () => {
        const a = answers.find((x) => x.table === table && (!x.has || cols.includes(x.has)))
        return { data: a ? a.data : null, error: null }
      }
      q.maybeSingle = () => Promise.resolve(answer())
      q.then = (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve(answer()).then(ok, ko)
      return q
    },
  }),
}))

const read = (f: string) => readFileSync(f, 'utf8')
const page = (p: string) => read(`app/[locale]/admin/${p}/page.tsx`)
/** `first` comes before `second` in the source */
const before = (src: string, first: string, second: string) => {
  expect(src, first).toContain(first)
  expect(src, second).toContain(second)
  expect(src.indexOf(first), `${first} before ${second}`).toBeLessThan(src.indexOf(second))
}

const file = (id: string, name: string) => ({ id, ref: `EMP-${id}`, user_id: null, full_name: name, phone: null, status: 'active', left_on: null, left_reason: null, note: null, created_at: '2026-12-01' })
const asg = (id: string, staff: string, manager: string | null) => ({ id, staff_id: staff, position_id: 'p', department_id: null, manager_id: manager, starts_on: '2026-12-01', ends_on: null, kind: 'start', reason: null, created_at: '2026-12-01' })

describe('a team file in one wave (lib/fariq-queries.ts)', () => {
  it('gives the same file, assignments, people under it, names and account as before, without the embedded keys', async () => {
    const { getStaffFile, getStaffFileOfUser } = await import('@/lib/fariq-queries')
    answers = [
      { table: 'staff_files', data: { ...file('f1', 'Sami'), user_id: 'u1', account: { id: 'u1', full_name: 'Sami', kind: 'staff', status: 'active' } } },
      { table: 'staff_assignments', has: 'manager:', data: [{ ...asg('a1', 'f1', 'f9'), manager: file('f9', 'Boss') }] },
      { table: 'staff_assignments', has: 'staff:', data: [{ ...asg('a2', 'f3', 'f1'), staff: file('f3', 'Zied') }, { ...asg('a3', 'f2', 'f1'), staff: file('f2', 'Amel') }] },
    ]
    for (const got of [await getStaffFile('f1'), await getStaffFileOfUser('u1')]) {
      expect(got).not.toBeNull()
      expect(got!.file).toEqual({ ...file('f1', 'Sami'), user_id: 'u1' })
      expect(got!.account).toEqual({ id: 'u1', full_name: 'Sami', kind: 'staff', status: 'active' })
      expect(got!.assignments).toEqual([asg('a1', 'f1', 'f9')])
      // sorted by name, as before; each with its plain assignment
      expect(got!.reports.map((r) => r.file.full_name)).toEqual(['Amel', 'Zied'])
      expect(got!.reports[0].assignment).toEqual(asg('a3', 'f2', 'f1'))
      expect([...got!.names.entries()].sort()).toEqual([['f2', 'Amel'], ['f3', 'Zied'], ['f9', 'Boss']])
    }
  })

  it('no file: null, as before (the page shows «not found» / the empty «my file»)', async () => {
    const { getStaffFile, getStaffFileOfUser } = await import('@/lib/fariq-queries')
    answers = [{ table: 'staff_assignments', data: [] }]
    expect(await getStaffFile('f1')).toBeNull()
    expect(await getStaffFileOfUser('u1')).toBeNull()
  })

  it('embeds by the keys’ names: no ambiguity between staff_id and manager_id', () => {
    const q = read('lib/fariq-queries.ts')
    expect(q).toContain("account:users!staff_files_user_id_fkey(id, full_name, kind, status)")
    expect(q).toContain('manager:staff_files!staff_assignments_manager_id_fkey(')
    expect(q).toContain('staff:staff_files!staff_assignments_staff_id_fkey(')
    expect(q).toContain(".eq('owner.user_id', userId)")
    expect(q).toContain(".eq('boss.user_id', userId)\n      .is('ends_on', null)")
    expect(q).toContain(".eq('manager_id', id).is('ends_on', null)")
  })
})

describe('the prospection board names come with its reads (lib/prospection-board-queries.ts)', () => {
  it('strips the embedded name and keeps it in the names map', async () => {
    const { getBoardRowsNamed, getBoardEventsNamed } = await import('@/lib/prospection-board-queries')
    answers = [
      { table: 'partner_prospects', data: [{ id: 'c1', owner_id: 'u1', who: { full_name: 'Rim' } }, { id: 'c2', owner_id: null, who: null }] },
      { table: 'partner_prospect_contacts', data: [{ prospect_id: 'c1', kind: 'visit', created_by: 'u2', who: { full_name: null } }] },
    ]
    const rows = await getBoardRowsNamed(null)
    expect(rows.rows).toEqual([{ id: 'c1', owner_id: 'u1' }, { id: 'c2', owner_id: null }])
    expect([...rows.names]).toEqual([['u1', 'Rim']])
    const events = await getBoardEventsNamed('2026-12-11')
    expect(events.events).toEqual([{ prospect_id: 'c1', kind: 'visit', created_by: 'u2' }])
    // a name left empty reads '' (getOwnerNames did the same), and the board shows «—»
    expect([...events.names]).toEqual([['u2', '']])
  })

  it('only the manager reads names, as before', () => {
    const board = read('components/admin/prospection/ProspectionBoard.tsx')
    expect(board).toContain('everyone ? getBoardRowsNamed(onlyMine ? session.userId : null) : getBoardRows(session.userId)')
    expect(board).toContain('const names = everyone ? namesOf(')
    expect(board).not.toContain('getOwnerNames([...allRows')
    before(page('prospection'), 'startProspectionBoard({ periode: one(sp.periode) })', "await requireStaff(locale, 'suppliers.read')")
  })
})

describe('session-free reads start with the session check', () => {
  it.each([
    ['materiaux', 'const categoriesRead = started(getCategories())'],
    ['materiaux/[id]', 'const cardRead = valid ? started(cardReads(id)) : null'],
    ['citoyens/[id]', 'const early = isUuid(id) ? citizenReads(id) : null'],
    ['equipe/[id]', 'const fileRead = isUuid(id) ? started(getStaffFile(id)) : null'],
    ['compte/dossier', 'const positionsRead = started(getPositions())'],
    ['publications', 'const reads = started('],
    ['depenses/analyse', 'const reads = started('],
    ['prix-marche', 'const reads = started(Promise.all([getPriceWatchAll(), getReferential(), getUnits()]))'],
    ['utilisateurs/[id]', 'const reads = isUuid(id) ? started(userReads(id, tel)) : null'],
    ['simulateur', 'const reads = started(Promise.all([getSimulatorConfig(), getConstructionMethods(false)]))'],
    ['equipe/primes/trimestre', 'const boardRead = started(getPrimeBoard())'],
  ])('%s', (p, start) => {
    before(page(p), start, 'await requireStaff(locale')
  })

  it('abonnements keeps its guard: the partners’ money', () => {
    before(page('abonnements'), 'const settingsRead = started(getPackSettings())', 'const session = await requirePartnerMoney(locale)')
    before(page('abonnements'), 'const reads = started(', 'const session = await requirePartnerMoney(locale)')
  })
})

describe('the reads behind a right still start after the session check', () => {
  it('a material card: sellers, prices and the references’ price columns by right', () => {
    const src = page('materiaux/[id]')
    before(src, "await requireStaff(locale, 'catalog.read')", "has('suppliers.read')")
    before(src, "await requireStaff(locale, 'catalog.read')", "const canPrices = has('prices.read')")
    expect(src).toContain(".eq('parent_id', id)\n            .neq('status', 'refused')\n            .order('ref')")
    expect(src).not.toMatch(/function cardReads[\s\S]*material_prices/)
  })

  it('the materials list: the family ref embedded by the column (the parent), not by the self key’s name', () => {
    const src = page('materiaux')
    expect(src).toContain("select('id, is_family, parent_id, family:parent_id(ref)')")
    expect(src).not.toContain('materials!materials_parent_id_fkey')
    expect(src).toContain("parent: k.parent_id ? { ref: family?.ref ?? '' } : null")
  })

  it('a citizen: the finance profile and the projects by right, after the session', () => {
    const src = page('citoyens/[id]')
    before(src, "await requireStaff(locale, 'citizens.read')", "canFinance ? sb().from('financial_profiles')")
    before(src, "await requireStaff(locale, 'citizens.read')", 'seesProjects\n        ? sb().from(')
    expect(src).not.toMatch(/function citizenReads[\s\S]*financial_profiles/)
  })

  it('a team file: the manager’s lists by right; the rights card: the same order of checks', () => {
    before(page('equipe/[id]'), "await requireStaff(locale, 'staff.read')", 'canManage ? Promise.all([getStaffBoard(), getAccountsWithoutFile()])')
    const users = page('utilisateurs/[id]')
    before(users, "if (!user || (user.kind !== 'staff' && user.kind !== 'citizen')) notFound()", 'if (file?.user_id) redirect(')
  })

  it('the quarter: the manual lines’ projects by right, once the quarter has a window', () => {
    const src = page('equipe/primes/trimestre')
    before(src, "await requireStaff(locale, 'staff.read')", 'canManage ? windowRead.then((w) => (w ? getPrimeLineProjects() : []))')
  })
})
