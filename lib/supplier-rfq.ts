import 'server-only'
import { orderTotals, type TaxMode } from '@/lib/calc'
import { lineMaterial } from '@/lib/need-lines'
import { sb } from '@/lib/supabase'

/**
 * ما يراه المزوّد من الشراءات — كرّاس الشروط §2.3 و§10.3.
 *
 * طلب السعر هو مطلب الشراء الذي استُشير فيه، بعد إرساله. والقاعدة التي لا
 * تُكسر: كلّ قراءة هنا تمرّ بمعرّف المزوّد صاحب الجلسة. وما لا يخصّه لا
 * يُقرأ أصلاً: لا اسم المشروع ولا مرجعه (قد يحمل اسم حريف)، لا الميزانية
 * ولا الكلفة التقديرية، لا من استُشير غيره، ولا عروضهم.
 */

/** حالات المطلب التي يراها المزوّد المستشار. المسودّة لا تُرى. */
export const RFQ_VISIBLE = ['submitted', 'validated', 'ordered', 'refused', 'cancelled'] as const
/** ما دام المطلب في إحداهما، العرض يُرسَل ويُعدَّل */
export const RFQ_OPEN = ['submitted', 'validated'] as const
export const isRfqOpen = (status: string): boolean => (RFQ_OPEN as readonly string[]).includes(status)

export type RfqLine = {
  id: string
  ref: string
  status: string
  needed_by: string | null
  submitted_at: string | null
  governorate_code: string | null
  items: number
  quote: { id: string; ref: string; status: string; total: number; submitted_at: string } | null
}

type RequestJoin = {
  id: string
  ref: string
  status: string
  needed_by: string | null
  submitted_at: string | null
  projects: { governorate_code: string | null } | null
  purchase_request_items: { id: string; quantity: number }[]
}

const millimes = (n: number): number => Math.round(Number(n) * 1000)

/** مجموع عرض: كمّية كلّ سطر × سعره (بالأداء)، مقرَّباً للملّيم سطراً سطراً */
export function quoteTotal(items: readonly { id: string; quantity: number }[], prices: ReadonlyMap<string, number>): { total: number; covered: number } {
  let total = 0
  let covered = 0
  for (const item of items) {
    const price = prices.get(item.id)
    if (price === undefined) continue
    covered++
    total += Math.round((millimes(item.quantity) * millimes(price)) / 1000)
  }
  return { total: total / 1000, covered }
}

export async function getRfqsFor(supplierId: string): Promise<RfqLine[]> {
  const [{ data: consulted }, { data: quoteData }] = await Promise.all([
    sb()
      .from('purchase_request_suppliers')
      .select('purchase_requests(id, ref, status, needed_by, submitted_at, projects(governorate_code), purchase_request_items(id, quantity))')
      .eq('supplier_id', supplierId),
    sb().from('supplier_quotes').select('id, ref, request_id, status, submitted_at, supplier_quote_items(request_item_id, unit_price)').eq('supplier_id', supplierId),
  ])
  const quotes = (quoteData ?? []) as unknown as {
    id: string
    ref: string
    request_id: string
    status: string
    submitted_at: string
    supplier_quote_items: { request_item_id: string; unit_price: number }[]
  }[]

  return ((consulted ?? []) as unknown as { purchase_requests: RequestJoin | null }[])
    .map((row) => row.purchase_requests)
    .filter((r): r is RequestJoin => !!r && (RFQ_VISIBLE as readonly string[]).includes(r.status))
    .map((r) => {
      const quote = quotes.find((q) => q.request_id === r.id) ?? null
      const prices = new Map((quote?.supplier_quote_items ?? []).map((i) => [i.request_item_id, Number(i.unit_price)]))
      return {
        id: r.id,
        ref: r.ref,
        status: r.status,
        needed_by: r.needed_by,
        submitted_at: r.submitted_at,
        governorate_code: r.projects?.governorate_code ?? null,
        items: r.purchase_request_items.length,
        quote: quote ? { id: quote.id, ref: quote.ref, status: quote.status, submitted_at: quote.submitted_at, total: quoteTotal(r.purchase_request_items, prices).total } : null,
      }
    })
    .sort((a, b) => (b.submitted_at ?? '').localeCompare(a.submitted_at ?? ''))
}

export const RFQ_RESPONSE_KINDS = ['pending', 'quote', 'details', 'alternative', 'declined'] as const
export type RfqResponseKind = (typeof RFQ_RESPONSE_KINDS)[number]

