'use server'

import { revalidatePublic } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { ownCompany, requireStaff } from '@/lib/auth'
import { isHousingType } from '@/lib/citizens'
import { parseDecimal } from '@/lib/format'
import { isUuid, opt, slugify, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { MODEL_SLUG, MODEL_STATUSES, isModelImageKind } from '@/lib/models'
import { fileOf, removeStored, storeUpload } from '@/lib/storage'
import { ARCHITECT_DESIGNS_MAX, ARCHITECTS_MAX, PARTNERS_MAX, STORIES_MAX } from '@/lib/model-queries'
import { sb } from '@/lib/supabase'

/**
 * نماذج المساكن — أمثلة بصور 3D و2D حسب المساحة، تكتبها الإدارة وتنشرها.
 *
 * بصلاحية معالجة مطالب المواطنين، كالعروض السكنية: من يستقبل المطالب هو
 * من يعرض الأمثلة. والصفحة العمومية لا تعرض إلّا المنشور.
 */

const MAX_IMAGES = 12

const whole = (form: FormData, key: string, min: number, max: number): number | null | 'bad' => {
  const raw = str(form, key)
  if (!raw) return null
  const n = Number.parseInt(raw, 10)
  return Number.isFinite(n) && n >= min && n <= max ? n : 'bad'
}

export async function saveModelAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'citizens.models')
  const base = `/${locale}/admin/modeles`

  const id = str(form, 'id')
  if (id && !isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))
  const page = id ? `${base}/${id}` : base

  const titleAr = str(form, 'title_ar')
  const titleFr = str(form, 'title_fr')
  const type = str(form, 'housing_type')
  const area = parseDecimal(str(form, 'area_m2'))
  const floors = whole(form, 'floors', 1, 5)
  const bedrooms = whole(form, 'bedrooms', 0, 20)
  const bathrooms = whole(form, 'bathrooms', 0, 20)
  const sort = whole(form, 'sort', 0, 100000)
  // الرمز في عنوان الصفحة: يُكتب، أو يُشتقّ من العنوان الفرنسي
  const slug = str(form, 'slug') || slugify(titleFr)
  if (titleAr.length < 2 || titleFr.length < 2) redirect(withFlash(page, 'err', 'name_required'))
  if (!MODEL_SLUG.test(slug) || slug.length > 60) redirect(withFlash(page, 'err', 'code_invalid'))
  if (!isHousingType(type)) redirect(withFlash(page, 'err', 'housing_type'))
  if (area === null || area <= 0 || area > 100000) redirect(withFlash(page, 'err', 'area_invalid'))
  if (floors === 'bad' || floors === null) redirect(withFlash(page, 'err', 'floors_invalid'))
  if (bedrooms === 'bad' || bathrooms === 'bad' || sort === 'bad') redirect(withFlash(page, 'err', 'quantity_invalid'))

  // صاحب التصميم: شريكٌ مهنته «معماري»، أو لا أحد (نموذج من اللَّبنة)
  const architectId = str(form, 'architect_id')
  if (architectId) {
    const { data: architect } = isUuid(architectId) ? await sb().from('suppliers').select('id').eq('id', architectId).eq('trade', 'architecte').maybeSingle() : { data: null }
    if (!architect) redirect(withFlash(page, 'err', 'architect_gone'))
  }

  const payload = {
    slug,
    architect_id: architectId || null,
    title_ar: titleAr.slice(0, 160),
    title_fr: titleFr.slice(0, 160),
    summary_ar: opt(form, 'summary_ar'),
    summary_fr: opt(form, 'summary_fr'),
    housing_type: type,
    area_m2: area,
    floors,
    bedrooms,
    bathrooms,
    sort: sort ?? 0,
  }

  if (id) {
    const { error } = await sb().from('house_models').update(payload).eq('id', id)
    if (error) redirect(withFlash(page, 'err', error.code === '23505' ? 'code_taken' : 'generic'))
    await audit(actor, 'model.update', 'house_model', id)
    revalidatePublic(base)
    redirect(withFlash(page, 'ok', 'saved'))
  }

  const { data, error } = await sb()
    .from('house_models')
    .insert({ ...payload, created_by: actor.userId })
    .select('id, ref')
    .single()
  if (error || !data) redirect(withFlash(base, 'err', error?.code === '23505' ? 'code_taken' : 'generic'))
  await audit(actor, 'model.create', 'house_model', data.id, { after: { ref: data.ref } })
  revalidatePublic(base)
  redirect(withFlash(`${base}/${data.id}`, 'ok', 'model_created'))
}

