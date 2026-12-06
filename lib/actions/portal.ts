'use server'

import { revalidatePath, revalidatePublic } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireSupplier } from '@/lib/auth'
import { titleFromFilename } from '@/lib/files'
import { parseDecimal } from '@/lib/format'
import { isEmailAddress, isUuid, opt, str, todayIso, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { readPriceForm } from '@/lib/prices'
import { fileOf, removeStored, storeUpload } from '@/lib/storage'
import { removeZone, replaceCategories, saveZone } from '@/lib/supplier-scope'
import { notifyStaffExcept } from '@/lib/notify-user'
import { sb } from '@/lib/supabase'

/**
 * فضاء المزوّد — كرّاس الشروط §2.3 و§4.2.
 *
 * القاعدة التي لا تُكسر: المزوّد يتصرّف في **شركته هو** فقط. معرّف الشركة
 * يأتي من الجلسة دائماً، ولا يُقرأ من النموذج أبداً. وهو يقترح سعراً،
 * ولا يمسّ السعر المرجعي: لا عملية هنا تكتب is_reference.
 */

const AVAILABILITY = ['in_stock', 'on_order', 'unavailable']

export async function saveCompanyAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/entreprise`

  const company = str(form, 'company_name')
  const email = str(form, 'email').toLowerCase()
  if (company.length < 2) redirect(withFlash(page, 'err', 'company_required'))
  if (email && !isEmailAddress(email)) redirect(withFlash(page, 'err', 'email_invalid'))

  const { data: before } = await sb().from('suppliers').select('*').eq('id', session.supplierId).maybeSingle()
  if (!before) redirect(withFlash(page, 'err', 'not_found'))

  const payload: Record<string, unknown> = {
    company_name: company,
    tax_id: opt(form, 'tax_id'),
    presentation: opt(form, 'presentation'),
    contact_name: opt(form, 'contact_name'),
    phone: opt(form, 'phone'),
    email: email || null,
    address: opt(form, 'address'),
    governorate_code: opt(form, 'governorate_code'),
    payment_terms: opt(form, 'payment_terms'),
  }

  // معطيات الاتّصال تبدّلت ← التثبّت السابق لا يشهد عليها
  const contactChanged = (['tax_id', 'phone', 'email', 'address'] as const).some(
    (k) => (before[k] ?? null) !== (payload[k] ?? null)
  )
  if (contactChanged) {
    payload.coordinates_verified_at = null
    payload.coordinates_verified_by = null
  }

  const { error } = await sb().from('suppliers').update(payload).eq('id', session.supplierId)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(session, 'supplier.self_update', 'supplier', session.supplierId, { before, after: payload })
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'saved'))
}

export async function addProductAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/produits`

  const materialId = str(form, 'material_id')
  const availability = str(form, 'availability') || 'in_stock'
  const leadRaw = str(form, 'lead_time_days')
  const lead = leadRaw ? Number.parseInt(leadRaw, 10) : null

  if (!isUuid(materialId)) redirect(withFlash(page, 'err', 'not_found'))
  if (!AVAILABILITY.includes(availability)) redirect(withFlash(page, 'err', 'generic'))
  if (lead !== null && (!Number.isFinite(lead) || lead < 0 || lead > 365)) redirect(withFlash(page, 'err', 'generic'))

  // من الكاتالوج المصادَق عليه فقط
  const { data: material } = await sb()
    .from('materials')
    .select('id')
    .eq('id', materialId)
    .eq('status', 'validated')
    .maybeSingle()
  if (!material) redirect(withFlash(page, 'err', 'not_found'))

  const { data, error } = await sb()
    .from('supplier_products')
    .insert({
      supplier_id: session.supplierId,
      material_id: materialId,
      availability,
      lead_time_days: lead,
      supplier_ref: opt(form, 'supplier_ref'),
    })
    .select('id')
    .single()
  if (error || !data) redirect(withFlash(page, 'err', error?.code === '23505' ? 'already_added' : 'generic'))

  await audit(session, 'supplier.add_product', 'supplier_product', data.id, {
    after: { supplier_id: session.supplierId, material_id: materialId },
  })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'product_added'))
}

