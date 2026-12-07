import 'server-only'
import { sb } from '@/lib/supabase'
import { RFQ_RESPONSE_KINDS, type RfqMessage, type RfqResponseKind } from '@/lib/supplier-rfq'

export type AdminRfqSupplierState = {
  supplier_id: string
  response_kind: RfqResponseKind
  response_note: string | null
  supply_mode: 'supply_only' | 'supply_install' | null
  responded_at: string | null
  messages: RfqMessage[]
  alternatives: { request_item_id: string; alternative_text: string }[]
}

/** ردود المستشارين (عرض · تفاصيل · بديل · اعتذار) ورسائلهم على مطلب شراء — لصفحة الإدارة وحدها */
export async function getRfqResponsesForAdmin(requestId: string): Promise<Map<string, AdminRfqSupplierState>> {
  const [{ data: prs }, { data: msgs }, { data: quoteItems }] = await Promise.all([
    sb().from('purchase_request_suppliers').select('supplier_id, response_kind, response_note, supply_mode, responded_at').eq('request_id', requestId),
    sb().from('rfq_messages').select('id, request_id, supplier_id, sender_kind, body, created_at').eq('request_id', requestId).order('created_at'),
    sb().from('supplier_quotes').select('supplier_id, supplier_quote_items(request_item_id, alternative_text)').eq('request_id', requestId),
  ])
  const msgBySup = new Map<string, RfqMessage[]>()
  for (const m of (msgs ?? []) as RfqMessage[]) {
    msgBySup.set(m.supplier_id, [...(msgBySup.get(m.supplier_id) ?? []), m])
  }
  const altBySup = new Map<string, { request_item_id: string; alternative_text: string }[]>()
  for (const q of (quoteItems ?? []) as unknown as { supplier_id: string; supplier_quote_items: { request_item_id: string; alternative_text: string | null }[] }[]) {
    const alts = q.supplier_quote_items.filter((x): x is { request_item_id: string; alternative_text: string } => !!x.alternative_text)
    if (alts.length > 0) altBySup.set(q.supplier_id, alts)
  }
  const out = new Map<string, AdminRfqSupplierState>()
  for (const r of (prs ?? []) as { supplier_id: string; response_kind: string; response_note: string | null; supply_mode: string | null; responded_at: string | null }[]) {
    out.set(r.supplier_id, {
      supplier_id: r.supplier_id,
      response_kind: ((RFQ_RESPONSE_KINDS as readonly string[]).includes(r.response_kind) ? r.response_kind : 'pending') as RfqResponseKind,
      response_note: r.response_note,
      supply_mode: r.supply_mode === 'supply_install' ? 'supply_install' : r.supply_mode === 'supply_only' ? 'supply_only' : null,
      responded_at: r.responded_at,
      messages: msgBySup.get(r.supplier_id) ?? [],
      alternatives: altBySup.get(r.supplier_id) ?? [],
    })
  }
  return out
}
