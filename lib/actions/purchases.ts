'use server'

import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { canMoveOrder, canMoveRequest } from '@/lib/budget'
import { isRate } from '@/lib/estimate-rules'
import { parseDecimal } from '@/lib/format'
import { isUuid, opt, str, withFlash } from '@/lib/form'
import { dbFlash } from '@/lib/db-flash'
import { priceRequestItems } from '@/lib/gestion'
import { toLocale } from '@/lib/i18n'
import { isTaxMode } from '@/lib/prices'
import { partnerSpaceOf } from '@/lib/partners'
import { notifyUser } from '@/lib/notify-user'
import { sb } from '@/lib/supabase'

/**
 * الشراءات — كرّاس الشروط §8.1 و§8.2.
 *
 * الدورة: مطلب شراء ← فحص الميزانية ← مقارنة العروض ← مصادقة ← طلبية ←
 * استلام ← فاتورة ← دفع. من يُعدّ المطلب لا يصادق عليه بصلاحية الإعداد،
 * والطلبية المرسَلة لا تُعدَّل: القاعدة ترفض، والفحص هنا يسبقها برسالة.
 */

const MAX = 100_000_000
const DATE = /^\d{4}-\d{2}-\d{2}$/

const requestPage = (locale: string, id: string) => `/${locale}/admin/achats/${id}`
const orderPage = (locale: string, id: string) => `/${locale}/admin/commandes/${id}`

const dateOrNull = (form: FormData, key: string): string | null | 'bad' => {
  const v = str(form, key)
  if (!v) return null
  return DATE.test(v) ? v : 'bad'
}

type Request = { id: string; status: string; project_id: string }

async function requestOf(id: string): Promise<Request | null> {
  if (!isUuid(id)) return null
  const { data } = await sb().from('purchase_requests').select('id, status, project_id').eq('id', id).maybeSingle()
  return data as Request | null
}

type Order = { id: string; status: string; project_id: string }

async function orderOf(id: string): Promise<Order | null> {
  if (!isUuid(id)) return null
  const { data } = await sb().from('purchase_orders').select('id, status, project_id').eq('id', id).maybeSingle()
  return data as Order | null
}

// ───────────────────────────────────────────────── مطلب الشراء (§8.1)

export async function createRequestAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'purchases.request')
  const projectId = str(form, 'project_id')
  // من بطاقة الشريك في الـCRM (25/11/2026): الرجوع للبطاقة كي فمّا غلطة
  const fromCard = str(form, 'back')
  const back = fromCard.startsWith(`/${locale}/admin/prospection/PRS-`) && fromCard.length < 60 ? fromCard : isUuid(projectId) ? `/${locale}/admin/projets/${projectId}?tab=chantier#achats` : `/${locale}/admin/achats`

  const lotId = str(form, 'work_category_id')
  const reason = str(form, 'reason')
  const neededBy = dateOrNull(form, 'needed_by')
  if (!isUuid(projectId)) redirect(withFlash(back, 'err', 'project_required'))
  if (reason.length < 3) redirect(withFlash(back, 'err', 'reason_required'))
  if (neededBy === 'bad') redirect(withFlash(back, 'err', 'date_bad'))

  const { data: project } = await sb().from('projects').select('id, status').eq('id', projectId).maybeSingle()
  if (!project || project.status === 'archived') redirect(withFlash(back, 'err', 'project_required'))

  const { data, error } = await sb()
    .from('purchase_requests')
    .insert({
      project_id: projectId,
      work_category_id: isUuid(lotId) ? lotId : null,
      needed_by: neededBy,
      reason: reason.slice(0, 500),
      created_by: actor.userId,
    })
    .select('id, ref')
    .single()
  if (error || !data) redirect(withFlash(back, 'err', dbFlash('purchases', error)))

  // «اطلب منو سعر» من بطاقة الشريك: المزوّد مستشار من الأوّل (مقبول، فضاء مزوّد) — الفريق يزيد الموادّ ويبعث
  const supplierId = str(form, 'supplier_id')
  let consulted: string | null = null
  if (isUuid(supplierId)) {
    const { data: supplier } = await sb().from('suppliers').select('id, ref, trade, status').eq('id', supplierId).maybeSingle()
    if (supplier && supplier.status === 'active' && partnerSpaceOf(supplier.trade as string | null) === 'supplier') {
      await sb().from('purchase_request_suppliers').insert({ request_id: data.id, supplier_id: supplier.id })
      consulted = supplier.ref as string
    }
  }

  await audit(actor, 'purchase.request_create', 'purchase_request', data.id, { after: { ref: data.ref, project_id: projectId, supplier: consulted } })
  redirect(withFlash(requestPage(locale, data.id), 'ok', 'request_created'))
}