/** يسحب منتَجاً من قائمته. عروضه السابقة عليه تبقى في التاريخ: لا سعر يُمحى. */
export async function removeProductAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/produits`
  const productId = str(form, 'product_id')
  if (!isUuid(productId)) redirect(withFlash(page, 'err', 'not_found'))

  // من قائمته هو فقط
  const { data: mine } = await sb()
    .from('supplier_products')
    .select('id, material_id')
    .eq('id', productId)
    .eq('supplier_id', session.supplierId)
    .maybeSingle()
  if (!mine) redirect(withFlash(page, 'err', 'not_found'))

  const { error } = await sb().from('supplier_products').delete().eq('id', productId).eq('supplier_id', session.supplierId)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(session, 'supplier.remove_product', 'supplier_product', productId, {
    before: { supplier_id: session.supplierId, material_id: mine.material_id },
  })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'product_removed'))
}

export async function proposePriceAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/produits`

  if (session.supplierStatus !== 'active') redirect(withFlash(page, 'err', 'supplier_inactive'))

  const materialId = str(form, 'material_id')
  if (!isUuid(materialId)) redirect(withFlash(page, 'err', 'not_found'))

  // يسعّر ما في قائمته هو
  const { data: mine } = await sb()
    .from('supplier_products')
    .select('id')
    .eq('supplier_id', session.supplierId)
    .eq('material_id', materialId)
    .maybeSingle()
  if (!mine) redirect(withFlash(page, 'err', 'not_found'))

  const parsed = readPriceForm(form, todayIso())
  if (!parsed.ok) redirect(withFlash(page, 'err', parsed.error))
  const p = parsed.value

  const { data, error } = await sb().rpc('propose_supplier_price', {
    p_supplier: session.supplierId,
    p_material: materialId,
    p_amount: p.amount,
    p_unit: p.unit,
    p_tax: p.tax,
    p_gov: p.governorate,
    p_transport_included: p.transportIncluded,
    p_transport_cost: p.transportCost,
    p_valid_to: p.validTo,
    p_note: p.note,
    p_actor: session.userId,
  })
  if (error) {
    const m = error.message ?? ''
    const code = m.includes('no validated conversion')
      ? 'unit_incompatible'
      : m.includes('supplier is not active')
        ? 'supplier_inactive'
        : 'generic'
    redirect(withFlash(page, 'err', code))
  }
  // بطاقة السوم (26/11/2026): العبوة، الكمّية الدنيا، والتركيب داخل ولّا لا
  await sb()
    .from('material_prices')
    .update({ pack_quantity: p.packQuantity, pack_unit: p.packUnit, min_quantity: p.minQuantity, installation_included: p.installationIncluded })
    .eq('id', String(data))

  await audit(session, 'price.propose', 'material_price', String(data), {
    after: { supplier_id: session.supplierId, material_id: materialId, amount: p.amount, unit: p.unit, tax: p.tax },
  })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'price_proposed'))
}

// ───────────────────────────────────────────────── أصنافي ومناطق تسليمي (§2.3)

export async function saveMyCategoriesAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/entreprise`

  const result = await replaceCategories(session.supplierId, form)
  if (!result.ok) redirect(withFlash(page, 'err', result.error))

  await audit(session, 'supplier.categories', 'supplier', session.supplierId, { after: result.detail })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'saved'))
}

export async function saveMyZoneAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/entreprise`

  const result = await saveZone(session.supplierId, form)
  if (!result.ok) redirect(withFlash(page, 'err', result.error))

  await audit(session, 'supplier.zone_save', 'supplier', session.supplierId, { after: result.detail })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'zone_saved'))
}

