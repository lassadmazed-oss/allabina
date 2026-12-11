import { prospectGroup, type ProspectGroup } from '@/lib/prospects'
import type { FlowExit, FlowStep } from './flow'
import { FLOW_STEPS } from './flow'

/**
 * V4 (agent 4): the Partners board's rules, pure (no database): which rows a filter keeps, what the tabs and the
 * "to handle" tiles count, and where a company's file opens. `data.ts` reads the rows; tests read this file.
 */

export type FlowRow = {
  prospect_id: string | null
  prospect_ref: string | null
  supplier_id: string | null
  supplier_ref: string | null
  company_name: string
  trade: string | null
  governorate_code: string | null
  prospect_status: string | null
  supplier_status: string | null
  requested_pack: string | null
  /** the pack shown in the pitch (the live «عرض الباك», partner_prospects.offered_pack), and when */
  offered_pack: string | null
  offered_at: string | null
  owner_id: string | null
  next_step: string | null
  next_step_on: string | null
  last_contact_at: string | null
  created_at: string
  flow_n: number | null
  flow_step: FlowStep | null
  flow_exit: FlowExit | null
  waiting: 'pack_request' | 'invoice' | null
  visible: boolean
  free: boolean
  renewal_on: string | null
  /** signed up, never confirmed the e-mail */
  email_unconfirmed: boolean
  /** the CRM card's other governorates, and where the team found the company */
  coverage: string[] | null
  source: string | null
  /** an account whose e-mail is empty (owner 10/12/2026: «make the email necessary»): the team calls and writes it */
  no_email?: boolean
}

/** the board's tabs: the 5 steps, then the exits in one tab */
export const BOARD_TABS = [...FLOW_STEPS, 'exits'] as const
export type BoardTab = (typeof BOARD_TABS)[number]
export const isBoardTab = (v: string | undefined): v is BoardTab => !!v && (BOARD_TABS as readonly string[]).includes(v)

/** "to handle" filters on top of the board */
export const TODOS = ['packs', 'late', 'stale', 'noemail', 'applications'] as const
export type Todo = (typeof TODOS)[number]
export const isTodo = (v: string | undefined): v is Todo => !!v && (TODOS as readonly string[]).includes(v)

/** a next step whose day has passed, while the company is still on its way (not live, not out) */
export const isLate = (r: Pick<FlowRow, 'next_step_on' | 'flow_step' | 'flow_exit'>, today: string): boolean =>
  !!r.next_step_on && r.next_step_on < today && r.flow_exit === null && r.flow_step !== 'live'

/** the CRM list's "no contact for 7 days": a company in talks that nobody has called for a week */
export const STALE_DAYS = 7
const IN_PROGRESS: readonly string[] = ['contacted', 'meeting', 'agreed', 'invited', 'review']
export const staleBefore = (today: string): string => new Date(Date.parse(`${today}T00:00:00Z`) - STALE_DAYS * 86400000).toISOString().slice(0, 10)
export const isStale = (r: Pick<FlowRow, 'prospect_status' | 'last_contact_at'>, before: string): boolean =>
  !!r.prospect_status && IN_PROGRESS.includes(r.prospect_status) && (!r.last_contact_at || r.last_contact_at < before)

/** an account still on the board (not out) without an e-mail */
export const isNoEmail = (r: Pick<FlowRow, 'no_email' | 'supplier_id' | 'flow_exit'>): boolean => !!r.supplier_id && !!r.no_email && !r.flow_exit

export const tabOf = (r: Pick<FlowRow, 'flow_step' | 'flow_exit'>): BoardTab => (r.flow_exit ? 'exits' : (r.flow_step ?? 'candidate'))

/**
 * `trade`, `wilaya`, `owner` ('none' = nobody), `source` and `stage` (one of the CRM's 10 stages) are the CRM list's
 * filters, kept in the board's Filters sheet. A stage, like a "to handle" tile, replaces the tabs.
 */
