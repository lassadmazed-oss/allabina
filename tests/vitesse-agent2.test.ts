import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Admin speed, agent 2 (11/12/2026, owner: «routing is super slow… I want it super fast… no behaviour change»).
 * - the partner file (/admin/prospection/[ref], /admin/fournisseurs/[id]) starts every read at once, with the session
 *   check, each read waiting only for what it needs (components/admin/areas/partners/file-data.ts loadPartnerFile);
 * - the Partners board starts its session-free reads with the session check, and its logos/owner names as soon as
 *   its rows are there; «زيد شركة» gets only its own error messages (was the whole dictionary, 38 KB);
 * - «بريمي» starts the quarter's reads with the session check; the quarter counter reads its packs and construction
 *   second reads together; a statement's corrections are read with its rows.
 */

const calls: string[] = []
const log = (name: string) => calls.push(name)
const defer = <T,>() => {
  let resolve!: (v: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

vi.mock('server-only', () => ({}))
vi.mock('react', async (orig) => ({ ...(await orig<typeof import('react')>()), cache: <F,>(f: F) => f }))

// the card, the account and the flow row: held until the test releases them, to see what starts before they arrive
let card = defer<Record<string, unknown> | null>()
let account = defer<Record<string, unknown> | null>()
let flow = defer<Record<string, unknown> | null>()

vi.mock('@/lib/prospect-queries', () => ({
  getProspectByRef: (ref: string) => (log(`card by ref ${ref}`), card.promise),
  getProspectBySupplier: (id: string) => (log(`card by account ${id}`), card.promise),
  getProspectOwners: async () => (log('owners'), [{ id: 'u1', full_name: 'A' }]),
  getDuplicateCandidates: async () => (log('duplicates'), []),
  getProspectContacts: async (id: string) => (log(`contacts ${id}`), []),
  getProspectBranches: async (id: string) => (log(`card branches ${id}`), []),
  getLinkedPartner: async (id: string) => (log(`linked ${id}`), { id }),
}))
vi.mock('@/lib/supabase', () => ({
  sb: () => ({
    from: (table: string) => {
      const q = {
        select: (cols: string) => {
          log(`select ${table} ${cols.includes('card:') ? 'by card ref' : 'by id'}`)
          return q
        },
        eq: () => q,
        maybeSingle: () => (table === 'suppliers' ? account.promise.then((data) => ({ data })) : Promise.resolve({ data: null })),
        then: undefined,
      }
      return q
    },
  }),
}))
vi.mock('@/components/admin/areas/partners/data', () => ({ getFlowRow: () => (log('flow'), flow.promise) }))
vi.mock('@/lib/mission-queries', () => ({ getPartnerActivity: async (ids: string[]) => (log(`activity ${ids[0]}`), new Map()) }))
vi.mock('@/lib/opening-queries', () => ({ getReferrer: async (id: string) => (log(`referrer ${id}`), null) }))
vi.mock('@/lib/partner-queries', () => ({
  countLeads: async (id: string) => (log(`leads ${id}`), { total: 0, recent: 0 }),
  getPacks: async () => (log('packs'), []),
  getPartnerBranches: async (id: string) => (log(`branches ${id}`), []),
  getSubscriptions: async (id: string) => (log(`subs ${id}`), []),
}))
vi.mock('@/lib/queries', () => ({ getGovernorates: async () => (log('governorates'), []) }))

const tick = () => new Promise((r) => setTimeout(r, 0))

beforeEach(() => {
  calls.length = 0
  card = defer()
  account = defer()
  flow = defer()
})

describe('partner file: every read starts at once, each waits only for what it needs', () => {
  it('from a card: card, account (by the card ref), flow, lists, owners and duplicates start before anything arrives', async () => {
    const { loadPartnerFile } = await import('@/components/admin/areas/partners/file-data')
    const l = loadPartnerFile({ prospectRef: 'PRS-0001' })
    await tick()
    expect(calls).toEqual(expect.arrayContaining(['select suppliers by card ref', 'card by ref PRS-0001', 'flow', 'governorates', 'packs', 'owners', 'duplicates']))
    // the account's reads wait for the account, the card's for the card
    expect(calls.some((c) => c.startsWith('linked') || c.startsWith('contacts'))).toBe(false)
    account.resolve({ id: 'S1', company_name: 'X' })
    await tick()
    expect(calls).toEqual(expect.arrayContaining(['linked S1', 'activity S1', 'leads S1', 'branches S1', 'subs S1']))
    expect(calls.some((c) => c.startsWith('contacts'))).toBe(false)
    card.resolve({ id: 'P1', ref: 'PRS-0001', trade: 'architecte', referred_by: 'R1', supplier_id: 'S1' })
    flow.resolve({ flow_step: 'live' })
    const file = await l.file
    expect(file?.account?.id).toBe('S1')
    expect(file?.prospect?.id).toBe('P1')
    expect(await l.accountId).toBe('S1')
    await Promise.all([l.contacts, l.referrer, l.prospectBranches])
    expect(calls).toEqual(expect.arrayContaining(['contacts P1', 'referrer R1']))
  })

  it('from a card: no card = not found (null), and the account reads get their empty values', async () => {
    const { loadPartnerFile } = await import('@/components/admin/areas/partners/file-data')
    const l = loadPartnerFile({ prospectRef: 'PRS-9999' })
    card.resolve(null)
    account.resolve(null)
    flow.resolve(null)
    expect(await l.file).toBeNull()
    expect(await l.linked).toBeNull()
    expect(await l.subs).toEqual([])
    expect(await l.products).toBe(0)
    expect(await l.contacts).toEqual([])
  })

  it('from an account: its reads start at once by the address id; the duplicates wait for a card', async () => {
    const { loadPartnerFile } = await import('@/components/admin/areas/partners/file-data')
    const l = loadPartnerFile({ supplierId: 'S2' })
    await tick()
    expect(calls).toEqual(expect.arrayContaining(['select suppliers by id', 'card by account S2', 'flow', 'linked S2', 'subs S2', 'owners']))
    expect(calls).not.toContain('duplicates')
    card.resolve(null)
    account.resolve({ id: 'S2' })
    flow.resolve(null)
    const file = await l.file
    expect(file?.prospect).toBeNull()
    expect(await l.candidates).toEqual([])
    expect(calls).not.toContain('duplicates')
  })

  it('from an account: no account = not found, whatever the card', async () => {
    const { loadPartnerFile } = await import('@/components/admin/areas/partners/file-data')
    const l = loadPartnerFile({ supplierId: 'S3' })
    card.resolve({ id: 'P3', supplier_id: 'S3' })
    account.resolve(null)
    flow.resolve(null)
    expect(await l.file).toBeNull()
    await l.candidates
    expect(calls).toContain('duplicates')
  })
})

describe('early reads never reject unseen', () => {
  it('started(): a refused session drops the read without an unhandled rejection; an awaiter still sees the error', async () => {
    const { started } = await import('@/lib/early-read')
    const unhandled = vi.fn()
    process.on('unhandledRejection', unhandled)
    started(Promise.reject(new Error('dropped')))
    const kept = started(Promise.reject(new Error('seen')))
    await expect(kept).rejects.toThrow('seen')
    await tick()
    await tick()
    process.off('unhandledRejection', unhandled)
    expect(unhandled).not.toHaveBeenCalled()
  })
})

const src = (f: string) => readFileSync(f, 'utf8')

describe('pages start their session-free reads before the session check', () => {
  it('both partner file pages hand loadPartnerFile to PartnerFile, started before requireStaff', () => {
    for (const f of ['app/[locale]/admin/prospection/[ref]/page.tsx', 'app/[locale]/admin/fournisseurs/[id]/page.tsx']) {
      const s = src(f)
      expect(s.indexOf('loadPartnerFile(')).toBeGreaterThan(0)
      expect(s.indexOf('loadPartnerFile(')).toBeLessThan(s.indexOf('requireStaff(locale'))
      expect(s).toContain('load={load}')
    }
    // the rights still decide what the file shows: the invoices are read after the session, by its rights
    const file = src('components/admin/areas/partners/PartnerFile.tsx')
    expect(file).toMatch(/seesPartnerMoney\(session\.permissions\) \? l\.accountId\.then/)
  })

  it('the Partners board and «بريمي» start their reads before requireStaff', () => {
    const board = src('app/[locale]/admin/fournisseurs/page.tsx')
    expect(board.indexOf('startBoardReads()')).toBeGreaterThan(0)
    expect(board.indexOf('startBoardReads()')).toBeLessThan(board.indexOf('requireStaff(locale'))
    const prime = src('app/[locale]/admin/compte/prime/page.tsx')
    expect(prime.indexOf('started(getPrimeBoard())')).toBeGreaterThan(0)
    expect(prime.indexOf('started(getPrimeBoard())')).toBeLessThan(prime.indexOf('await requireStaff(locale)'))
    // the viewer's own file still waits for the session
    expect(prime).toMatch(/getStaffFileIdOfUser\(session\.userId\)/)
  })
})

describe('«زيد شركة» gets only its own error messages', () => {
  it('every error code addProspectAction returns is in ADD_PROSPECT_ERRORS, and the board passes only those', async () => {
    const action = src('lib/actions/prospects.ts')
    const body = action.slice(action.indexOf('export async function addProspectAction'), action.indexOf('\nexport', action.indexOf('export async function addProspectAction') + 10))
    const codes = [...new Set([...body.matchAll(/error: '([a-z_]+)'/g)].map((m) => m[1]))]
    expect(codes.length).toBeGreaterThan(0)
    const { ADD_PROSPECT_ERRORS, addProspectErrors } = await import('@/components/admin/areas/partners/board')
    for (const c of codes) expect(ADD_PROSPECT_ERRORS).toContain(c)
    expect(addProspectErrors({ generic: 'g', phone_invalid: 'p', other: 'o' })).toEqual({ generic: 'g', phone_invalid: 'p' })
    const board = src('components/admin/areas/partners/PartnersBoard.tsx')
    expect(board).toContain('errors={addProspectErrors(t.err)}')
    expect(board).not.toContain('errors={t.err}')
  })
})

describe('one wave less inside the shared reads', () => {
  it('getProspectOwners reads the agents by the role code in the first wave (no roles → user_roles chain)', () => {
    const s = src('lib/prospect-queries.ts')
    const body = s.slice(s.indexOf('export async function getProspectOwners'), s.indexOf('export async function getDuplicateCandidates'))
    expect(body).toContain(".from('user_roles').select('user_id, roles!inner(code)').eq('roles.code', 'agent_commercial')")
    expect(body).not.toContain(".from('roles')")
  })

  it('getPrimeQuarter reads the packs and construction second reads together; getPrimeStatement its corrections with its rows', () => {
    const s = src('lib/prime-queries.ts')
    expect(s).toContain('const [[firsts, owners], [projects, members]] = await Promise.all([')
    const st = s.slice(s.indexOf('export async function getPrimeStatement'), s.indexOf('export async function getJarCarryIn'))
    expect(st.indexOf('corrRead')).toBeLessThan(st.indexOf(".from('prime_statement_rows')"))
    // one request: a query builder sends a new request at each then
    expect(st).toContain('started(\n    Promise.resolve(')
  })
})