export type RfqMessage = { id: string; request_id: string; supplier_id: string; sender_kind: 'supplier' | 'team'; body: string; created_at: string }

export type RfqDetail = {
  request: { id: string; ref: string; status: string; needed_by: string | null; submitted_at: string | null; governorate_code: string | null; lot: { name_ar: string; name_fr: string } | null }
  items: { id: string; quantity: number; unit_code: string; material: { ref: string; name_ar: string; name_fr: string } }[]
  response: { kind: RfqResponseKind; note: string | null; supply_mode: 'supply_only' | 'supply_install' | null; responded_at: string | null }
  messages: RfqMessage[]
  quote: {
    id: string
    ref: string
    status: string
    response_kind: 'quote' | 'alternative'
    supply_mode: 'supply_only' | 'supply_install'
    delivery_days: number | null
    valid_until: string | null
    payment_terms: string | null
    note: string | null
    submitted_at: string
    prices: Map<string, number>
    alternatives: Map<string, string>
  } | null
}

/** طلب سعرٍ واحد كما يراه المزوّد. غير المستشار فيه ← null («غير موجود»). */
export async function getRfq(supplierId: string, requestId: string): Promise<RfqDetail | null> {
  const { data: consulted } = await sb()
    .from('purchase_request_suppliers')
    .select('request_id, response_kind, response_note, supply_mode, responded_at')
    .eq('request_id', requestId)
    .eq('supplier_id', supplierId)
    .maybeSingle()
  if (!consulted) return null

  const [{ data: request }, { data: itemData }, { data: quote }, { data: msgData }] = await Promise.all([
    sb().from('purchase_requests').select('id, ref, status, needed_by, submitted_at, projects(governorate_code), work_categories(name_ar, name_fr)').eq('id', requestId).maybeSingle(),
    sb().from('purchase_request_items').select('id, quantity, unit_code, label, materials(ref, name_ar, name_fr)').eq('request_id', requestId).order('created_at'),
    sb()
      .from('supplier_quotes')
      .select('id, ref, status, response_kind, supply_mode, delivery_days, valid_until, payment_terms, note, submitted_at, supplier_quote_items(request_item_id, unit_price, alternative_text)')
      .eq('request_id', requestId)
      .eq('supplier_id', supplierId)
      .maybeSingle(),
    sb().from('rfq_messages').select('id, request_id, supplier_id, sender_kind, body, created_at').eq('request_id', requestId).eq('supplier_id', supplierId).order('created_at'),
  ])
  if (!request || !(RFQ_VISIBLE as readonly string[]).includes(request.status as string)) return null

  const q = quote as unknown as (Omit<NonNullable<RfqDetail['quote']>, 'prices' | 'alternatives'> & { supplier_quote_items: { request_item_id: string; unit_price: number; alternative_text: string | null }[] }) | null
  const alternatives = new Map<string, string>()
  for (const row of q?.supplier_quote_items ?? []) {
    if (row.alternative_text) alternatives.set(row.request_item_id, row.alternative_text)
  }
  const c = consulted as { response_kind?: string; response_note?: string | null; supply_mode?: string | null; responded_at?: string | null }
  return {
    request: {
      id: request.id as string,
      ref: request.ref as string,
      status: request.status as string,
      needed_by: request.needed_by as string | null,
      submitted_at: request.submitted_at as string | null,
      governorate_code: (request.projects as unknown as { governorate_code: string | null } | null)?.governorate_code ?? null,
      lot: request.work_categories as unknown as { name_ar: string; name_fr: string } | null,
    },
    // السطر المكتوب باليد (طلب الشيف، 11/12/2026) بلا سلعة: ياخذ اسمو
    items: ((itemData ?? []) as unknown as { id: string; quantity: number; unit_code: string; label: string | null; materials: { ref: string; name_ar: string; name_fr: string } | null }[]).map((i) => ({
      id: i.id,
      quantity: Number(i.quantity),
      unit_code: i.unit_code,
      material: lineMaterial(i.materials, i.label),
    })),
    response: {
      kind: ((RFQ_RESPONSE_KINDS as readonly string[]).includes(c.response_kind ?? '') ? c.response_kind : 'pending') as RfqResponseKind,
      note: c.response_note ?? null,
      supply_mode: c.supply_mode === 'supply_install' ? 'supply_install' : c.supply_mode === 'supply_only' ? 'supply_only' : null,
      responded_at: c.responded_at ?? null,
    },
    messages: (msgData ?? []) as RfqMessage[],
    quote: q
      ? {
          id: q.id,
          ref: q.ref,
          status: q.status,
          response_kind: q.response_kind === 'alternative' ? 'alternative' : 'quote',
          supply_mode: q.supply_mode === 'supply_install' ? 'supply_install' : 'supply_only',
          delivery_days: q.delivery_days,
          valid_until: q.valid_until,
          payment_terms: q.payment_terms,
          note: q.note,
          submitted_at: q.submitted_at,
          prices: new Map(q.supplier_quote_items.map((i) => [i.request_item_id, Number(i.unit_price)])),
          alternatives,
        }
      : null,
  }
}

