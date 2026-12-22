'use server'

import { revalidatePublic } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit, auditMany } from '@/lib/audit'
import { ownCompany, requireStaff, requireSupplier } from '@/lib/auth'
import { getMyArticle } from '@/lib/choice-queries'
import { MAX_ARTICLE_PHOTOS, articleAllowance } from '@/lib/choices'
import { articlePhotoAllowance, isArticleAvailability, isBuildStage, isSupplyMode } from '@/lib/partners'
import { parseDecimal } from '@/lib/format'
import { isUuid, opt, str, withFlash } from '@/lib/form'
import { frenchField } from '@/lib/french-text'
import { toLocale } from '@/lib/i18n'
import { getPackSettings, getRunningPack } from '@/lib/partner-queries'
import { fileOf, removeStored, storeUpload } from '@/lib/storage'
import { sb } from '@/lib/supabase'

/**
 * كاتالوج الاختيارات — المرحلة 2 (وجهة صاحب المشروع، 18/11/2026).
 *
 *   · الشريك يكتب قطعه في حدود باكه. كلّ قطعة جديدة أو معدَّلة «تنتظر الفريق».
 *   · الفريق يصادق أو يردّ بسبب: الحريف لا يرى ثمناً لم يمرّ على أحد.
 *   · معرّف الشركة من الجلسة دائماً، وكلّ قطعة تُقرن بها في نفس الطلب.
 */

const PRICE_MAX = 100_000_000

// ───────────────────────────────────────────────── الشريك: قطعه

export async function saveArticleAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale, { house: true })
  const base = `/${locale}/fournisseur/articles`

  const id = str(form, 'id')
  if (id && !isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))
  const page = id ? `${base}/${id}` : base

  const name = str(form, 'name')
  const category = str(form, 'category_code')
  const price = parseDecimal(str(form, 'price'))
  if (name.length < 2) redirect(withFlash(page, 'err', 'name_required'))
  if (price === null || price <= 0 || price > PRICE_MAX) redirect(withFlash(page, 'err', 'amount_invalid'))

  const { data: cat } = await sb().from('choice_categories').select('code').eq('code', category).eq('is_active', true).maybeSingle()
  if (!cat) redirect(withFlash(page, 'err', 'category_required'))

  const family = str(form, 'family').slice(0, 60)
  const catalogRaw = str(form, 'catalog_id')
  let catalogId: string | null = null
  if (isUuid(catalogRaw)) {
    const { data: catRow } = await sb().from('supplier_catalogs').select('id').eq('id', catalogRaw).eq('supplier_id', session.supplierId).maybeSingle()
    if (catRow) catalogId = catRow.id as string
  }
  const supplyRaw = str(form, 'supply_mode')
  const availRaw = str(form, 'availability')
  const stageRaw = str(form, 'stage_code')
  const payload = {
    category_code: category,
    name: name.slice(0, 120),
    description: opt(form, 'description')?.slice(0, 1200) ?? null,
    price,
    family: family.length >= 2 ? family : null,
    // النسخة الفرنسية اختيارية: فارغة = الصفحة الفرنسية تعرض النصّ الأصلي
    name_fr: frenchField(form, 'name_fr', 120),
    description_fr: frenchField(form, 'description_fr', 1200),
    ...(form.has('catalog_id') ? { catalog_id: catalogId } : {}),
    ...(isSupplyMode(supplyRaw) ? { supply_mode: supplyRaw } : {}),
    ...(isArticleAvailability(availRaw) ? { availability: availRaw } : {}),
    ...(form.has('delivery_note') ? { delivery_note: opt(form, 'delivery_note')?.slice(0, 160) ?? null } : {}),
    ...(form.has('stage_code') ? { stage_code: isBuildStage(stageRaw) ? stageRaw : null } : {}),
  }

  if (id) {
    const mine = await getMyArticle(session.supplierId, id)
    if (!mine) redirect(withFlash(base, 'err', 'not_found'))
    // ما تبدّل يمرّ على الفريق من جديد: الحريف لا يرى ثمناً لم يُصادَق عليه. المسودّة تقعد مسودّة (P3، 07/12/2026)
    const review = mine.status === 'draft' ? { status: 'draft' } : { status: 'pending', refuse_reason: null, decided_by: null, decided_at: null }
    const { error } = await sb()
      .from('partner_articles')
      .update({ ...payload, ...review })
      .eq('id', id)
      .eq('supplier_id', session.supplierId)
    if (error) redirect(withFlash(page, 'err', 'generic'))
    await audit(session, 'article.update', 'partner_article', id, { before: { name: mine.name, price: mine.price, status: mine.status }, after: payload })
    revalidatePublic(base)
    redirect(withFlash(page, 'ok', mine.status === 'draft' ? 'saved' : 'article_pending'))
  }

  // العدد محدود بالباك؛ المسحوبة لا تُحسب
  const [pack, { count }, settings] = await Promise.all([
    getRunningPack(session.supplierId),
    sb().from('partner_articles').select('id', { count: 'exact', head: true }).eq('supplier_id', session.supplierId).neq('status', 'archived'),
    getPackSettings(),
  ])
  if ((count ?? 0) >= articleAllowance(pack, settings.free_articles)) redirect(withFlash(base, 'err', 'article_limit'))

  const { data, error } = await sb().from('partner_articles').insert({ ...payload, supplier_id: session.supplierId, entered_by: session.userId }).select('id, ref').single()
  if (error || !data) redirect(withFlash(base, 'err', 'generic'))
  await audit(session, 'article.create', 'partner_article', data.id, { after: { ref: data.ref, ...payload } })
  revalidatePublic(base)
  redirect(withFlash(`${base}/${data.id}`, 'ok', 'article_created'))
}

