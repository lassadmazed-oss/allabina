import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { adminDoorOf } from '@/components/admin/doors'
import { OPEN_SECTIONS, attemptsOf, boardHref, isOpenSection, mainActionOf, sectionsFor, stepStates, type FileRights, type FileState } from '@/components/admin/areas/partners/file'

/**
 * V4 (agent 4), screen 2: the partner file. One screen, two addresses: /admin/fournisseurs/[id] (an account) and
 * /admin/prospection/[ref] (a CRM card). What it shows follows what the company has, never the address.
 * Checked for the two edge cases the manager asked for: a CRM card with no account yet, an account with no CRM card.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const BY_ACCOUNT = read('app/[locale]/admin/fournisseurs/[id]/page.tsx')
const BY_CARD = read('app/[locale]/admin/prospection/[ref]/page.tsx')
const FILE = read('components/admin/areas/partners/PartnerFile.tsx')
const DATA = read('components/admin/areas/partners/file-data.ts')

const ALL: FileRights = { follow: true, approve: true, subscribe: true, invoices: true }
const COMMERCIAL: FileRights = { follow: true, approve: false, subscribe: false, invoices: false }
const state = (over: Partial<FileState>): FileState => ({ step: 'candidate', exit: null, waiting: null, renewal: false, accountStatus: null, ...over })
const CARD_ONLY = { card: true, account: false }
const ACCOUNT_ONLY = { card: false, account: true }
const BOTH = { card: true, account: true }

describe('two addresses, one file', () => {
  it('both pages check the session, then render the same PartnerFile', () => {
    for (const page of [BY_ACCOUNT, BY_CARD]) {
      expect(page).toContain("const [session, sp] = await Promise.all([requireStaff(locale, 'suppliers.read'), searchParams])")
      expect(page).toContain('return <PartnerFile by={{')
      expect(page.indexOf('requireStaff(')).toBeLessThan(page.indexOf('<PartnerFile'))
    }
    expect(BY_ACCOUNT).toContain('by={{ supplierId: id }}')
    expect(BY_CARD).toContain('by={{ prospectRef: card }}')
  })

  it('light the same door in the menu', () => {
    expect(adminDoorOf('/ar/admin/fournisseurs/3f1e2d4c-0000-4000-8000-000000000001')).toBe('partners')
    expect(adminDoorOf('/fr/admin/prospection/PRS-0001')).toBe('partners')
    expect(adminDoorOf('/ar/admin/fournisseurs')).toBe('partners')
  })

  it('go back to the Partners board, from either address', () => {
    expect(boardHref('ar')).toBe('/ar/admin/fournisseurs')
    expect(FILE).toContain('back={{ href: boardHref(locale), label: w.back }}')
  })

  it('find the other half: an account finds its card, a card finds its account', () => {
    // speed (11/12/2026): both halves read at once, each by the address
    expect(DATA).toContain('fromAccount ? accountById(by.supplierId) : accountByCardRef(by.prospectRef)')
    expect(DATA).toContain('fromAccount ? getProspectBySupplier(by.supplierId) : getProspectByRef(by.prospectRef)')
    expect(read('lib/prospect-queries.ts')).toContain(".from('partner_prospects').select(COLUMNS).eq('supplier_id', supplierId)")
    expect(DATA).toContain(".from('suppliers').select('*, card:partner_prospects!partner_prospects_supplier_id_fkey!inner(ref)').eq('card.ref', ref)")
    // neither half is required: a missing account or a missing card is not "not found"
    expect(DATA).toContain('if (fromAccount) return a ? { account: a, prospect: p, flow: f } : null')
    expect(DATA).toContain('return p ? { prospect: p, account: a, flow: f } : null')
  })
})

describe('a CRM card with no account yet', () => {
  it('shows the CRM sections, never the account ones', () => {
    const s = sectionsFor(CARD_ONLY, { branches: true, quotes: false, prices: true, directory: true })
    expect(s).toEqual(['log', 'card', 'branches', 'directory', 'link'])
    for (const x of ['pack', 'identity', 'scope', 'showcase', 'products', 'prices', 'emails', 'quotes'] as const) expect(s).not.toContain(x)
  })

  it('its main action follows the step: call, then invite once the pack was shown', () => {
    expect(mainActionOf(state({ step: 'candidate' }), CARD_ONLY, COMMERCIAL)).toBe('call')
    expect(mainActionOf(state({ step: 'contacted' }), CARD_ONLY, COMMERCIAL)).toBe('call')
    expect(mainActionOf(state({ step: 'shown' }), CARD_ONLY, COMMERCIAL)).toBe('invite')
    expect(mainActionOf(state({ step: null, exit: 'postponed' }), CARD_ONLY, COMMERCIAL)).toBe('resume-card')
  })

  it('reads only, for someone who does not follow partners', () => {
    expect(mainActionOf(state({ step: 'candidate' }), CARD_ONLY, { ...COMMERCIAL, follow: false })).toBeNull()
  })

  it('the invitation exists only while there is no account', () => {
    expect(FILE).toContain('if (prospect && !account) {')
  })
})

describe('an account with no CRM card (signed up alone)', () => {
  it('shows the account sections, never the CRM ones', () => {
    const s = sectionsFor(ACCOUNT_ONLY, { branches: false, quotes: true, prices: true, directory: false })
    expect(s).toEqual(['pack', 'identity', 'scope', 'showcase', 'products', 'prices', 'emails', 'quotes'])
    for (const x of ['log', 'card', 'branches', 'directory', 'link'] as const) expect(s).not.toContain(x)
  })

  it('its main action: approve the pack it asked for, else open the account', () => {
    expect(mainActionOf(state({ step: 'shown', waiting: 'pack_request', accountStatus: 'pending' }), ACCOUNT_ONLY, ALL)).toBe('approve')
    expect(mainActionOf(state({ step: 'candidate', accountStatus: 'pending' }), ACCOUNT_ONLY, ALL)).toBe('activate')
  })

  it('then: the unpaid invoice, the renewal; and no "call" without a card to log it in', () => {
    expect(mainActionOf(state({ step: 'paying', waiting: 'invoice', accountStatus: 'active' }), ACCOUNT_ONLY, ALL)).toBe('paid')
    expect(mainActionOf(state({ step: 'live', renewal: true, accountStatus: 'active' }), ACCOUNT_ONLY, ALL)).toBe('renew')
    expect(mainActionOf(state({ step: 'live', accountStatus: 'active' }), ACCOUNT_ONLY, ALL)).toBeNull()
  })

  it('a suspended or refused account comes back by its approver only', () => {
    expect(mainActionOf(state({ step: null, exit: 'suspended', accountStatus: 'suspended' }), ACCOUNT_ONLY, ALL)).toBe('resume-account')
    expect(mainActionOf(state({ step: null, exit: 'rejected', accountStatus: 'rejected' }), BOTH, COMMERCIAL)).toBeNull()
  })

  it('its block 1 says it has no card, and points to the pack notes', () => {
    expect(FILE).toContain('<p className="ak-sub">{w.noCard}</p>')
  })
})

describe('a company with both', () => {
  it('gets every section, and the CRM still drives the call', () => {
    expect(sectionsFor(BOTH, { branches: true, quotes: true, prices: true, directory: true })).toEqual([...OPEN_SECTIONS])
    expect(mainActionOf(state({ step: 'live', accountStatus: 'active' }), BOTH, COMMERCIAL)).toBe('call')
  })

  it('a pack request wins over the call, for who can subscribe', () => {
    expect(mainActionOf(state({ step: 'shown', waiting: 'pack_request', accountStatus: 'pending' }), BOTH, ALL)).toBe('approve')
    // the commercial can't approve: the account waits for its approver, so the commercial keeps calling
    expect(mainActionOf(state({ step: 'shown', waiting: 'pack_request', accountStatus: 'pending' }), BOTH, COMMERCIAL)).toBe('call')
  })
})

describe('the strip and the log', () => {
  it('5 steps: done before the current one, next after; all "next" out of the flow', () => {
    expect(stepStates('shown', null).map((x) => x.state)).toEqual(['done', 'done', 'now', 'next', 'next'])
    expect(stepStates(null, 'refused').map((x) => x.state)).toEqual(['next', 'next', 'next', 'next', 'next'])
  })

  it('counts the calls with no answer since the last answer', () => {
    const c = (kind: string, outcome: string | null) => ({ kind, outcome })
    expect(attemptsOf([c('call', 'no_answer'), c('stage', null), c('call', 'no_answer'), c('call', 'reached'), c('call', 'no_answer')])).toBe(2)
    expect(attemptsOf([])).toBe(0)
  })

  it('opens only a known section from the address', () => {
    expect(isOpenSection('pack')).toBe(true)
    expect(isOpenSection('drop table')).toBe(false)
    expect(isOpenSection(undefined)).toBe(false)
    expect(FILE).toContain('const open = isOpenSection(sp.open) && sections.includes(sp.open) ? sp.open : null')
  })
})