export async function addRequestItemAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireStaff(locale, 'purchases.request')
  const request = await requestOf(str(form, 'request_id'))
  if (!request) redirect(withFlash(`/${locale}/admin/achats`, 'err', 'not_found'))
  const page = requestPage(locale, request.id)
  if (request.status !== 'draft') redirect(withFlash(page, 'err', 'request_locked'))

  // المرجع كامل بنوعو (MAT-00012-D12 «حديد Ø12»): النوع سطر وحدو في الكاتالوج — كان يتقصّ ويتسجّل الأب (جولة الفلوس 09/12)
  const ref = str(form, 'material_pick').match(/MAT-\d{3,}(?:-[A-Z0-9]+)?/i)?.[0]?.toUpperCase()
  if (!ref) redirect(withFlash(page, 'err', 'material_required'))
  const { data: material } = await sb().from('materials').select('id, unit_code').eq('ref', ref).eq('status', 'validated').maybeSingle()
  if (!material) redirect(withFlash(page, 'err', 'material_required'))

  const quantity = parseDecimal(str(form, 'quantity'))
  if (quantity === null || quantity <= 0 || quantity > MAX) redirect(withFlash(page, 'err', 'quantity_invalid'))

  const unit = str(form, 'unit') || material.unit_code
  const { data: unitOk } = await sb().rpc('price_unit_ok', { p_material: material.id, p_unit: unit })
  if (!unitOk) redirect(withFlash(page, 'err', 'unit_incompatible'))

  const { error } = await sb()
    .from('purchase_request_items')
    .insert({ request_id: request.id, material_id: material.id, unit_code: unit, quantity, note: opt(form, 'note') })
  if (error) redirect(withFlash(page, 'err', error.message.includes('locked') ? 'request_locked' : dbFlash('purchases', error)))

  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'saved'))
}

export async function deleteRequestItemAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireStaff(locale, 'purchases.request')
  const request = await requestOf(str(form, 'request_id'))
  if (!request) redirect(withFlash(`/${locale}/admin/achats`, 'err', 'not_found'))
  const page = requestPage(locale, request.id)
  if (request.status !== 'draft') redirect(withFlash(page, 'err', 'request_locked'))

  const rowId = str(form, 'row_id')
  if (!isUuid(rowId)) redirect(withFlash(page, 'err', 'not_found'))
  const { error } = await sb().from('purchase_request_items').delete().eq('id', rowId).eq('request_id', request.id)
  if (error) redirect(withFlash(page, 'err', dbFlash('purchases', error)))

  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'removed'))
}

/** «Fournisseurs consultés» — القائمة كاملة في كلّ حفظ */
export async function setRequestSuppliersAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireStaff(locale, 'purchases.request')
  const request = await requestOf(str(form, 'request_id'))
  if (!request) redirect(withFlash(`/${locale}/admin/achats`, 'err', 'not_found'))
  const page = requestPage(locale, request.id)
  if (request.status !== 'draft') redirect(withFlash(page, 'err', 'request_locked'))

  const picked = [...new Set(form.getAll('suppliers').map((v) => String(v)))].filter(isUuid)
  const { error: clearError } = await sb().from('purchase_request_suppliers').delete().eq('request_id', request.id)
  if (clearError) redirect(withFlash(page, 'err', dbFlash('purchases', clearError)))
  if (picked.length) {
    const { error } = await sb()
      .from('purchase_request_suppliers')
      .insert(picked.map((supplier_id) => ({ request_id: request.id, supplier_id })))
    if (error) redirect(withFlash(page, 'err', dbFlash('purchases', error)))
  }

  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'saved'))
}

/** توجيه طلب تسعيرة مفتوح (submitted/validated) لمزوّد بديل كي يعتذر مزوّد ولّا نحتاجو عروض أخرى */
export async function addAlternativeSupplierAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'purchases.request')
  const request = await requestOf(str(form, 'request_id'))
  if (!request) redirect(withFlash(`/${locale}/admin/achats`, 'err', 'not_found'))
  const page = requestPage(locale, request.id)
  if (!['submitted', 'validated'].includes(request.status)) redirect(withFlash(page, 'err', 'request_locked'))

  const supplierId = str(form, 'supplier_id')
  if (!isUuid(supplierId)) redirect(withFlash(page, 'err', 'supplier_required'))
  const { data: sup } = await sb().from('suppliers').select('id, ref, status').eq('id', supplierId).maybeSingle()
  if (!sup || sup.status !== 'active') redirect(withFlash(page, 'err', 'supplier_inactive'))

  const { data: exists } = await sb().from('purchase_request_suppliers').select('supplier_id').eq('request_id', request.id).eq('supplier_id', supplierId).maybeSingle()
  if (exists) redirect(withFlash(page, 'err', 'rfq_already_consulted'))

  const { error } = await sb().from('purchase_request_suppliers').insert({ request_id: request.id, supplier_id: supplierId })
  if (error) redirect(withFlash(page, 'err', dbFlash('purchases', error)))

  await audit(actor, 'purchase.route_alternative', 'purchase_request', request.id, { after: { supplier_id: supplierId, supplier_ref: sup.ref } })
  revalidatePath(page)
  redirect(withFlash(`${page}#quotes`, 'ok', 'rfq_routed'))
}

