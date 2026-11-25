'use server'

import { revalidatePublic } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireSupplier, type Session } from '@/lib/auth'
import { parseDecimal } from '@/lib/format'
import { isUuid, opt, slugify, str, withFlash } from '@/lib/form'
import { toLocale, type Locale } from '@/lib/i18n'
import { getMyModel } from '@/lib/model-queries'
import { isModelImageKind } from '@/lib/models'
import { fileOf, removeStored, storeUpload } from '@/lib/storage'
import { sb } from '@/lib/supabase'

/**
 * تصاميم المعماري — طلب صاحب المشروع (19/11/2026): «لي زيكزومبلير اللي حطّيناهم ينجّمو يكونو
 * بروبوزيسيون حاطّهم الأرشيتكت … نحطّو عليه اللوجو نتاعو: هذايا مهندس معماري فلان اللي خدمها».
 *
 * المعماري يكتب تصميمه في فضائه (نموذج مسكن يحمل اسمه)، يرفع صوره، ويبعثه. يبقى مسودّة إلى
 * أن ينشره الفريق — لا شيء يظهر للعموم بلا مصادقة. ومعرّف صاحب التصميم من الجلسة دائماً:
 * تصميم غيره «غير موجود».
 */

const MAX_IMAGES = 12
const HOUSING = ['maison', 'villa', 'duplex', 'appartement', 'autre']

const base = (locale: Locale): string => `/${locale}/fournisseur/modeles`

/** شريكٌ مهنته «معماري». غيره يُردّ إلى صفحته، بالسبب. */
async function architectGate(session: Session & { supplierId: string }, locale: Locale): Promise<void> {
  const { data } = await sb().from('suppliers').select('trade').eq('id', session.supplierId).maybeSingle()
  if (data?.trade !== 'architecte') redirect(withFlash(`/${locale}/fournisseur/vitrine`, 'err', 'not_architect'))
}

const whole = (form: FormData, key: string, min: number, max: number): number | null | 'bad' => {
  const raw = str(form, key)
  if (!raw) return null
  const n = Number.parseInt(raw, 10)
  return Number.isFinite(n) && n >= min && n <= max ? n : 'bad'
}

/** مسودّته أو تصميمٌ رُدّ له: ما يُعدَّل. المنشور وما ينتظر الفريق لا يتبدّل من هنا. */
const editable = (model: { status: string; submitted_at: string | null }): boolean => model.status === 'draft' && model.submitted_at === null

export async function saveMyModelAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  await architectGate(session, locale)
  const id = str(form, 'id')
  if (id && !isUuid(id)) redirect(withFlash(base(locale), 'err', 'not_found'))
  const page = id ? `${base(locale)}/${id}` : base(locale)

  const titleAr = str(form, 'title_ar')
  const titleFr = str(form, 'title_fr')
  const type = str(form, 'housing_type')
  const area = parseDecimal(str(form, 'area_m2'))
  const floors = whole(form, 'floors', 1, 5)
  const bedrooms = whole(form, 'bedrooms', 0, 20)
  const bathrooms = whole(form, 'bathrooms', 0, 20)
  if (titleAr.length < 2 || titleFr.length < 2) redirect(withFlash(page, 'err', 'name_required'))
  if (!HOUSING.includes(type)) redirect(withFlash(page, 'err', 'housing_type'))
  if (area === null || area <= 0 || area > 100000) redirect(withFlash(page, 'err', 'area_invalid'))
  if (floors === 'bad' || floors === null) redirect(withFlash(page, 'err', 'floors_invalid'))
  if (bedrooms === 'bad' || bathrooms === 'bad') redirect(withFlash(page, 'err', 'quantity_invalid'))

  const payload = {
    title_ar: titleAr.slice(0, 160),
    title_fr: titleFr.slice(0, 160),
    summary_ar: opt(form, 'summary_ar')?.slice(0, 1000) ?? null,
    summary_fr: opt(form, 'summary_fr')?.slice(0, 1000) ?? null,
    housing_type: type,
    area_m2: area,
    floors,
    bedrooms,
    bathrooms,
  }

  if (id) {
    const mine = await getMyModel(session.supplierId, id)
    if (!mine) redirect(withFlash(base(locale), 'err', 'not_found'))
    if (!editable(mine)) redirect(withFlash(page, 'err', 'design_locked'))
    const { error } = await sb().from('house_models').update({ ...payload, refuse_reason: null }).eq('id', id).eq('architect_id', session.supplierId)
    if (error) redirect(withFlash(page, 'err', 'generic'))
    revalidatePublic(page)
    redirect(withFlash(page, 'ok', 'saved'))
  }

  // العنوان العمومي يُشتقّ من العنوان الفرنسي، ومحارف من معرّف الشركة تمنع التصادم مع تصميم غيره
  const head = slugify(titleFr).slice(0, 44).replace(/-+$/, '') || 'conception'
  const slug = `${head}-${session.supplierId.replace(/-/g, '').slice(0, 4)}${Date.now().toString(36).slice(-4)}`
  const { data, error } = await sb()
    .from('house_models')
    .insert({ ...payload, slug, architect_id: session.supplierId, status: 'draft', sort: 500 })
    .select('id')
    .single()
  if (error || !data) redirect(withFlash(page, 'err', 'generic'))
  revalidatePublic(base(locale))
  redirect(withFlash(`${base(locale)}/${data.id}`, 'ok', 'design_created'))
}