export async function removeMyZoneAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/entreprise`

  const result = await removeZone(session.supplierId, form)
  if (!result.ok) redirect(withFlash(page, 'err', result.error))

  await audit(session, 'supplier.zone_remove', 'supplier', session.supplierId, { before: result.detail })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'removed'))
}

// ───────────────────────────────────────────────── اقتراح مادّة (§4.2)

/**
 * مادّة ليست في الكاتالوج: المزوّد يقترحها، فتدخل «تنتظر المصادقة» وتُضاف
 * لقائمته. لا تظهر لغيره ولا يُقترح عليها سعر قبل أن تصادق الإدارة.
 */
export async function proposeMaterialAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/produits`

  if (session.supplierStatus !== 'active') redirect(withFlash(page, 'err', 'supplier_inactive'))

  const nameAr = str(form, 'name_ar')
  const nameFr = str(form, 'name_fr')
  const categoryId = str(form, 'category_id')
  const unitCode = str(form, 'unit_code')
  if (nameAr.length < 2 || nameFr.length < 2) redirect(withFlash(page, 'err', 'name_required'))
  if (!isUuid(categoryId)) redirect(withFlash(page, 'err', 'category_required'))
  if (!unitCode) redirect(withFlash(page, 'err', 'unit_required'))

  const { data, error } = await sb().rpc('propose_material', {
    p_supplier: session.supplierId,
    p_name_ar: nameAr.slice(0, 160),
    p_name_fr: nameFr.slice(0, 160),
    p_category: categoryId,
    p_unit: unitCode,
    p_brand: opt(form, 'brand'),
    p_manufacturer: opt(form, 'manufacturer'),
    p_description_ar: opt(form, 'description_ar'),
    p_description_fr: opt(form, 'description_fr'),
    p_actor: session.userId,
  })
  if (error) {
    const m = error.message ?? ''
    const code = m.includes('already exists')
      ? 'material_exists'
      : m.includes('too many pending')
        ? 'too_many_proposals'
        : m.includes('supplier is not active')
          ? 'supplier_inactive'
          : m.includes('category not found')
            ? 'category_required'
            : m.includes('unit not found')
              ? 'unit_required'
              : 'generic'
    redirect(withFlash(page, 'err', code))
  }

  await audit(session, 'supplier.propose_material', 'material', String(data), {
    after: { supplier_id: session.supplierId, name_ar: nameAr, name_fr: nameFr },
  })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'material_proposed'))
}

// ───────────────────────────────────────────────── بطاقاتي التقنية (§4.2)

const MAX_MY_DOCUMENTS = 5

export async function uploadProductDocumentAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/produits`

  const materialId = str(form, 'material_id')
  if (!isUuid(materialId)) redirect(withFlash(page, 'err', 'not_found'))

  // على منتَجٍ في قائمته هو
  const { data: mine } = await sb()
    .from('supplier_products')
    .select('id')
    .eq('supplier_id', session.supplierId)
    .eq('material_id', materialId)
    .maybeSingle()
  if (!mine) redirect(withFlash(page, 'err', 'not_found'))

  const { count } = await sb()
    .from('material_documents')
    .select('id', { count: 'exact', head: true })
    .eq('supplier_id', session.supplierId)
    .eq('material_id', materialId)
  if ((count ?? 0) >= MAX_MY_DOCUMENTS) redirect(withFlash(page, 'err', 'too_many_files'))

  const file = fileOf(form, 'file')
  const stored = await storeUpload('document', file)
  if (!stored.ok) redirect(withFlash(page, 'err', stored.error))

  const title = str(form, 'title').slice(0, 120) || titleFromFilename(file?.name ?? '') || 'Fiche technique'
  const { data, error } = await sb()
    .from('material_documents')
    .insert({
      material_id: materialId,
      supplier_id: session.supplierId,
      title,
      storage_path: stored.file.path,
      mime: stored.file.mime,
      size_bytes: stored.file.size,
      uploaded_by: session.userId,
    })
    .select('id')
    .single()
  if (error || !data) {
    await removeStored('document', stored.file.path)
    redirect(withFlash(page, 'err', 'generic'))
  }

  await audit(session, 'supplier.document_add', 'material', materialId, {
    after: { supplier_id: session.supplierId, document: data.id, title },
  })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'document_added'))
}

export async function deleteProductDocumentAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/produits`
  const documentId = str(form, 'document_id')
  if (!isUuid(documentId)) redirect(withFlash(page, 'err', 'not_found'))

  // وثيقته هو فقط: وثائق الكاتالوج ووثائق غيره لا تُمسّ من هنا
  const { data: doc } = await sb()
    .from('material_documents')
    .select('id, title, storage_path, material_id')
    .eq('id', documentId)
    .eq('supplier_id', session.supplierId)
    .maybeSingle()
  if (!doc) redirect(withFlash(page, 'err', 'not_found'))

  const { error } = await sb().from('material_documents').delete().eq('id', documentId).eq('supplier_id', session.supplierId)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await removeStored('document', doc.storage_path)

  await audit(session, 'supplier.document_remove', 'material', doc.material_id, {
    before: { supplier_id: session.supplierId, document: documentId, title: doc.title },
  })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'document_removed'))
}