export type BoardFilter = {
  tab: BoardTab
  todo: Todo | null
  group: ProspectGroup | null
  mine: string | null
  q: string
  trade?: string | null
  wilaya?: string | null
  owner?: string | null
  source?: string | null
  stage?: string | null
}

/** how many of the Filters sheet's filters are on (the button shows it) */
export const extraFilters = (f: Pick<BoardFilter, 'trade' | 'wilaya' | 'owner' | 'source' | 'stage'>): number =>
  [f.trade, f.wilaya, f.owner, f.source, f.stage].filter(Boolean).length

const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

/**
 * Pure: the rows a filter keeps, and the counts the tabs and the "to handle" tiles show.
 * The tab counts follow the group / mine / search filters, so a tab never promises rows it won't show.
 */
export function boardView(rows: readonly FlowRow[], f: BoardFilter, today: string) {
  const q = norm(f.q)
  const scoped = rows.filter(
    (r) =>
      (!f.group || prospectGroup(r.trade) === f.group) &&
      (!f.mine || r.owner_id === f.mine) &&
      (!f.trade || r.trade === f.trade) &&
      (!f.wilaya || r.governorate_code === f.wilaya || (r.coverage ?? []).includes(f.wilaya)) &&
      (!f.owner || (f.owner === 'none' ? !r.owner_id : r.owner_id === f.owner)) &&
      (!f.source || r.source === f.source) &&
      (!q || norm(r.company_name).includes(q) || (r.prospect_ref ?? '').toLowerCase().includes(q) || (r.supplier_ref ?? '').toLowerCase().includes(q))
  )
  const tabs = Object.fromEntries(BOARD_TABS.map((t) => [t, 0])) as Record<BoardTab, number>
  for (const r of scoped) tabs[tabOf(r)] += 1
  const before = staleBefore(today)
  const todo = {
    packs: scoped.filter((r) => r.waiting === 'pack_request').length,
    late: scoped.filter((r) => isLate(r, today)).length,
    stale: scoped.filter((r) => isStale(r, before)).length,
    noemail: scoped.filter(isNoEmail).length,
  }
  const shown = f.stage
    ? scoped.filter((r) => r.prospect_status === f.stage)
    : f.todo === 'packs'
      ? scoped.filter((r) => r.waiting === 'pack_request')
      : f.todo === 'late'
        ? scoped.filter((r) => isLate(r, today)).sort((a, b) => (a.next_step_on ?? '').localeCompare(b.next_step_on ?? ''))
        : f.todo === 'stale'
          ? scoped.filter((r) => isStale(r, before)).sort((a, b) => (a.last_contact_at ?? '').localeCompare(b.last_contact_at ?? ''))
          : f.todo === 'noemail'
            ? scoped.filter(isNoEmail)
            : scoped.filter((r) => tabOf(r) === f.tab)
  return { shown, tabs, todo }
}

/** where a company's file opens: its account when it has one, else its CRM card (same screen, two addresses) */
export const fileHref = (base: string, r: Pick<FlowRow, 'supplier_id' | 'prospect_ref'>): string =>
  r.supplier_id ? `${base}/fournisseurs/${r.supplier_id}` : `${base}/prospection/${encodeURIComponent(r.prospect_ref ?? '')}`


/**
 * The error codes «زيد شركة» can get back (lib/actions/prospects.ts addProspectAction), so the form receives these
 * messages only, not the whole error dictionary (speed, 11/12/2026: 38 KB of every page's messages went to the browser
 * with the board). tests/vitesse-agent2.test.ts checks that every code the action returns is in this list.
 */
export const ADD_PROSPECT_ERRORS = ['company_required', 'generic', 'phone_invalid', 'email_invalid'] as const

export function addProspectErrors(all: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const k of ADD_PROSPECT_ERRORS) if (k in all) out[k] = all[k]
  return out
}