/** الشريك يسحب قطعته من الكاتالوج، أو يعيد عرضها (فتمرّ على الفريق من جديد) */
export async function setArticleArchivedAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale, { house: true })
  const base = `/${locale}/fournisseur/articles`
  const id = str(form, 'id')
  const archive = str(form, 'to') === 'archived'
  if (!isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))

  const mine = await getMyArticle(session.supplierId, id)
  if (!mine) redirect(withFlash(base, 'err', 'not_found'))

  if (!archive) {
    const [pack, { count }, settings] = await Promise.all([
      getRunningPack(session.supplierId),
      sb().from('partner_articles').select('id', { count: 'exact', head: true }).eq('supplier_id', session.supplierId).neq('status', 'archived'),
      getPackSettings(),
    ])
    if ((count ?? 0) >= articleAllowance(pack, settings.free_articles)) redirect(withFlash(base, 'err', 'article_limit'))
  }
  const { error } = await sb()
    .from('partner_articles')
    .update({ status: archive ? 'archived' : 'pending', refuse_reason: null })
    .eq('id', id)
    .eq('supplier_id', session.supplierId)
  if (error) redirect(withFlash(base, 'err', 'generic'))

  await audit(session, archive ? 'article.archive' : 'article.restore', 'partner_article', id)
  revalidatePublic(base)
  redirect(withFlash(base, 'ok', archive ? 'article_archived' : 'article_pending'))
}

export async function uploadArticlePhotoAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale, { house: true })
  const base = `/${locale}/fournisseur/articles`
  const id = str(form, 'article_id')
  if (!isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))
  const page = `${base}/${id}`

  const mine = await getMyArticle(session.supplierId, id)
  if (!mine) redirect(withFlash(base, 'err', 'not_found'))
  const [pack, { count }] = await Promise.all([
    getRunningPack(session.supplierId),
    sb().from('partner_media').select('id', { count: 'exact', head: true }).eq('article_id', id),
  ])
  if ((count ?? 0) >= Math.max(MAX_ARTICLE_PHOTOS, articlePhotoAllowance(pack))) redirect(withFlash(page, 'err', 'photo_limit'))

  const stored = await storeUpload('partner', fileOf(form, 'photo'))
  if (!stored.ok) redirect(withFlash(page, 'err', stored.error))

  const { error } = await sb().from('partner_media').insert({
    supplier_id: session.supplierId,
    article_id: id,
    storage_path: stored.file.path,
    mime: stored.file.mime,
    size_bytes: stored.file.size,
    sort: count ?? 0,
  })
  if (error) {
    await removeStored('partner', stored.file.path)
    redirect(withFlash(page, 'err', 'generic'))
  }
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'photo_added'))
}

export async function removeArticlePhotoAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale, { house: true })
  const base = `/${locale}/fournisseur/articles`
  const id = str(form, 'media_id')
  if (!isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))

  const { data: media } = await sb().from('partner_media').select('id, article_id, storage_path').eq('id', id).eq('supplier_id', session.supplierId).not('article_id', 'is', null).maybeSingle()
  if (!media) redirect(withFlash(base, 'err', 'not_found'))
  const page = `${base}/${media.article_id}`
  const { error } = await sb().from('partner_media').delete().eq('id', id).eq('supplier_id', session.supplierId)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await removeStored('partner', media.storage_path)
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'deleted'))
}

// ───────────────────────────────────────────────── الفريق: القرار والأصناف

/** المصادقة تُظهر القطعة للعموم؛ الردّ بسببٍ يراه الشريك */
export async function decideArticleAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.content')
  const page = `/${locale}/admin/choix`
  const id = str(form, 'id')
  const publish = str(form, 'to') === 'published'
  const reason = str(form, 'reason')
  if (!isUuid(id)) redirect(withFlash(page, 'err', 'not_found'))
  if (!publish && reason.length < 3) redirect(withFlash(page, 'err', 'reason_required'))

  const { data: article } = await sb().from('partner_articles').select('id, ref, status, supplier_id, entered_by').eq('id', id).maybeSingle()
  if (!article) redirect(withFlash(page, 'err', 'not_found'))
  if (article.status !== 'pending') redirect(withFlash(page, 'err', 'article_decided'))
  // شركتو هو (الحساب الواحد، 26/11/2026): واحد آخر من الفريق يقرّر فيها
  if (ownCompany(actor, article.supplier_id as string | null)) redirect(withFlash(page, 'err', 'own_company'))
  // هبّطو هو (22/12/2026): واحد آخر يصادق عليه
  if (article.entered_by === actor.userId) redirect(withFlash(page, 'err', 'own_product'))

  const { error } = await sb()
    .from('partner_articles')
    .update({ status: publish ? 'published' : 'refused', refuse_reason: publish ? null : reason.slice(0, 300), decided_by: actor.userId, decided_at: new Date().toISOString() })
    .eq('id', id)
    .eq('status', 'pending')
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, publish ? 'article.publish' : 'article.refuse', 'partner_article', id, { after: { ref: article.ref }, note: publish ? undefined : reason })
  revalidatePublic(page)
  revalidatePublic(`/${locale}/choix`)
  redirect(withFlash(page, 'ok', publish ? 'article_published' : 'article_refused'))
}