// ───────────────────────────────────────── طلبات الأسعار (§2.3 · §4.2)

/**
 * عرض المزوّد على طلب سعر — أو تعديله ما دام المطلب مفتوحاً.
 *
 * الأسعار بالأداء وشاملة التسليم. خانة سعر فارغة = مادّة لا يعرضها. والقاعدة
 * (submit_supplier_quote) ترفض من لم يُستشَر، والمطلب المغلق، والعرض المقرَّر
 * فيه: الفحص هنا للرسالة، والقفل هناك.
 */
export async function submitQuoteAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const list = `/${locale}/fournisseur/demandes`
  const requestId = str(form, 'request_id')
  if (!isUuid(requestId)) redirect(withFlash(list, 'err', 'not_found'))
  const page = `${list}/${requestId}`
  if (session.supplierStatus !== 'active') redirect(withFlash(page, 'err', 'supplier_inactive'))

  const lines: { item: string; price: number; alternative?: string }[] = []
  for (const [key, value] of form.entries()) {
    if (!key.startsWith('price_') || typeof value !== 'string' || !value.trim()) continue
    const item = key.slice(6)
    const price = parseDecimal(value)
    if (!isUuid(item) || price === null || price <= 0 || price > 10_000_000) redirect(withFlash(page, 'err', 'amount_invalid'))
    const alt = str(form, `alt_${item}`).slice(0, 300)
    lines.push(alt ? { item, price, alternative: alt } : { item, price })
  }
  if (lines.length === 0) redirect(withFlash(page, 'err', 'quote_empty'))

  const daysRaw = str(form, 'delivery_days')
  const days = daysRaw ? Number.parseInt(daysRaw, 10) : null
  if (days !== null && (!Number.isFinite(days) || days < 0 || days > 365)) redirect(withFlash(page, 'err', 'days_invalid'))
  const validUntil = str(form, 'valid_until')
  if (validUntil && (!/^\d{4}-\d{2}-\d{2}$/.test(validUntil) || validUntil < todayIso())) redirect(withFlash(page, 'err', 'date_invalid'))
  const responseKind = str(form, 'response_kind') === 'alternative' || lines.some((l) => !!l.alternative) ? 'alternative' : 'quote'
  const supplyMode = str(form, 'supply_mode') === 'supply_install' ? 'supply_install' : 'supply_only'

  const { data, error } = await sb().rpc('submit_supplier_quote', {
    p_request: requestId,
    p_supplier: session.supplierId,
    p_delivery_days: days,
    p_valid_until: validUntil || null,
    p_payment_terms: str(form, 'payment_terms').slice(0, 300) || null,
    p_note: str(form, 'note').slice(0, 1000) || null,
    p_lines: lines,
    p_actor: session.userId,
    p_response_kind: responseKind,
    p_supply_mode: supplyMode,
  })
  if (error || !data) {
    const message = error?.message ?? ''
    const code = message.includes('not found')
      ? 'not_found'
      : message.includes('closed') || message.includes('decided')
        ? 'quote_closed'
        : message.includes('not active')
          ? 'supplier_inactive'
          : message.includes('empty')
            ? 'quote_empty'
            : 'generic'
    redirect(withFlash(code === 'not_found' ? list : page, 'err', code))
  }

  await audit(session, 'supplier.quote', 'supplier_quote', String(data), { after: { request: requestId, lines: lines.length, response_kind: responseKind, supply_mode: supplyMode } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'quote_sent'))
}