export async function uploadMyModelImageAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  await architectGate(session, locale)
  const modelId = str(form, 'model_id')
  if (!isUuid(modelId)) redirect(withFlash(base(locale), 'err', 'not_found'))
  const page = `${base(locale)}/${modelId}`

  const kind = str(form, 'kind')
  if (!isModelImageKind(kind)) redirect(withFlash(page, 'err', 'kind_required'))
  const mine = await getMyModel(session.supplierId, modelId)
  if (!mine) redirect(withFlash(base(locale), 'err', 'not_found'))
  if (!editable(mine)) redirect(withFlash(page, 'err', 'design_locked'))
  if (mine.images.length >= MAX_IMAGES) redirect(withFlash(page, 'err', 'too_many_files'))

  const stored = await storeUpload('model', fileOf(form, 'file'))
  if (!stored.ok) redirect(withFlash(page, 'err', stored.error))
  const { error } = await sb()
    .from('house_model_images')
    .insert({ model_id: modelId, kind, storage_path: stored.file.path, mime: stored.file.mime, size_bytes: stored.file.size, sort: Math.max(0, ...mine.images.map((i) => i.sort)) + 10 })
  if (error) {
    await removeStored('model', stored.file.path)
    redirect(withFlash(page, 'err', 'generic'))
  }
  revalidatePublic(page)
  redirect(`${withFlash(page, 'ok', 'photo_added')}#images`)
}

export async function deleteMyModelImageAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  await architectGate(session, locale)
  const imageId = str(form, 'image_id')
  if (!isUuid(imageId)) redirect(withFlash(base(locale), 'err', 'not_found'))

  // الصورة تُقرن بتصميمه هو في نفس القراءة
  const { data: image } = await sb().from('house_model_images').select('id, model_id, storage_path, house_models!inner(architect_id, status, submitted_at)').eq('id', imageId).eq('house_models.architect_id', session.supplierId).maybeSingle()
  if (!image) redirect(withFlash(base(locale), 'err', 'not_found'))
  const page = `${base(locale)}/${image.model_id}`
  if (!editable(image.house_models as unknown as { status: string; submitted_at: string | null })) redirect(withFlash(page, 'err', 'design_locked'))

  const { error } = await sb().from('house_model_images').delete().eq('id', imageId)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await removeStored('model', image.storage_path as string)
  revalidatePublic(page)
  redirect(`${withFlash(page, 'ok', 'photo_removed')}#images`)
}

/** «ابعثه للمصادقة»: يبقى مسودّة عند الفريق إلى أن ينشره. تصميم بلا صورة لا يُبعث. */
export async function submitMyModelAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  await architectGate(session, locale)
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(base(locale), 'err', 'not_found'))
  const page = `${base(locale)}/${id}`

  const mine = await getMyModel(session.supplierId, id)
  if (!mine) redirect(withFlash(base(locale), 'err', 'not_found'))
  if (!editable(mine)) redirect(withFlash(page, 'err', 'design_locked'))
  if (mine.images.length === 0) redirect(withFlash(page, 'err', 'design_no_image'))

  const { error } = await sb().from('house_models').update({ submitted_at: new Date().toISOString(), refuse_reason: null }).eq('id', id).eq('architect_id', session.supplierId).eq('status', 'draft')
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(session, 'model.propose', 'house_model', id, { after: { ref: mine.ref } })
  revalidatePublic(page)
  revalidatePublic(base(locale))
  redirect(withFlash(page, 'ok', 'design_submitted'))
}
