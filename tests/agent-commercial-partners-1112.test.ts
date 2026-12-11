import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { partnersOffice, seesPartnerMoney } from '@/lib/partner-office'
import { PROSPECTION_BOARD } from '@/lib/i18n/prospection-board'
import { agentLog, missedToday, tunisDayOf, tunisTimeOf, type BoardRow } from '@/lib/prospection-board'
import { ROLE_MATRIX, STAFF_ROLES, permissionsOfRoles } from '@/lib/rbac'
import { myTaches, scopeOf } from '@/lib/tache'

/**
 * «عون تجاري» = الشركات برك (Saif 11/12/2026: «لاجون دو بروسبكسيون … يشوف لي فورنيسور … اما لي فاكتور ولي ريفوني
 * مشوفهمش … خليلو لي باك اما لي فاكتور نحيهم له … الفاكتور وحاجات تهم الكونتابيليتي ما تهمش الكوميرسيال»).
 */
const read = (f: string) => readFileSync(f, 'utf8')
const agent = permissionsOfRoles(['agent_commercial'])

describe('the sales agent sees the companies, not the money', () => {
  it('his role holds «يشوف الشركاء» alone — no clients, projects nor catalogue', () => {
    expect(ROLE_MATRIX.agent_commercial).toEqual(['suppliers.read'])
    const sql = read('supabase/migrations/20270419090000_agent_commercial_partners.sql')
    expect(sql).toContain("and r.code = 'agent_commercial'\n  and rp.permission_code <> 'suppliers.read';")
    expect(sql).toContain('on conflict do nothing;')
  })

  it('no money, no partners office for him; every other role that sees the partners keeps both', () => {
    expect(seesPartnerMoney(agent)).toBe(false)
    expect(partnersOffice(agent)).toBe(false)
    for (const role of STAFF_ROLES) {
      const rights = permissionsOfRoles([role])
      if (role === 'agent_commercial' || !rights.has('suppliers.read')) continue
      expect(seesPartnerMoney(rights), role).toBe(true)
      expect(partnersOffice(rights), role).toBe(true)
    }
    // without «يشوف الشركاء», no partner right opens anything
    expect(seesPartnerMoney(new Set(['budgets.read']))).toBe(false)
  })

  it('his menu: the companies, the packs and the board — no invoices, pack requests, money, ads, choices nor applications', () => {
    const nav = read('lib/admin-nav.ts')
    expect(nav).toContain("if (has('budgets.read') || seesPartnerMoney({ has })) items.push({ href: `${base}/finances`")
    for (const page of ['abonnements', 'factures']) expect(nav).toContain(`if (money) items.push({ href: \`\${base}/${page}\``)
    for (const page of ['choix', 'publicite', 'candidatures']) expect(nav).toContain(`if (office) items.push({ href: \`\${base}/${page}\``)
    for (const page of ['fournisseurs', 'packs', 'prospection']) expect(nav).toContain(`    items.push({ href: \`\${base}/${page}\``)
  })

  it('the pages lock the same way, the invoice download and the CVs too', () => {
    for (const page of ['factures/page.tsx', 'factures/[id]/page.tsx', 'factures/export/route.ts', 'packs/factures/[id]/page.tsx', 'abonnements/page.tsx'])
      expect(read(`app/[locale]/admin/${page}`), page).toContain('requirePartnerMoney(locale)')
    for (const page of ['choix', 'publicite', 'candidatures']) expect(read(`app/[locale]/admin/${page}/page.tsx`), page).toContain('requirePartnersOffice(locale)')
    expect(read('app/api/files/[kind]/[id]/route.ts')).toContain("if (session.kind !== 'staff' || !partnersOffice(session.permissions)) return notFound()")
  })

  it('a company file: its pack, not its invoices', () => {
    const file = read('components/admin/areas/partners/PartnerFile.tsx')
    // speed (11/12/2026): read after the session, by the viewer's rights, for the file's account (none: no invoices)
    expect(file).toContain('const invoicesRead = seesPartnerMoney(session.permissions) ? l.accountId.then((id) => (id ? getInvoices({ supplierId: id }) : [])) : Promise.resolve([])')
    // never among the reads started before the session check
    expect(read('components/admin/areas/partners/file-data.ts')).not.toContain('getInvoices')
    const card = read('components/PartnerPackCard.tsx')
    expect(card).toContain('rights.money === false ? Promise.resolve([]) : getInvoices({ supplierId: supplier.id })')
    expect(card).toContain('{rights.money !== false && <th className="ui-th">{p.invoice}</th>}')
    const packs = read('app/[locale]/admin/packs/page.tsx')
    expect(packs).toContain("chosen === 'settings' && billing ? 'settings'")
    expect(packs).toContain('{office && (\n        <details id="emails"')
  })

  it('the search, «توّا» and the money page follow', () => {
    expect(read('lib/admin-search-queries.ts')).toContain("(k !== 'invoice' || seesPartnerMoney(session.permissions))")
    const queue = read('lib/today-queue.ts')
    expect(queue).toContain("when(has('suppliers.read') && seesPartnerMoney(session.permissions), () => counts.then((c) => c.followup), 0)")
    expect(read('app/[locale]/admin/finances/page.tsx')).toContain('const partners = seesPartnerMoney(session.permissions)')
  })

  it('his role alone opens the visit door (T3), no stored task needed', () => {
    const him = { kind: 'staff', permissions: agent, roles: ['agent_commercial'], tasks: [] }
    expect(scopeOf(him, 'commercial')).toBe('all')
    expect(myTaches(him).map((d) => d.key)).toEqual(['commercial'])
    // the other tasks still need their stored grant
    expect(scopeOf(him, 'photo')).toBe(null)
    // seeing the partners is not enough: the buyer keeps needing the task
    expect(scopeOf({ kind: 'staff', permissions: permissionsOfRoles(['resp_achats']), roles: ['resp_achats'], tasks: [] }, 'commercial')).toBe(null)
    expect(scopeOf({ kind: 'citizen', permissions: new Set(['suppliers.read']), roles: ['agent_commercial'], tasks: [] }, 'commercial')).toBe(null)
  })
})

