import 'server-only'
import { started } from '@/lib/early-read'
import { getPartnerActivity } from '@/lib/mission-queries'
import { getReferrer } from '@/lib/opening-queries'
import { countLeads, getPacks, getPartnerBranches, getSubscriptions } from '@/lib/partner-queries'
import { getDuplicateCandidates, getLinkedPartner, getProspectBranches, getProspectByRef, getProspectBySupplier, getProspectContacts, getProspectOwners, type Prospect } from '@/lib/prospect-queries'
import { prospectHasBranches } from '@/lib/prospects'
import { getGovernorates } from '@/lib/queries'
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
  /** «شريك اللَّبنة» (24/12/2026): مثبّت في الفوق */
  pinned_at?: string | null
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

/**
 * The account of a CRM card, read by the card's ref in one go (speed, 11/12/2026): before, the card first, then the
 * account by the card's supplier_id. Same row: partner_prospects.supplier_id → suppliers.id (the card's other link to
 * suppliers, referred_by, is not this one, hence the named key). The embedded card is dropped: the file gets `*` as before.
 */
async function accountByCardRef(ref: string): Promise<Account | null> {
  const { data } = await sb().from('suppliers').select('*, card:partner_prospects!partner_prospects_supplier_id_fkey!inner(ref)').eq('card.ref', ref).maybeSingle()
  if (!data) return null
  const { card: _card, ...account } = data as Record<string, unknown>
  return account as Account
}

export async function getPartnerFile(by: { supplierId: string } | { prospectRef: string }): Promise<PartnerFileData | null> {
  return loadPartnerFile(by).file
}

/**
 * Every read of the partner file, started at once (speed, 11/12/2026, «routing is super slow»). The page calls this
 * BEFORE `await requireStaff(...)` and hands it to <PartnerFile>: these reads need only the address (no session, no
 * rights, nothing written), and each one waits only for what it really needs:
 * - the card, the account and the flow row together (before: card → account, or account → card ref → card);
 * - the account's reads by the account id (known from the address, or from the account read by the card's ref);
 * - the card's reads as soon as the card is there;
 * - the lists that need nothing (regions, packs, the people who may follow a card) right away.
 * Same data as before; what the page shows is decided in PartnerFile, after the session check, as before. The
 * invoices are not here: they depend on the viewer's rights, so PartnerFile reads them after the session.
 */
export function loadPartnerFile(by: { supplierId: string } | { prospectRef: string }) {
  const fromAccount = 'supplierId' in by
  const account = started(fromAccount ? accountById(by.supplierId) : accountByCardRef(by.prospectRef))
  const prospect = started(fromAccount ? getProspectBySupplier(by.supplierId) : getProspectByRef(by.prospectRef))
  const flow = started(getFlowRow(by))
  const file = started(
    Promise.all([prospect, account, flow]).then(([p, a, f]): PartnerFileData | null => {
      if (fromAccount) return a ? { account: a, prospect: p, flow: f } : null
      return p ? { prospect: p, account: a, flow: f } : null
    }),
  )
  /** the account id: from the address, or the account found by the card (none: no account) */
  const accountId: Promise<string | null> = fromAccount ? Promise.resolve(by.supplierId) : account.then((a) => a?.id ?? null)
  const byAccount = <T,>(read: (id: string) => Promise<T>, none: T): Promise<T> => started(accountId.then((id) => (id ? read(id) : none)))
  const byCard = <T,>(read: (p: Prospect) => Promise<T>, none: T): Promise<T> => started(prospect.then((p) => (p ? read(p) : none)))
  return {
    file,
    accountId,
    governorates: started(getGovernorates()),
    packs: started(getPacks(false)),
    // the people who may follow a card: a few small reads, started at once (PartnerFile uses them only when there is a
    // card, as before). The duplicates read every company: from a card's address the card is there (else: not found),
    // so they start at once; from an account's address only once its card is found.
    owners: started(getProspectOwners()),
    candidates: started(fromAccount ? prospect.then((p) => (p ? getDuplicateCandidates() : [])) : getDuplicateCandidates()),
    contacts: byCard((p) => getProspectContacts(p.id), []),
    referrer: byCard((p) => (p.referred_by ? getReferrer(p.referred_by) : Promise.resolve(null)), null),
    prospectBranches: byCard((p) => (prospectHasBranches(p.trade) ? getProspectBranches(p.id) : Promise.resolve([])), []),
    linked: byAccount(getLinkedPartner, null),
    activity: byAccount((id) => getPartnerActivity([id]), null),
    leads: byAccount(countLeads, null),
    branches: byAccount(getPartnerBranches, []),
    subs: byAccount(getSubscriptions, []),
    products: byAccount(countProducts, 0),
  }
}

export type PartnerFileLoad = ReturnType<typeof loadPartnerFile>

/** how many catalogue materials the account sells (the file shows the number; the list opens in "more") */
export async function countProducts(supplierId: string): Promise<number> {
  const { count } = await sb().from('supplier_products').select('id', { count: 'exact', head: true }).eq('supplier_id', supplierId)
  return count ?? 0
}