// ───────────────────────────────────────────────── طلبياته

export type SupplierOrderLine = { id: string; ref: string; status: string; sent_at: string | null; expected_date: string | null; total_ttc: number }

/** طلبياته المرسَلة إليه. المسودّة شأن داخلي لا يراه. */
export async function getOrdersFor(supplierId: string): Promise<SupplierOrderLine[]> {
  const { data } = await sb()
    .from('purchase_order_overview')
    .select('id, ref, status, sent_at, expected_date, total_ttc')
    .eq('supplier_id', supplierId)
    .neq('status', 'draft')
    .order('sent_at', { ascending: false })
  return ((data ?? []) as SupplierOrderLine[]).map((o) => ({ ...o, total_ttc: Number(o.total_ttc) }))
}

export type SupplierOrder = {
  order: { id: string; ref: string; status: string; sent_at: string | null; expected_date: string | null; payment_terms: string | null; notes: string | null; governorate_code: string | null }
  items: { id: string; unit_code: string; quantity: number; unit_price: number; received: number; material: { ref: string; name_ar: string; name_fr: string } }[]
  totals: ReturnType<typeof orderTotals>
}

export async function getSupplierOrder(supplierId: string, orderId: string): Promise<SupplierOrder | null> {
  const { data: order } = await sb()
    .from('purchase_orders')
    .select('id, ref, status, sent_at, expected_date, payment_terms, notes, tax_mode, vat_rate, projects(governorate_code)')
    .eq('id', orderId)
    .eq('supplier_id', supplierId)
    .neq('status', 'draft')
    .maybeSingle()
  if (!order) return null

  const [{ data: itemData }, { data: deliveryData }] = await Promise.all([
    sb().from('purchase_order_items').select('id, unit_code, quantity, unit_price, label, materials(ref, name_ar, name_fr)').eq('order_id', orderId).order('created_at'),
    sb().from('deliveries').select('delivery_items(order_item_id, quantity)').eq('order_id', orderId),
  ])
  const received = new Map<string, number>()
  for (const d of (deliveryData ?? []) as unknown as { delivery_items: { order_item_id: string; quantity: number }[] }[]) {
    for (const line of d.delivery_items) received.set(line.order_item_id, (received.get(line.order_item_id) ?? 0) + millimes(line.quantity))
  }
  const items = ((itemData ?? []) as unknown as { id: string; unit_code: string; quantity: number; unit_price: number; label: string | null; materials: { ref: string; name_ar: string; name_fr: string } | null }[]).map((i) => ({
    id: i.id,
    unit_code: i.unit_code,
    quantity: Number(i.quantity),
    unit_price: Number(i.unit_price),
    received: (received.get(i.id) ?? 0) / 1000,
    material: lineMaterial(i.materials, i.label),
  }))

  return {
    order: {
      id: order.id as string,
      ref: order.ref as string,
      status: order.status as string,
      sent_at: order.sent_at as string | null,
      expected_date: order.expected_date as string | null,
      payment_terms: order.payment_terms as string | null,
      notes: order.notes as string | null,
      governorate_code: (order.projects as unknown as { governorate_code: string | null } | null)?.governorate_code ?? null,
    },
    items,
    totals: orderTotals(items, { tax_mode: order.tax_mode as TaxMode, vat_rate: Number(order.vat_rate) }),
  }
}

/** طلبات أسعار مفتوحة لم يُجب عنها بعد — رقم القائمة */
export async function countRfqsAwaiting(supplierId: string): Promise<number> {
  const rfqs = await getRfqsFor(supplierId)
  return rfqs.filter((r) => isRfqOpen(r.status) && !r.quote).length
}
