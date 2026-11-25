'use server'

import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { isHousingType } from '@/lib/citizens'
import { parseDecimal } from '@/lib/format'
import { isUuid, opt, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { fileOf, removeStored, storeUpload } from '@/lib/storage'
import { sb } from '@/lib/supabase'

/**
 * العروض السكنية (§2.1 · §12.1) — تكتبها الإدارة وتنشرها.
 *
 * بصلاحية معالجة مطالب المواطنين: من يستقبل المطالب هو من يكتب ما تُعرض
 * عليه. والصفحة العمومية لا تعرض إلّا المنشور: المسودّة والمؤرشَف شأن داخلي.
 */

const STATUSES = ['draft', 'published', 'archived'] as const

export async function saveOfferAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'citizens.models')
  const base = `/${locale}/admin/offres`

  const id = str(form, 'id')
  if (id && !isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))
  const page = id ? `${base}/${id}` : base

  const titleAr = str(form, 'title_ar')
  const titleFr = str(form, 'title_fr')
  const type = str(form, 'housing_type')
  const governorate = str(form, 'governorate_code')
  const level = str(form, 'finishing_level_code')
  const areaRaw = str(form, 'area_m2')
  const roomsRaw = str(form, 'rooms')
  const priceRaw = str(form, 'price_from')
  const area = areaRaw ? parseDecimal(areaRaw) : null
  const rooms = roomsRaw ? Number.parseInt(roomsRaw, 10) : null
  const price = priceRaw ? parseDecimal(priceRaw) : null
  if (titleAr.length < 2 || titleFr.length < 2) redirect(withFlash(page, 'err', 'name_required'))
  if (!isHousingType(type)) redirect(withFlash(page, 'err', 'housing_type'))
  if (!governorate) redirect(withFlash(page, 'err', 'zone_required'))
  if (areaRaw && (area === null || area <= 0 || area > 100000)) redirect(withFlash(page, 'err', 'area_invalid'))
  if (rooms !== null && (!Number.isFinite(rooms) || rooms < 0 || rooms > 50)) redirect(withFlash(page, 'err', 'quantity_invalid'))
  if (priceRaw && (price === null || price > 1_000_000_000)) redirect(withFlash(page, 'err', 'amount_invalid'))

  const { data: gov } = await sb().from('governorates').select('code').eq('code', governorate).maybeSingle()
  if (!gov) redirect(withFlash(page, 'err', 'zone_required'))

  const payload: Record<string, unknown> = {
    title_ar: titleAr.slice(0, 160),
    title_fr: titleFr.slice(0, 160),
    summary_ar: opt(form, 'summary_ar'),
    summary_fr: opt(form, 'summary_fr'),
    housing_type: type,
    governorate_code: governorate,
    locality: opt(form, 'locality'),
    area_m2: area,
    rooms,
    finishing_level_code: level || null,
    price_from: price,
  }

  // الصورة اختيارية؛ الجديدة تعوّض القديمة
  const file = fileOf(form, 'photo')
  let previous: string | null = null
  if (file) {
    const stored = await storeUpload('offer', file)
    if (!stored.ok) redirect(withFlash(page, 'err', stored.error))
    payload.photo_path = stored.file.path
    payload.photo_mime = stored.file.mime
    if (id) {
      const { data: before } = await sb().from('housing_offers').select('photo_path').eq('id', id).maybeSingle()
      previous = (before?.photo_path as string | null) ?? null
    }
  }

  if (id) {
    const { error } = await sb().from('housing_offers').update(payload).eq('id', id)
    if (error) {
      if (file) await removeStored('offer', payload.photo_path as string)
      redirect(withFlash(page, 'err', 'generic'))
    }
    if (previous) await removeStored('offer', previous)
    await audit(actor, 'offer.update', 'housing_offer', id)
    revalidatePath(base)
    redirect(withFlash(page, 'ok', 'saved'))
  }

  const { data, error } = await sb()
    .from('housing_offers')
    .insert({ ...payload, created_by: actor.userId })
    .select('id, ref')
    .single()
  if (error || !data) {
    if (file) await removeStored('offer', payload.photo_path as string)
    redirect(withFlash(base, 'err', 'generic'))
  }
  await audit(actor, 'offer.create', 'housing_offer', data.id, { after: { ref: data.ref } })
  revalidatePath(base)
  redirect(withFlash(`${base}/${data.id}`, 'ok', 'offer_created'))
}

/** النشر، إيقافه، والأرشفة: قرارٌ ظاهر — العرض المنشور يراه الجميع */
export async function setOfferStatusAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'citizens.models')
  const base = `/${locale}/admin/offres`
  const id = str(form, 'id')
  const to = str(form, 'to')
  if (!isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))
  const page = `${base}/${id}`
  if (!(STATUSES as readonly string[]).includes(to)) redirect(withFlash(page, 'err', 'generic'))

  const { data: before } = await sb().from('housing_offers').select('status').eq('id', id).maybeSingle()
  if (!before) redirect(withFlash(base, 'err', 'not_found'))

  const { error } = await sb()
    .from('housing_offers')
    .update({ status: to, ...(to === 'published' ? { published_at: new Date().toISOString() } : {}) })
    .eq('id', id)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, `offer.${to}`, 'housing_offer', id, { before: { status: before.status }, after: { status: to } })
  revalidatePath(base)
  revalidatePath(`/${locale}/offres`)
  redirect(withFlash(page, 'ok', to === 'published' ? 'offer_published' : 'saved'))
}