/** ردّ الفريق على طلب تفاصيل بعثو مزوّد على طلب تسعيرة */
export async function replyRfqMessageAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'purchases.request')
  const request = await requestOf(str(form, 'request_id'))
  if (!request) redirect(withFlash(`/${locale}/admin/achats`, 'err', 'not_found'))
  const page = requestPage(locale, request.id)

  const supplierId = str(form, 'supplier_id')
  const body = str(form, 'body').slice(0, 1000)
  if (!isUuid(supplierId)) redirect(withFlash(page, 'err', 'supplier_required'))
  if (body.length < 2) redirect(withFlash(page, 'err', 'message_required'))

  const { error } = await sb().from('rfq_messages').insert({
    request_id: request.id,
    supplier_id: supplierId,
    sender_kind: 'team',
    sender_id: actor.userId,
    body,
  })
  if (error) redirect(withFlash(page, 'err', dbFlash('purchases', error)))

  const { data: sup } = await sb().from('suppliers').select('user_id').eq('id', supplierId).maybeSingle()
  if (sup?.user_id) {
    await notifyUser(sup.user_id as string, 'rfq_team_reply', { request: request.id }, `/fournisseur/demandes/${request.id}`)
  }

  await audit(actor, 'purchase.rfq_reply', 'purchase_request', request.id, { after: { supplier_id: supplierId, body } })
  revalidatePath(page)
  redirect(withFlash(`${page}#quotes`, 'ok', 'rfq_reply_sent'))
}

/** كلفة المطلب بالأسعار المرجعية يوم الإرسال (السطر المكتوب باليد ما يتحسبش: ما عندوش سوم مرجعي) */
async function estimateRequest(requestId: string): Promise<number> {
  const { data: request } = await sb().from('purchase_requests').select('projects(governorate_code)').eq('id', requestId).maybeSingle()
  const governorate = ((request?.projects as unknown as { governorate_code: string } | null)?.governorate_code ?? '') as string
  const { data: items } = await sb().from('purchase_request_items').select('id, material_id, unit_code, quantity').eq('request_id', requestId)
  return (await priceRequestItems((items ?? []) as { id: string; material_id: string | null; unit_code: string; quantity: number }[], governorate)).amount
}

/** من يُعدّ المطلب: يرسله، يسحبه، أو يلغيه */
export async function moveRequestAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'purchases.request')
  const request = await requestOf(str(form, 'request_id'))
  if (!request) redirect(withFlash(`/${locale}/admin/achats`, 'err', 'not_found'))
  const page = requestPage(locale, request.id)

  const to = str(form, 'to')
  if (!['submitted', 'draft', 'cancelled'].includes(to) || !canMoveRequest(request.status, to)) {
    redirect(withFlash(page, 'err', 'already_decided'))
  }

  const patch: Record<string, unknown> = { status: to }
  if (to === 'submitted') {
    const { count } = await sb().from('purchase_request_items').select('id', { count: 'exact', head: true }).eq('request_id', request.id)
    if ((count ?? 0) === 0) redirect(withFlash(page, 'err', 'request_empty'))
    // الكلفة التقديرية تُحفظ يوم الإرسال: هي ما فُحصت به الميزانية (§8.2)
    patch.estimated_amount = await estimateRequest(request.id)
    patch.submitted_at = new Date().toISOString()
  }

  const { error } = await sb().from('purchase_requests').update(patch).eq('id', request.id).eq('status', request.status)
  if (error) redirect(withFlash(page, 'err', dbFlash('purchases', error)))

  const action = to === 'submitted' ? 'purchase.request_submit' : to === 'draft' ? 'purchase.request_withdraw' : 'purchase.request_cancel'
  await audit(actor, action, 'purchase_request', request.id, { before: { status: request.status }, after: { status: to } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', to === 'submitted' ? 'request_submitted' : to === 'draft' ? 'request_withdrawn' : 'request_cancelled'))
}

/** «Validation par le responsable autorisé» */
export async function decideRequestAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'purchases.validate')
  const request = await requestOf(str(form, 'request_id'))
  if (!request) redirect(withFlash(`/${locale}/admin/achats`, 'err', 'not_found'))
  const page = requestPage(locale, request.id)

  const to = str(form, 'decision') === 'validate' ? 'validated' : 'refused'
  const note = opt(form, 'note')
  if (!canMoveRequest(request.status, to)) redirect(withFlash(page, 'err', 'already_decided'))
  if (to === 'refused' && !note) redirect(withFlash(page, 'err', 'note_required'))

  const { error } = await sb()
    .from('purchase_requests')
    .update({ status: to, decided_by: actor.userId, decided_at: new Date().toISOString(), decision_note: note })
    .eq('id', request.id)
    .eq('status', 'submitted')
  if (error) redirect(withFlash(page, 'err', dbFlash('purchases', error)))

  await audit(actor, to === 'validated' ? 'purchase.request_validate' : 'purchase.request_refuse', 'purchase_request', request.id, {
    before: { status: request.status },
    after: { status: to },
    note,
  })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', to === 'validated' ? 'request_validated' : 'request_refused'))
}

