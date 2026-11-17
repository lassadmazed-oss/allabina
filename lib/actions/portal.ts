'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireSupplier } from '@/lib/auth'
import { titleFromFilename } from '@/lib/files'
import { isUuid, opt, str, todayIso, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { readPriceForm } from '@/lib/prices'
import { fileOf, removeStored, storeUpload } from '@/lib/storage'
import { removeZone, replaceCategories, saveZone } from '@/lib/supplier-scope'
import { sb } from '@/lib/supabase'

/**
 * فضاء المزوّد — كرّاس الشروط §2.3 و§4.2.
 *
 * القاعدة التي لا تُكسر: المزوّد يتصرّف في **شركته هو** فقط. معرّف الشركة
 * يأتي من الجلسة دائماً، ولا يُقرأ من النموذج أبداً. وهو يقترح سعراً،
 * ولا يمسّ السعر المرجعي: لا عملية هنا تكتب is_reference.
 */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const AVAILABILITY = ['in_stock', 'on_order', 'unavailable']

export async function saveCompanyAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/entreprise`

  const company = str(form, 'company_name')
  const email = str(form, 'email').toLowerCase()
  if (company.length < 2) redirect(withFlash(page, 'err', 'company_required'))
  if (email && !EMAIL.test(email)) redirect(withFlash(page, 'err', 'email_invalid'))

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
  revalidatePath(page)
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