/** النشر، إيقافه، والأرشفة. نموذج بلا صورة لا يُنشر: الصفحة قائمة على الصور. */
export async function setModelStatusAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'citizens.models')
  const base = `/${locale}/admin/modeles`
  const id = str(form, 'id')
  const to = str(form, 'to')
  if (!isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))
  const page = `${base}/${id}`
  if (!(MODEL_STATUSES as readonly string[]).includes(to)) redirect(withFlash(page, 'err', 'generic'))

  const { data: before } = await sb().from('house_models').select('status, slug, architect_id, house_model_images(id)').eq('id', id).maybeSingle()
  if (!before) redirect(withFlash(base, 'err', 'not_found'))
  // شركتو هو (الحساب الواحد، 26/11/2026): واحد آخر من الفريق يقرّر فيها
  if (ownCompany(actor, before.architect_id as string | null)) redirect(withFlash(page, 'err', 'own_company'))
  if (to === 'published' && ((before.house_model_images as unknown as { id: string }[]) ?? []).length === 0) redirect(withFlash(page, 'err', 'model_no_image'))

  const { error } = await sb()
    .from('house_models')
    .update({ status: to, ...(to === 'published' ? { published_at: new Date().toISOString() } : {}) })
    .eq('id', id)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, `model.${to}`, 'house_model', id, { before: { status: before.status }, after: { status: to } })
  revalidatePublic(base)
  revalidatePublic(`/${locale}/modeles`)
  redirect(withFlash(page, 'ok', to === 'published' ? 'model_published' : 'saved'))
}

/** تصميمٌ بعثه معماري يُردّ له بسبب: يرجع مسودّة عنده، يصحّحه ويبعثه من جديد */
export async function refuseModelProposalAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'citizens.models')
  const base = `/${locale}/admin/modeles`
  const id = str(form, 'id')
  const reason = str(form, 'reason')
  if (!isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))
  const page = `${base}/${id}`
  if (reason.length < 3) redirect(withFlash(page, 'err', 'reason_required'))

  const { data: model } = await sb().from('house_models').select('id, status, architect_id, submitted_at').eq('id', id).maybeSingle()
  if (!model) redirect(withFlash(base, 'err', 'not_found'))
  if (model.status !== 'draft' || !model.architect_id || !model.submitted_at) redirect(withFlash(page, 'err', 'generic'))

  const { error } = await sb().from('house_models').update({ submitted_at: null, refuse_reason: reason.slice(0, 400) }).eq('id', id).eq('status', 'draft')
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await audit(actor, 'model.refuse', 'house_model', id, { note: reason })
  revalidatePublic(base)
  redirect(withFlash(page, 'ok', 'design_refused'))
}

export async function uploadModelImageAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'citizens.models')
  const base = `/${locale}/admin/modeles`
  const modelId = str(form, 'model_id')
  if (!isUuid(modelId)) redirect(withFlash(base, 'err', 'not_found'))
  const page = `${base}/${modelId}`

  const kind = str(form, 'kind')
  if (!isModelImageKind(kind)) redirect(withFlash(page, 'err', 'kind_required'))
  const { data: model } = await sb().from('house_models').select('id, house_model_images(id, sort)').eq('id', modelId).maybeSingle()
  if (!model) redirect(withFlash(base, 'err', 'not_found'))
  const existing = (model.house_model_images as unknown as { id: string; sort: number }[]) ?? []
  if (existing.length >= MAX_IMAGES) redirect(withFlash(page, 'err', 'too_many_files'))

  const stored = await storeUpload('model', fileOf(form, 'file'))
  if (!stored.ok) redirect(withFlash(page, 'err', stored.error))

  const { error } = await sb()
    .from('house_model_images')
    .insert({ model_id: modelId, kind, storage_path: stored.file.path, mime: stored.file.mime, size_bytes: stored.file.size, sort: Math.max(0, ...existing.map((i) => i.sort)) + 10 })
  if (error) {
    await removeStored('model', stored.file.path)
    redirect(withFlash(page, 'err', 'generic'))
  }

  await audit(actor, 'model.image_add', 'house_model', modelId, { after: { kind } })
  revalidatePublic(page)
  redirect(`${withFlash(page, 'ok', 'photo_added')}#images`)
}

