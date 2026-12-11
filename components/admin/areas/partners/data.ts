import 'server-only'
import { cache } from 'react'
import { getTrashedIds } from '@/lib/partner-trash'
import { countNewProApplications } from '@/lib/pro-queries'
import { getProspectOwners } from '@/lib/prospect-queries'
import { newestFirst } from '@/lib/prospects'
import { getPacks } from '@/lib/partner-queries'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'

/**
 * V4 (agent 4): the Partners board reads the view `v4_partner_flow` (migration 20270409090004): one row per company,
 * its CRM card and/or its account, with its step already worked out. A few hundred rows (the plan aims at 550), so the
 * board reads them once, counts the tabs and filters on the server, and renders 50.
 */

export type { FlowRow } from './board'
import type { FlowRow } from './board'

const COLUMNS =
  'prospect_id, prospect_ref, supplier_id, supplier_ref, company_name, trade, governorate_code, prospect_status, supplier_status, requested_pack, offered_pack, offered_at, owner_id, next_step, next_step_on, last_contact_at, created_at, flow_n, flow_step, flow_exit, waiting, visible, free, renewal_on, email_unconfirmed, coverage, source'

/** every company, newest first. One read per request (the board and its counters share it). */
export const getFlowRows = cache(async (): Promise<FlowRow[]> => {
  const [{ data }, { data: noMail }, trashed] = await Promise.all([
    sb().from('v4_partner_flow').select(COLUMNS).order('created_at', { ascending: false }).limit(5000),
    // the accounts without an e-mail (owner 10/12/2026: «make the email necessary»), for the «Sans e-mail» tile
    sb().from('suppliers').select('id').or('email.is.null,email.eq.').limit(5000),
    getTrashedIds(),
  ])
  const missing = new Set(((noMail ?? []) as { id: string }[]).map((s) => s.id))
  // the partners in the bin (09/12/2026, lib/partner-trash.ts) are not on the board: «المحذوفات» lists them
  const rows = ((data ?? []) as FlowRow[]).filter((r) => !r.supplier_id || !trashed.has(r.supplier_id))
  // the CRM list's order: newest first, and one imported file (same minute) in its own order, by reference
  return newestFirst(rows.map((r) => ({ ...r, ref: r.prospect_ref ?? r.supplier_ref ?? '', no_email: !!r.supplier_id && missing.has(r.supplier_id) })))
})

/** the people who may follow a card (the board's assign list and owner filter): one read per request */
export const getBoardOwners = cache(() => getProspectOwners())

/**
 * The board's reads that need no session (speed, 11/12/2026): the page starts them together with its session check;
 * they are React-cached, so the board gets these same reads (a refused session drops them). The ones that depend on
 * the viewer (his rights, «mine») are read by the board after the session, as before.
 */
export function startBoardReads(): void {
  for (const read of [getFlowRows(), getGovernorates(), countNewProApplications(), getBoardOwners(), getPacks(false)] as Promise<unknown>[]) read.catch(() => {})
}

/** the row of one company, by its account or by its CRM card */
export async function getFlowRow(by: { supplierId: string } | { prospectRef: string }): Promise<FlowRow | null> {
  const query = sb().from('v4_partner_flow').select(COLUMNS)
  const { data } = await ('supplierId' in by ? query.eq('supplier_id', by.supplierId) : query.eq('prospect_ref', by.prospectRef)).maybeSingle()
  return (data as FlowRow | null) ?? null
}

/** the logo of each account shown (partner_media.is_logo), by account id */
export async function getLogos(supplierIds: readonly string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  const ids = [...new Set(supplierIds)]
  if (ids.length === 0) return out
  const { data } = await sb().from('partner_media').select('id, supplier_id').eq('is_logo', true).in('supplier_id', ids)
  for (const m of (data ?? []) as { id: string; supplier_id: string }[]) out.set(m.supplier_id, m.id)
  return out
}

/** the team members who may follow a company, by id (for the owner column) */
export async function getOwnerNames(ids: readonly string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  const unique = [...new Set(ids.filter(Boolean))]
  if (unique.length === 0) return out
  const { data } = await sb().from('users').select('id, full_name').in('id', unique)
  for (const u of (data ?? []) as { id: string; full_name: string | null }[]) out.set(u.id, u.full_name ?? '')
  return out
}