/** المزوّد يطلب تفاصيل على طلب تسعيرة قبل ما يبعث سومو */
export async function requestRfqDetailsAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const list = `/${locale}/fournisseur/demandes`
  const requestId = str(form, 'request_id')
  if (!isUuid(requestId)) redirect(withFlash(list, 'err', 'not_found'))
  const page = `${list}/${requestId}`
  if (session.supplierStatus !== 'active') redirect(withFlash(page, 'err', 'supplier_inactive'))

  const body = str(form, 'body').slice(0, 1000)
  if (body.length < 2) redirect(withFlash(page, 'err', 'message_required'))

  const { data: req } = await sb().from('purchase_requests').select('id, ref, status').eq('id', requestId).maybeSingle()
  const { data: consulted } = await sb().from('purchase_request_suppliers').select('request_id').eq('request_id', requestId).eq('supplier_id', session.supplierId).maybeSingle()
  if (!req || !consulted) redirect(withFlash(list, 'err', 'not_found'))
  if (!['submitted', 'validated'].includes(req.status as string)) redirect(withFlash(page, 'err', 'quote_closed'))

  const { error } = await sb().from('rfq_messages').insert({
    request_id: requestId,
    supplier_id: session.supplierId,
    sender_kind: 'supplier',
    sender_id: session.userId,
    body,
  })
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await sb()
    .from('purchase_request_suppliers')
    .update({ response_kind: 'details', response_note: body, responded_at: new Date().toISOString(), responded_by: session.userId })
    .eq('request_id', requestId)
    .eq('supplier_id', session.supplierId)

  await notifyStaffExcept('purchases.request', 'staff.rfq_response', { ref: req.ref, response: 'details', supplier: session.fullName }, `/admin/achats/${requestId}`, session.userId)
  await audit(session, 'supplier.rfq_details', 'purchase_request', requestId, { after: { body } })
  revalidatePath(page)
  redirect(withFlash(`${page}#rfq-details`, 'ok', 'rfq_details_sent'))
}

/** المزوّد يعتذر على طلب التسعيرة بسبب واضح باش الفريق يوجّهو لبديل */
export async function declineRfqAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const list = `/${locale}/fournisseur/demandes`
  const requestId = str(form, 'request_id')
  if (!isUuid(requestId)) redirect(withFlash(list, 'err', 'not_found'))
  const page = `${list}/${requestId}`
  if (session.supplierStatus !== 'active') redirect(withFlash(page, 'err', 'supplier_inactive'))

  const reason = str(form, 'reason').slice(0, 1000)
  if (reason.length < 3) redirect(withFlash(page, 'err', 'reason_required'))

  const { data: req } = await sb().from('purchase_requests').select('id, ref, status').eq('id', requestId).maybeSingle()
  const { data: consulted } = await sb().from('purchase_request_suppliers').select('request_id').eq('request_id', requestId).eq('supplier_id', session.supplierId).maybeSingle()
  if (!req || !consulted) redirect(withFlash(list, 'err', 'not_found'))
  if (!['submitted', 'validated'].includes(req.status as string)) redirect(withFlash(page, 'err', 'quote_closed'))

  const { error } = await sb()
    .from('purchase_request_suppliers')
    .update({ response_kind: 'declined', response_note: reason, responded_at: new Date().toISOString(), responded_by: session.userId })
    .eq('request_id', requestId)
    .eq('supplier_id', session.supplierId)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await notifyStaffExcept('purchases.request', 'staff.rfq_response', { ref: req.ref, response: 'declined', supplier: session.fullName }, `/admin/achats/${requestId}`, session.userId)
  await audit(session, 'supplier.rfq_decline', 'purchase_request', requestId, { after: { reason } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'rfq_declined'))
}

export async function markSupplierNotificationsReadAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  // إشعارات الشركة برك (04/12/2026)
  await sb().from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', session.userId).eq('space', 'company').is('read_at', null)
  revalidatePath(`/${locale}/fournisseur`)
  redirect(`/${locale}/fournisseur`)
}