export async function deleteModelImageAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'citizens.models')
  const base = `/${locale}/admin/modeles`
  const imageId = str(form, 'image_id')
  if (!isUuid(imageId)) redirect(withFlash(base, 'err', 'not_found'))

  const { data: image } = await sb().from('house_model_images').select('id, model_id, kind, storage_path').eq('id', imageId).maybeSingle()
  if (!image) redirect(withFlash(base, 'err', 'not_found'))
  const page = `${base}/${image.model_id}`

  const { error } = await sb().from('house_model_images').delete().eq('id', imageId)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await removeStored('model', image.storage_path as string)

  await audit(actor, 'model.image_remove', 'house_model', image.model_id as string, { before: { kind: image.kind } })
  revalidatePublic(page)
  redirect(`${withFlash(page, 'ok', 'photo_removed')}#images`)
}

/**
 * كم نموذج في الصفحات العمومية (30/11/2026، سيف: «خلّي عدد النماذج في الصفحة الأولى يتبدّل من الإدارة»):
 * الصفحة الأولى (0 = الكلّ) وشريط «آخر النماذج» فوق المعرض (0 = بلا شريط).
 */
export async function saveModelSettingsAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'citizens.models')
  const page = `/${locale}/admin/modeles`
  const count = (key: string): number | null => {
    const raw = str(form, key)
    return /^\d{1,3}$/.test(raw) && Number(raw) <= 200 ? Number(raw) : null
  }
  const home = count('home_count')
  const latest = count('latest_count')
  // تصاور «أفكار للديكور» في الصفحة الأولى (30/11/2026، «خلّي عدد التصاور في الصفحة الأولى يتبدّل من الإدارة»)
  const ideasRaw = count('ideas_count')
  const ideas = ideasRaw !== null && ideasRaw <= 40 ? ideasRaw : null
  // قصص النجاح في الصفحة الأولى (03/12/2026، «خلّي عدد قصص النجاح في الصفحة الأولى يتبدّل من الإدارة»)
  const storiesRaw = count('stories_count')
  const stories = storiesRaw !== null && storiesRaw <= STORIES_MAX ? storiesRaw : null
  // شعارات «شركاء اللَّبنة» في الصفحة الأولى (03/12/2026، «خلّي عدد الشركاء في الصفحة الأولى يتبدّل من الإدارة»)
  const partnersRaw = count('partners_count')
  const partners = partnersRaw !== null && partnersRaw <= PARTNERS_MAX ? partnersRaw : null
  // سطر «اختر معماريك» في الصفحة الأولى (04/12/2026، «خلّي عدد المعماريين في الصفحة الأولى يتبدّل من الإدارة»)
  const architectsRaw = count('architects_count')
  const architects = architectsRaw !== null && architectsRaw <= ARCHITECTS_MAX ? architectsRaw : null
  // «تصاميمه» في صفحة كلّ معماري (04/12/2026، «خلّي عدد النماذج في صفحة المعماريين يتبدّل من الإدارة»)
  const designsRaw = count('architect_designs_count')
  const designs = designsRaw !== null && designsRaw <= ARCHITECT_DESIGNS_MAX ? designsRaw : null
  if (home === null || latest === null || ideas === null || stories === null || partners === null || architects === null || designs === null) redirect(`${withFlash(page, 'err', 'quantity_invalid')}#model-settings`)

  const { data: before } = await sb().from('model_settings').select('home_count, latest_count, ideas_count, stories_count, partners_count, architects_count, architect_designs_count').eq('id', true).maybeSingle()
  const { error } = await sb()
    .from('model_settings')
    .upsert({ id: true, home_count: home, latest_count: latest, ideas_count: ideas, stories_count: stories, partners_count: partners, architects_count: architects, architect_designs_count: designs, updated_by: actor.userId, updated_at: new Date().toISOString() })
  if (error) redirect(`${withFlash(page, 'err', 'generic')}#model-settings`)

  await audit(actor, 'model.settings', 'house_model', null, { before, after: { home_count: home, latest_count: latest, ideas_count: ideas, stories_count: stories, partners_count: partners, architects_count: architects, architect_designs_count: designs } })
  revalidatePublic(`/${locale}`)
  revalidatePublic(`/${locale}/modeles`)
  redirect(`${withFlash(page, 'ok', 'saved')}#model-settings`)
}