// ───────────────────────────────────────────────── الطلبية (bon de commande)

export async function createOrderAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'purchases.order')
  const request = await requestOf(str(form, 'request_id'))
  if (!request) redirect(withFlash(`/${locale}/admin/achats`, 'err', 'not_found'))
  const page = requestPage(locale, request.id)

  const supplierId = str(form, 'supplier_id')
  if (!isUuid(supplierId)) redirect(withFlash(page, 'err', 'supplier_required'))

  const { data, error } = await sb().rpc('create_purchase_order', { p_request: request.id, p_supplier: supplierId, p_actor: actor.userId })
  if (error || !data) {
    const m = error?.message ?? ''
    redirect(withFlash(page, 'err', m.includes('supplier is not active') ? 'supplier_inactive' : m.includes('validated request') ? 'already_decided' : dbFlash('purchases', error)))
  }

  await audit(actor, 'purchase.order_create', 'purchase_order', String(data), { after: { request_id: request.id, supplier_id: supplierId } })
  revalidatePath(page)
  redirect(withFlash(orderPage(locale, String(data)), 'ok', 'order_created'))
}

export async function saveOrderAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireStaff(locale, 'purchases.order')
  const order = await orderOf(str(form, 'order_id'))
  if (!order) redirect(withFlash(`/${locale}/admin/achats`, 'err', 'not_found'))
  const page = orderPage(locale, order.id)
  if (order.status !== 'draft') redirect(withFlash(page, 'err', 'order_locked'))

  const taxMode = str(form, 'tax_mode')
  const vat = parseDecimal(str(form, 'vat_rate'))
  const expected = dateOrNull(form, 'expected_date')
  if (!isTaxMode(taxMode)) redirect(withFlash(page, 'err', 'tax_required'))
  if (!isRate(vat)) redirect(withFlash(page, 'err', 'rate_invalid'))
  if (expected === 'bad') redirect(withFlash(page, 'err', 'date_bad'))

  const { error } = await sb()
    .from('purchase_orders')
    .update({ tax_mode: taxMode, vat_rate: vat, expected_date: expected, payment_terms: opt(form, 'payment_terms'), notes: opt(form, 'notes') })
    .eq('id', order.id)
  if (error) redirect(withFlash(page, 'err', dbFlash('purchases', error)))

  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'saved'))
}

export async function saveOrderItemAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireStaff(locale, 'purchases.order')
  const order = await orderOf(str(form, 'order_id'))
  if (!order) redirect(withFlash(`/${locale}/admin/achats`, 'err', 'not_found'))
  const page = orderPage(locale, order.id)
  if (order.status !== 'draft') redirect(withFlash(page, 'err', 'order_locked'))

  const rowId = str(form, 'row_id')
  const quantity = parseDecimal(str(form, 'quantity'))
  const price = parseDecimal(str(form, 'unit_price'))
  if (!isUuid(rowId)) redirect(withFlash(page, 'err', 'not_found'))
  if (quantity === null || quantity <= 0 || quantity > MAX) redirect(withFlash(page, 'err', 'quantity_invalid'))
  if (price === null || price < 0 || price > MAX) redirect(withFlash(page, 'err', 'amount_invalid'))

  const { data: before } = await sb().from('purchase_order_items').select('unit_price, price_ref_id').eq('id', rowId).eq('order_id', order.id).maybeSingle()
  if (!before) redirect(withFlash(page, 'err', 'not_found'))
  // سعرٌ بدّلته اليد لم يعد «عرض المزوّد المصادَق عليه»
  const changed = Math.round(price * 1000) !== Math.round(Number(before.unit_price) * 1000)

  const { error } = await sb()
    .from('purchase_order_items')
    .update({ quantity, unit_price: price, price_ref_id: changed ? null : before.price_ref_id })
    .eq('id', rowId)
    .eq('order_id', order.id)
  if (error) redirect(withFlash(page, 'err', error.message.includes('locked') ? 'order_locked' : dbFlash('purchases', error)))

  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'saved'))
}

