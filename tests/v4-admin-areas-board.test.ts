import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BOARD_TABS, boardView, extraFilters, fileHref, isLate, isStale, staleBefore, tabOf, type BoardFilter, type FlowRow } from '@/components/admin/areas/partners/board'
import { forwardHref } from '@/components/admin/areas/forward'

/**
 * V4 (agent 4), screen 1: the Partners board. One list for the CRM, the approval queue, the pack requests and the
 * applications; its tabs are the 5 steps. These run the board's rules on rows, the way the view hands them over.
 */

const TODAY = '2026-12-07'

const row = (over: Partial<FlowRow>): FlowRow => ({
  prospect_id: null,
  prospect_ref: null,
  supplier_id: null,
  supplier_ref: null,
  company_name: 'Société',
  trade: 'quincaillerie',
  governorate_code: '11',
  prospect_status: null,
  supplier_status: null,
  requested_pack: null,
  offered_pack: null,
  offered_at: null,
  owner_id: null,
  next_step: null,
  next_step_on: null,
  last_contact_at: null,
  created_at: '2026-12-01T10:00:00Z',
  flow_n: 1,
  flow_step: 'candidate',
  flow_exit: null,
  waiting: null,
  visible: false,
  free: false,
  renewal_on: null,
  email_unconfirmed: false,
  coverage: null,
  source: null,
  ...over,
})

const ALL: BoardFilter = { tab: 'candidate', todo: null, group: null, mine: null, q: '' }

const ROWS: FlowRow[] = [
  row({ prospect_id: 'p1', prospect_ref: 'PRS-0001', company_name: 'Briqueterie du Sahel', prospect_status: 'new', owner_id: 'u1', source: 'Salon 2026' }),
  row({ prospect_id: 'p2', prospect_ref: 'PRS-0002', company_name: 'Cérame Sfax', governorate_code: '61', prospect_status: 'contacted', flow_n: 2, flow_step: 'contacted', next_step: 'Rappeler', next_step_on: '2026-12-01', last_contact_at: '2026-11-20T09:00:00Z', coverage: ['11'] }),
  row({ supplier_id: 's3', supplier_ref: 'FRN-0003', company_name: 'Atelier Bois', supplier_status: 'pending', requested_pack: 'pro', flow_n: 3, flow_step: 'shown', waiting: 'pack_request', email_unconfirmed: true }),
  row({ prospect_id: 'p4', prospect_ref: 'PRS-0004', supplier_id: 's4', supplier_ref: 'FRN-0004', company_name: 'Peinture Nord', prospect_status: 'active', supplier_status: 'active', flow_n: 5, flow_step: 'live', visible: true, free: true, owner_id: 'u2' }),
  row({ prospect_id: 'p5', prospect_ref: 'PRS-0005', company_name: 'Marbre Kasserine', prospect_status: 'refused', flow_n: null, flow_step: null, flow_exit: 'refused' }),
  row({ prospect_id: 'p6', prospect_ref: 'PRS-0006', company_name: 'Architectes Associés', trade: 'architecte', prospect_status: 'meeting', flow_n: 2, flow_step: 'contacted', last_contact_at: '2026-12-05T09:00:00Z' }),
]

describe('the tabs', () => {
  it('are the 5 steps, then one tab for the companies out of the flow', () => {
    expect(BOARD_TABS).toEqual(['candidate', 'contacted', 'shown', 'paying', 'live', 'exits'])
    expect(tabOf(ROWS[4])).toBe('exits')
  })

  it('count every company once, and show the chosen tab only', () => {
    const v = boardView(ROWS, { ...ALL, tab: 'contacted' }, TODAY)
    expect(v.tabs).toEqual({ candidate: 1, contacted: 2, shown: 1, paying: 0, live: 1, exits: 1 })
    expect(Object.values(v.tabs).reduce((a, b) => a + b, 0)).toBe(ROWS.length)
    expect(v.shown.map((r) => r.prospect_ref)).toEqual(['PRS-0002', 'PRS-0006'])
  })

  it('follow the filters, so a tab never promises rows it will not show', () => {
    const v = boardView(ROWS, { ...ALL, group: 'architectes' }, TODAY)
    expect(v.tabs.contacted).toBe(1)
    expect(v.tabs.candidate).toBe(0)
  })
})

