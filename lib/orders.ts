import 'server-only'
import { orderTotals, type TaxMode } from '@/lib/calc'
import { lineMaterial } from '@/lib/need-lines'
import { sb } from '@/lib/supabase'

/** قراءة طلبية كاملة — نفسها لصفحة الطلبية ولنسختها المطبوعة */

export type OrderItem = {
  id: string
  /** فارغ = سطر مكتوب باليد (من طلب الشيف، 11/12/2026): اسمو في `materials` من `label` */
  material_id: string | null
  unit_code: string
  quantity: number
  unit_price: number
  price_ref_id: string | null
  materials: { ref: string; name_ar: string; name_fr: string } | null
  received: number
  invoiced: number
}

export type Payment = {
  id: string
  paid_on: string
  amount: number
  method: string
  reference: string | null
  cancelled_at: string | null
  cancel_reason: string | null
  /** من عهدة شكون (الشراءات 3ب-1): فارغ = خلاص المكتب */
  float_user?: { full_name: string } | null
}

export type Invoice = {
  id: string
  supplier_invoice_no: string
  invoice_date: string
  due_date: string | null
  amount_ht: number | null
  amount_ttc: number
  note: string | null
  payments: Payment[]
  paid: number
}

export type Delivery = {
  id: string
  ref: string
  received_on: string
  delivery_note_no: string | null
  note: string | null
  receiver: { full_name: string } | null
  delivery_items: { order_item_id: string; quantity: number }[]
}

export type LoadedOrder = {
  order: {
    id: string
    ref: string
    request_id: string | null
    project_id: string
    work_category_id: string | null
    supplier_id: string
    tax_mode: TaxMode
    vat_rate: number
    expected_date: string | null
    payment_terms: string | null
    notes: string | null
    status: string
    created_at: string
    sent_at: string | null
    /** القطعة 3أ (11/12/2026): كيفاش تتخلّص وكيفاش تجي — فارغين للطلبيات القديمة */
    payment_way: string | null
    traite_due: string | null
    collect_mode: string | null
    creator: { full_name: string } | null
  }
  supplier: { company_name: string; ref: string; tax_id: string | null; address: string | null; phone: string | null }
  project: { id: string; ref: string; name: string; address: string | null; governorates: { name_ar: string; name_fr: string } | null }
  request: { id: string; ref: string } | null
  items: OrderItem[]
  deliveries: Delivery[]
  invoices: Invoice[]
  totals: ReturnType<typeof orderTotals>
}

const sumMillimes = (values: number[]): number => values.reduce((s, v) => s + Math.round(Number(v) * 1000), 0) / 1000

export async function loadOrder(id: string): Promise<LoadedOrder | null> {
  // السرعة (11/12/2026، Agent 1): الطلبية وسطورها وتسليماتها وفواتيرها في رحلة وحدة — كلّهم بالمعرّف، والطلبية ما
  // تزيد للباقي شيء. كي الطلبية ما توجدش: null كيما قبل، والباقي يتلغى
  const [{ data: order }, { data: itemData }, { data: deliveryData }, { data: invoiceData }] = await Promise.all([
    sb()
      .from('purchase_orders')
      .select(
        '*, creator:users!purchase_orders_created_by_fkey(full_name), suppliers(company_name, ref, tax_id, address, phone), projects(id, ref, name, address, governorates(name_ar, name_fr)), purchase_requests(id, ref)'
      )
      .eq('id', id)
      .maybeSingle(),
    sb()
      .from('purchase_order_items')
      .select('id, material_id, label, unit_code, quantity, unit_price, price_ref_id, materials(ref, name_ar, name_fr)')
      .eq('order_id', id)
      .order('created_at'),
    sb()
      .from('deliveries')
      .select('id, ref, received_on, delivery_note_no, note, receiver:users!deliveries_received_by_fkey(full_name), delivery_items(order_item_id, quantity)')
      .eq('order_id', id)
      .order('created_at'),
    sb()
      .from('invoices')
      .select(
        'id, supplier_invoice_no, invoice_date, due_date, amount_ht, amount_ttc, note, invoice_items(order_item_id, quantity), payments(id, paid_on, amount, method, reference, cancelled_at, cancel_reason, float_user:users!payments_float_user_id_fkey(full_name))'
      )
      .eq('order_id', id)
      .order('created_at'),
  ])
  if (!order) return null

  const deliveries = (deliveryData ?? []) as unknown as Delivery[]
  type RawInvoice = Omit<Invoice, 'paid'> & { invoice_items: { order_item_id: string; quantity: number }[] }
  const rawInvoices = (invoiceData ?? []) as unknown as RawInvoice[]

  const items = ((itemData ?? []) as unknown as (Omit<OrderItem, 'received' | 'invoiced'> & { label: string | null })[]).map(({ label, ...i }) => ({
    ...i,
    materials: lineMaterial(i.materials, label),
    quantity: Number(i.quantity),
    unit_price: Number(i.unit_price),
    received: sumMillimes(deliveries.flatMap((d) => d.delivery_items.filter((x) => x.order_item_id === i.id).map((x) => x.quantity))),
    invoiced: sumMillimes(rawInvoices.flatMap((v) => v.invoice_items.filter((x) => x.order_item_id === i.id).map((x) => x.quantity))),
  }))

  const invoices: Invoice[] = rawInvoices.map((v) => ({
    ...v,
    amount_ttc: Number(v.amount_ttc),
    amount_ht: v.amount_ht === null ? null : Number(v.amount_ht),
    payments: [...v.payments].sort((a, b) => a.paid_on.localeCompare(b.paid_on)).map((p) => ({ ...p, amount: Number(p.amount) })),
    paid: sumMillimes(v.payments.filter((p) => !p.cancelled_at).map((p) => p.amount)),
  }))

  const params = { tax_mode: order.tax_mode as TaxMode, vat_rate: Number(order.vat_rate) }
  return {
    order: { ...(order as unknown as LoadedOrder['order']), ...params },
    supplier: order.suppliers as unknown as LoadedOrder['supplier'],
    project: order.projects as unknown as LoadedOrder['project'],
    request: order.purchase_requests as unknown as LoadedOrder['request'],
    items,
    deliveries,
    invoices,
    totals: orderTotals(items, params),
  }
}