/** إرسال الطلبية (تصير التزاماً على الميزانية) أو إلغاؤها */
export async function moveOrderAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'purchases.order')
  const order = await orderOf(str(form, 'order_id'))
  if (!order) redirect(withFlash(`/${locale}/admin/achats`, 'err', 'not_found'))
  const page = orderPage(locale, order.id)

  const to = str(form, 'to')
  if (!['sent', 'cancelled'].includes(to) || !canMoveOrder(order.status, to)) redirect(withFlash(page, 'err', 'already_decided'))

  const patch: Record<string, unknown> = { status: to }
  if (to === 'sent') {
    // طلبية بسطرٍ بلا سعر لا تُرسَل: التزامها على الميزانية يكون ناقصاً
    const { data: lines } = await sb().from('purchase_order_items').select('unit_price').eq('order_id', order.id)
    if (!lines?.length) redirect(withFlash(page, 'err', 'request_empty'))
    if (lines.some((l) => Number(l.unit_price) <= 0)) redirect(withFlash(page, 'err', 'order_price_missing'))
    patch.sent_by = actor.userId
    patch.sent_at = new Date().toISOString()
  } else {
    // ما استُلم منه شيء أو فُوتر لا يُلغى
    const [{ count: delivered }, { count: invoiced }] = await Promise.all([
      sb().from('deliveries').select('id', { count: 'exact', head: true }).eq('order_id', order.id),
      sb().from('invoices').select('id', { count: 'exact', head: true }).eq('order_id', order.id),
    ])
    if ((delivered ?? 0) + (invoiced ?? 0) > 0) redirect(withFlash(page, 'err', 'order_in_progress'))
  }

  const { error } = await sb().from('purchase_orders').update(patch).eq('id', order.id).eq('status', order.status)
  if (error) redirect(withFlash(page, 'err', dbFlash('purchases', error)))

  await audit(actor, to === 'sent' ? 'purchase.order_send' : 'purchase.order_cancel', 'purchase_order', order.id, {
    before: { status: order.status },
    after: { status: to },
  })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', to === 'sent' ? 'order_sent' : 'order_cancelled'))
}

/** استلام: الكمّيات المستلَمة لكلّ سطر (§8.2 — 6) */
export async function recordDeliveryAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'purchases.receive')
  const order = await orderOf(str(form, 'order_id'))
  if (!order) redirect(withFlash(`/${locale}/admin/achats`, 'err', 'not_found'))
  const page = orderPage(locale, order.id)

  const receivedOn = dateOrNull(form, 'received_on')
  if (receivedOn === 'bad') redirect(withFlash(page, 'err', 'date_bad'))

  const lines: { item: string; quantity: number }[] = []
  for (const [key, value] of form.entries()) {
    if (!key.startsWith('qty:') || typeof value !== 'string' || !value.trim()) continue
    const item = key.slice(4)
    const quantity = parseDecimal(value)
    if (!isUuid(item) || quantity === null || quantity < 0 || quantity > MAX) redirect(withFlash(page, 'err', 'quantity_invalid'))
    if (quantity > 0) lines.push({ item, quantity })
  }
  if (lines.length === 0) redirect(withFlash(page, 'err', 'delivery_empty'))

  const { data, error } = await sb().rpc('record_delivery', {
    p_order: order.id,
    p_received_on: receivedOn,
    p_note_no: opt(form, 'delivery_note_no'),
    p_note: opt(form, 'note'),
    p_lines: lines,
    p_actor: actor.userId,
  })
  if (error) {
    const m = error.message
    redirect(withFlash(page, 'err', m.includes('exceeds') ? 'delivery_exceeds' : m.includes('not awaiting') ? 'order_locked' : dbFlash('purchases', error)))
  }

  await audit(actor, 'purchase.delivery', 'purchase_order', order.id, { after: { delivery: String(data), lines } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'delivery_recorded'))
}
