import 'server-only'
import { getProspectByRef, type Prospect } from '@/lib/prospect-queries'
import { sb } from '@/lib/supabase'
import { getFlowRow, type FlowRow } from './data'

/**
 * V4 (agent 4), screen 2: one company, whichever address opened it. From an account, its CRM card if it has one;
 * from a card, its account if it has one. Plus its row of the flow view (step, waiting, renewal), same as the board.
 */

/** the account's columns the file uses (the old page read `*`) */
export type Account = Record<string, unknown> & {
  id: string
  ref: string
  company_name: string
  status: string
  trade: string | null
  user_id: string | null
  email_confirmed_at: string | null
  coordinates_verified_at: string | null
  requested_pack: string | null
  requested_period: string | null
  rejection_reason: string | null
  rejected_at: string | null
  governorate_code: string | null
  lat: number | string | null
  lng: number | string | null
}

export type PartnerFileData = { prospect: Prospect | null; account: Account | null; flow: FlowRow | null }

async function accountById(id: string): Promise<Account | null> {
  const { data } = await sb().from('suppliers').select('*').eq('id', id).maybeSingle()
  return (data as Account | null) ?? null
}

export async function getPartnerFile(by: { supplierId: string } | { prospectRef: string }): Promise<PartnerFileData | null> {
  if ('supplierId' in by) {
    const [account, card, flow] = await Promise.all([
      accountById(by.supplierId),
      sb().from('partner_prospects').select('ref').eq('supplier_id', by.supplierId).limit(1).maybeSingle(),
      getFlowRow({ supplierId: by.supplierId }),
    ])
    if (!account) return null
    const ref = (card.data as { ref: string } | null)?.ref
    return { account, prospect: ref ? await getProspectByRef(ref) : null, flow }
  }
  const [prospect, flow] = await Promise.all([getProspectByRef(by.prospectRef), getFlowRow({ prospectRef: by.prospectRef })])
  if (!prospect) return null
  return { prospect, account: prospect.supplier_id ? await accountById(prospect.supplier_id) : null, flow }
}

/** how many catalogue materials the account sells (the file shows the number; the list opens in "more") */
export async function countProducts(supplierId: string): Promise<number> {
  const { count } = await sb().from('supplier_products').select('id', { count: 'exact', head: true }).eq('supplier_id', supplierId)
  return count ?? 0
}
