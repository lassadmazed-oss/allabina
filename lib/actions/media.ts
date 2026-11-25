'use server'

import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { titleFromFilename } from '@/lib/files'
import { isUuid, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { fileOf, removeStored, storeUpload } from '@/lib/storage'
import { sb } from '@/lib/supabase'

/**
 * صور الموادّ وبطاقاتها التقنية، من جهة الإدارة — §3.3 و§10.3.
 * الملفّ يُفحص ثمّ يُخزَّن ثمّ يُسجَّل؛ وإن تعذّر التسجيل مُحي من التخزين:
 * لا ملفّ بلا سطر يشهد عليه.
 */

const MAX_PHOTOS = 8
const MAX_DOCUMENTS = 10

async function materialOf(id: string): Promise<{ id: string } | null> {
  if (!isUuid(id)) return null
  const { data } = await sb().from('materials').select('id').eq('id', id).maybeSingle()
  return data
}

export async function uploadMaterialPhotoAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'catalog.materials')
  const base = `/${locale}/admin/materiaux`
  const materialId = str(form, 'material_id')
  const page = `${base}/${materialId}`

  if (!(await materialOf(materialId))) redirect(withFlash(base, 'err', 'not_found'))

  const { count } = await sb().from('material_images').select('id', { count: 'exact', head: true }).eq('material_id', materialId)
  if ((count ?? 0) >= MAX_PHOTOS) redirect(withFlash(page, 'err', 'too_many_files'))

  const stored = await storeUpload('photo', fileOf(form, 'file'))
  if (!stored.ok) redirect(withFlash(page, 'err', stored.error))

  const { data, error } = await sb()
    .from('material_images')
    .insert({
      material_id: materialId,
      storage_path: stored.file.path,
      mime: stored.file.mime,
      size_bytes: stored.file.size,
      // أوّل صورة هي الرئيسية
      is_primary: (count ?? 0) === 0,
      sort: count ?? 0,
      uploaded_by: actor.userId,
    })
    .select('id')
    .single()
  if (error || !data) {
    await removeStored('photo', stored.file.path)
    redirect(withFlash(page, 'err', 'generic'))
  }

  await audit(actor, 'material.photo_add', 'material', materialId, { after: { image: data.id, size: stored.file.size } })
  revalidatePath(base)
  redirect(withFlash(page, 'ok', 'photo_added'))
}

export async function setPrimaryPhotoAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'catalog.materials')
  const base = `/${locale}/admin/materiaux`
  const materialId = str(form, 'material_id')
  const page = `${base}/${materialId}`
  const imageId = Number.parseInt(str(form, 'image_id'), 10)
  if (!isUuid(materialId) || !Number.isFinite(imageId)) redirect(withFlash(base, 'err', 'not_found'))

  // الصورة من هذه المادّة، لا من غيرها
  const { data: image } = await sb().from('material_images').select('id').eq('id', imageId).eq('material_id', materialId).maybeSingle()
  if (!image) redirect(withFlash(page, 'err', 'not_found'))

  const { error } = await sb().rpc('set_primary_material_image', { p_image: imageId })
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, 'material.photo_primary', 'material', materialId, { after: { image: imageId } })
  revalidatePath(base)
  redirect(withFlash(page, 'ok', 'saved'))
}

export async function deleteMaterialPhotoAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'catalog.materials')
  const base = `/${locale}/admin/materiaux`
  const materialId = str(form, 'material_id')
  const page = `${base}/${materialId}`
  const imageId = Number.parseInt(str(form, 'image_id'), 10)
  if (!isUuid(materialId) || !Number.isFinite(imageId)) redirect(withFlash(base, 'err', 'not_found'))

  const { data: image } = await sb()
    .from('material_images')
    .select('id, storage_path, is_primary')
    .eq('id', imageId)
    .eq('material_id', materialId)
    .maybeSingle()
  if (!image) redirect(withFlash(page, 'err', 'not_found'))

  const { error } = await sb().from('material_images').delete().eq('id', imageId)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await removeStored('photo', image.storage_path)

  // الرئيسية حُذفت ← التي بعدها تصير رئيسية
  if (image.is_primary) {
    const { data: next } = await sb()
      .from('material_images')
      .select('id')
      .eq('material_id', materialId)
      .order('sort')
      .order('id')
      .limit(1)
      .maybeSingle()
    if (next) await sb().rpc('set_primary_material_image', { p_image: next.id })
  }

  await audit(actor, 'material.photo_remove', 'material', materialId, { before: { image: imageId } })
  revalidatePath(base)
  redirect(withFlash(page, 'ok', 'photo_removed'))
}

export async function uploadMaterialDocumentAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'catalog.materials')
  const base = `/${locale}/admin/materiaux`
  const materialId = str(form, 'material_id')
  const page = `${base}/${materialId}`

  if (!(await materialOf(materialId))) redirect(withFlash(base, 'err', 'not_found'))

  const { count } = await sb()
    .from('material_documents')
    .select('id', { count: 'exact', head: true })
    .eq('material_id', materialId)
    .is('supplier_id', null)
  if ((count ?? 0) >= MAX_DOCUMENTS) redirect(withFlash(page, 'err', 'too_many_files'))

  const file = fileOf(form, 'file')
  const stored = await storeUpload('document', file)
  if (!stored.ok) redirect(withFlash(page, 'err', stored.error))

  const title = str(form, 'title').slice(0, 120) || titleFromFilename(file?.name ?? '') || 'Fiche technique'
  const { data, error } = await sb()
    .from('material_documents')
    .insert({
      material_id: materialId,
      supplier_id: null,
      title,
      storage_path: stored.file.path,
      mime: stored.file.mime,
      size_bytes: stored.file.size,
      uploaded_by: actor.userId,
    })
    .select('id')
    .single()
  if (error || !data) {
    await removeStored('document', stored.file.path)
    redirect(withFlash(page, 'err', 'generic'))
  }

  await audit(actor, 'material.document_add', 'material', materialId, { after: { document: data.id, title } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'document_added'))
}

/** الإدارة تحذف أيّ وثيقة على المادّة — وثيقتها أو وثيقة مزوّد */
export async function deleteMaterialDocumentAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'catalog.materials')
  const base = `/${locale}/admin/materiaux`
  const materialId = str(form, 'material_id')
  const page = `${base}/${materialId}`
  const documentId = str(form, 'document_id')
  if (!isUuid(materialId) || !isUuid(documentId)) redirect(withFlash(base, 'err', 'not_found'))

  const { data: doc } = await sb()
    .from('material_documents')
    .select('id, title, storage_path, supplier_id')
    .eq('id', documentId)
    .eq('material_id', materialId)
    .maybeSingle()
  if (!doc) redirect(withFlash(page, 'err', 'not_found'))

  const { error } = await sb().from('material_documents').delete().eq('id', documentId)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await removeStored('document', doc.storage_path)

  await audit(actor, 'material.document_remove', 'material', materialId, {
    before: { document: documentId, title: doc.title, supplier_id: doc.supplier_id },
  })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'document_removed'))
}