describe('"to handle"', () => {
  it('pack requests: the companies waiting for an answer on the pack they chose', () => {
    const v = boardView(ROWS, { ...ALL, todo: 'packs' }, TODAY)
    expect(v.todo.packs).toBe(1)
    expect(v.shown.map((r) => r.supplier_ref)).toEqual(['FRN-0003'])
  })

  it('late: a next step whose day has passed, oldest first; never a live company or one out of the flow', () => {
    expect(isLate(ROWS[1], TODAY)).toBe(true)
    expect(isLate({ ...ROWS[3], next_step_on: '2026-11-01' }, TODAY)).toBe(false)
    expect(isLate({ ...ROWS[4], next_step_on: '2026-11-01' }, TODAY)).toBe(false)
    expect(isLate({ ...ROWS[1], next_step_on: TODAY }, TODAY)).toBe(false)
    expect(boardView(ROWS, { ...ALL, todo: 'late' }, TODAY).todo.late).toBe(1)
  })

  it('no contact: in talks and nobody called for 7 days (the CRM list\'s rule)', () => {
    const before = staleBefore(TODAY)
    expect(before).toBe('2026-11-30')
    expect(isStale(ROWS[1], before)).toBe(true) // contacted, last call on 20/11
    expect(isStale(ROWS[5], before)).toBe(false) // meeting, called on 05/12
    expect(isStale(ROWS[0], before)).toBe(false) // new: not in talks yet
    expect(isStale({ ...ROWS[5], last_contact_at: null }, before)).toBe(true)
    expect(boardView(ROWS, { ...ALL, todo: 'stale' }, TODAY).shown.map((r) => r.prospect_ref)).toEqual(['PRS-0002'])
  })
})

describe('the CRM list\'s filters (Filters sheet)', () => {
  const shown = (f: Partial<BoardFilter>, tab: BoardFilter['tab'] = 'contacted') => boardView(ROWS, { ...ALL, tab, ...f }, TODAY).shown.map((r) => r.company_name)

  it('governorate: where the company is, or one it covers', () => {
    expect(shown({ wilaya: '11' })).toEqual(['Cérame Sfax', 'Architectes Associés'])
    expect(shown({ wilaya: '61' })).toEqual(['Cérame Sfax'])
  })

  it('owner: one person, or "nobody"', () => {
    expect(shown({ owner: 'u1' }, 'candidate')).toEqual(['Briqueterie du Sahel'])
    expect(shown({ owner: 'none' })).toEqual(['Cérame Sfax', 'Architectes Associés'])
  })

  it('source and trade', () => {
    expect(shown({ source: 'Salon 2026' }, 'candidate')).toEqual(['Briqueterie du Sahel'])
    expect(shown({ trade: 'architecte' })).toEqual(['Architectes Associés'])
  })

  it('a CRM stage replaces the tabs: every company at that stage, whatever its tab', () => {
    expect(shown({ stage: 'meeting' }, 'candidate')).toEqual(['Architectes Associés'])
    expect(extraFilters({ stage: 'meeting', wilaya: '11' })).toBe(2)
    expect(extraFilters({})).toBe(0)
  })

  it('search: the name without accents, or a reference', () => {
    expect(shown({ q: 'CERAME' })).toEqual(['Cérame Sfax'])
    expect(boardView(ROWS, { ...ALL, tab: 'shown', q: 'frn-0003' }, TODAY).shown).toHaveLength(1)
  })

  it('mine: the companies I follow', () => {
    expect(shown({ mine: 'u2' }, 'live')).toEqual(['Peinture Nord'])
  })
})

describe('a row opens its file', () => {
  it('the account when there is one, else the CRM card (the same screen, two addresses)', () => {
    expect(fileHref('/ar/admin', ROWS[3])).toBe('/ar/admin/fournisseurs/s4')
    expect(fileHref('/ar/admin', ROWS[0])).toBe('/ar/admin/prospection/PRS-0001')
  })
})

describe('the old lists open the board', () => {
  const CRM = readFileSync('app/[locale]/admin/prospection/page.tsx', 'utf8')
  const APPS = readFileSync('app/[locale]/admin/candidatures/page.tsx', 'utf8')

  it('check the session first, then forward', () => {
    expect(CRM).toContain("await requireStaff(locale, 'suppliers.read')")
    expect(CRM.indexOf('await requireStaff(')).toBeLessThan(CRM.indexOf('redirect('))
    // «طلبات المهنيين»: the partners' office, not the sales agent (lib/partner-office-guard.ts, 11/12/2026)
    expect(APPS).toContain('await requirePartnersOffice(locale)')
    expect(APPS.indexOf('await requirePartnersOffice(')).toBeLessThan(APPS.indexOf('redirect('))
  })

  it('keep their filters, the page and the message of the action that came back', () => {
    const crm = { keep: ['groupe', 'moi', 'categorie', 'wilaya', 'responsable', 'source', 'statut'], rename: { p: 'page' } }
    expect(forwardHref('/ar/admin/fournisseurs', { groupe: 'architectes', responsable: 'aucun', p: '3', ok: 'assigned', x: 'dropped' }, crm)).toBe(
      '/ar/admin/fournisseurs?groupe=architectes&responsable=aucun&ok=assigned&page=3'
    )
    expect(forwardHref('/ar/admin/fournisseurs', {}, { set: { todo: 'late' } })).toBe('/ar/admin/fournisseurs?todo=late')
    expect(forwardHref('/fr/admin/fournisseurs', { statut: 'new', err: 'x' }, { rename: { statut: 'etat' }, set: { todo: 'applications' } })).toBe(
      '/fr/admin/fournisseurs?todo=applications&err=x&etat=new'
    )
    expect(CRM).toContain("sp.retard === '1' ? { todo: 'late' } : {}")
  })
})