/**
 * صفحة العون (Saif 11/12/2026: «كل ادمينستراتور كوميرسيال … نكتب يخرج لنا اسمه شنو عمل وشنو ما عملش»).
 */
describe('the agent page: what he did, what he did not do', () => {
  const row = (id: string, over: Partial<BoardRow> = {}): BoardRow => ({
    id,
    ref: `PRS-${id}`,
    company_name: id,
    trade: null,
    phone: null,
    governorate_code: null,
    status: 'meeting',
    owner_id: 'agent',
    next_step_on: null,
    postponed_until: null,
    stage_changed_at: null,
    created_at: '2026-12-01T09:00:00Z',
    ...over,
  })
  const today = '2026-12-11'

  it('Tunis day and hour of a stored time (UTC+1)', () => {
    expect(tunisDayOf('2026-12-10T23:30:00Z')).toBe('2026-12-11')
    expect(tunisTimeOf('2026-12-11T14:05:00Z')).toBe('15:05')
  })

  it('not done today: due companies he did not touch today, the late ones first', () => {
    const rows = [
      row('a', { next_step_on: '2026-12-11' }),
      row('b', { next_step_on: '2026-12-09' }),
      row('c', { next_step_on: '2026-12-11' }),
      row('d', { status: 'postponed', postponed_until: '2026-12-10' }),
      row('e', { next_step_on: '2026-12-14' }),
      row('f', { status: 'refused', next_step_on: '2026-12-01' }),
    ]
    // he called «c» at 09:00 today; «a» was touched yesterday only
    const entries = [
      { prospect_id: 'c', created_at: '2026-12-11T08:00:00Z' },
      { prospect_id: 'a', created_at: '2026-12-10T08:00:00Z' },
    ]
    const missed = missedToday(rows, entries, today)
    expect(missed.map((m) => [m.id, m.since, m.late])).toEqual([
      ['b', '2026-12-09', true],
      ['d', '2026-12-10', true],
      ['a', '2026-12-11', false],
    ])
  })

  it('done: what he wrote, and the accounts opened with his link on his companies — newest first', () => {
    const own = [
      { prospect_id: 'a', kind: 'visit', outcome: 'reached', stage_from: null, stage_to: null, note: 'démo', created_by: 'agent', created_at: '2026-12-11T09:00:00Z' },
      { prospect_id: 'a', kind: 'stage', outcome: null, stage_from: 'meeting', stage_to: 'agreed', note: null, created_by: 'agent', created_at: '2026-12-11T09:01:00Z' },
    ]
    const team = [
      { prospect_id: 'a', kind: 'stage', stage_from: 'invited', stage_to: 'review', created_by: null, created_at: '2026-12-11T12:00:00Z' },
      { prospect_id: 'z', kind: 'stage', stage_from: 'invited', stage_to: 'review', created_by: null, created_at: '2026-12-11T13:00:00Z' },
      { prospect_id: 'a', kind: 'visit', stage_from: null, stage_to: null, created_by: 'other', created_at: '2026-12-11T14:00:00Z' },
    ]
    const log = agentLog('agent', own, team, new Set(['a']))
    expect(log.map((e) => [e.kind, e.created_at, e.byLink])).toEqual([
      ['stage', '2026-12-11T12:00:00Z', true],
      ['stage', '2026-12-11T09:01:00Z', false],
      ['visit', '2026-12-11T09:00:00Z', false],
    ])
  })

  it('the page: the manager opens anyone, the agent only himself; read-only; back arrow; AR + FR', () => {
    const page = read('app/[locale]/admin/prospection/agent/[id]/page.tsx')
    expect(page).toContain("const session = await requireStaff(locale, 'suppliers.read')")
    expect(page).toContain("if (!session.permissions.has('suppliers.followup') && session.userId !== id) redirect(`/${locale}/interdit`)")
    expect(page).toContain('back={{ href:')
    expect(page).not.toMatch(/<form|formAction|'use server'/)
    for (const dict of [PROSPECTION_BOARD.ar, PROSPECTION_BOARD.fr]) for (const v of Object.values(dict.agent)) expect(v).toBeTruthy()
  })

  it('his name opens his page: the team table, and the admin search for who follows the partners', () => {
    expect(read('components/admin/prospection/ProspectionBoard.tsx')).toContain('<Link href={`${base}/agent/${l.userId}?periode=${range}`} prefetch={false}>')
    const search = read('lib/admin-search-queries.ts')
    expect(search).toContain("c.session.permissions.has('suppliers.followup') ? await salesAgents(found.map((r) => r.id))")
    expect(search).toContain('path: agents.has(r.id) ? `/prospection/agent/${r.id}` : `/utilisateurs/${r.id}`')
  })
})