/** قدّاش يتصادق عليه في ضغطة: القائمة الكلّ (getArticlesToDecide تعطي 200) */
const DECIDE_MAX = 200
/** المعرّفات تمشي في عنوان الطلب: خمسين في كلّ مرّة */
const DECIDE_STEP = 50

/** «صادق على برشا مع بعضهم» (22/12/2026): نفس قاعدة المصادقة وحدة بوحدة — اللي يستنّى برك، وموش شركتو هو */
export async function publishArticlesAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.content')
  const page = `/${locale}/admin/choix`
  const ids = [...new Set(form.getAll('ids').map(String))].filter(isUuid).slice(0, DECIDE_MAX)
  if (ids.length === 0) redirect(withFlash(page, 'err', 'articles_none'))

  const done: { id: string; ref: string }[] = []
  let failed = false
  for (let i = 0; i < ids.length && !failed; i += DECIDE_STEP) {
    let query = sb()
      .from('partner_articles')
      .update({ status: 'published', refuse_reason: null, decided_by: actor.userId, decided_at: new Date().toISOString() })
      .in('id', ids.slice(i, i + DECIDE_STEP))
      .eq('status', 'pending')
      .or(`entered_by.is.null,entered_by.neq.${actor.userId}`)
    if (actor.supplierId) query = query.neq('supplier_id', actor.supplierId)
    const { data, error } = await query.select('id, ref')
    if (error) failed = true
    else done.push(...((data ?? []) as { id: string; ref: string }[]))
  }

  if (done.length > 0) {
    await auditMany(actor, 'article.publish', 'partner_article', done.map((a) => ({ id: a.id, after: { ref: a.ref } })))
    revalidatePublic(page)
  }
  if (done.length === 0) redirect(withFlash(page, 'err', failed ? 'generic' : 'articles_none_waiting'))
  redirect(withFlash(page, 'ok', done.length === ids.length ? 'articles_published' : 'articles_published_some'))
}

/** أسماء الأصناف ومعاملات الكمّية: «كلّ شيء في الإدارة» */
export async function saveChoiceCategoryAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.choices')
  const page = `/${locale}/admin/choix`

  const code = str(form, 'code')
  const nameAr = str(form, 'name_ar')
  const nameFr = str(form, 'name_fr')
  const factor = parseDecimal(str(form, 'area_factor') || '1')
  const per100 = parseDecimal(str(form, 'count_per_100m2') || '0')
  if (nameAr.length < 2 || nameFr.length < 2) redirect(withFlash(page, 'err', 'name_required'))
  if (factor === null || factor <= 0 || factor > 20) redirect(withFlash(page, 'err', 'factor_invalid'))
  if (per100 === null || per100 < 0 || per100 > 200) redirect(withFlash(page, 'err', 'quantity_invalid'))

  const { data: before } = await sb().from('choice_categories').select('code, area_factor, count_per_100m2, is_active, work_item_code').eq('code', code).maybeSingle()
  if (!before) redirect(withFlash(page, 'err', 'not_found'))

  // بند التركيب (26/11/2026): نموذج بلا هذه الخانة ما يبدّلوش؛ فارغ = سطر وحدو بلا تركيب
  const itemTouched = form.has('work_item_code')
  const itemCode = str(form, 'work_item_code')
  if (itemTouched && itemCode) {
    const { data: item } = await sb().from('work_items').select('code').eq('code', itemCode).eq('is_active', true).maybeSingle()
    if (!item) redirect(withFlash(page, 'err', 'not_found'))
  }

  const payload = {
    name_ar: nameAr.slice(0, 60),
    name_fr: nameFr.slice(0, 60),
    area_factor: factor,
    count_per_100m2: per100,
    is_active: str(form, 'is_active') === 'on',
    ...(itemTouched ? { work_item_code: itemCode || null } : {}),
    updated_by: actor.userId,
    updated_at: new Date().toISOString(),
  }
  const { error } = await sb().from('choice_categories').update(payload).eq('code', code)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, 'article.category', 'partner_article', null, { before, after: { code, ...payload } })
  revalidatePublic(page)
  revalidatePublic(`/${locale}/choix`)
  redirect(withFlash(`${page}#categories`, 'ok', 'saved'))
}
