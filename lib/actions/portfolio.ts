'use server'

import { revalidatePublic } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireSupplier } from '@/lib/auth'
import { isUuid, opt, str, withFlash } from '@/lib/form'
import { frenchField } from '@/lib/french-text'
import { toLocale } from '@/lib/i18n'
import { getRunningPack } from '@/lib/partner-queries'
import {
  catalogAllowance,
  cleanArchitectRoles,
  collectionAllowance,
  isPortfolioCategory,
  partnerSpaceOf,
  portfolioProjectAllowance,
  projectPhotoAllowance,
  refProjectAllowance,
} from '@/lib/partners'
import { fileOf, removeStored, storeUpload } from '@/lib/storage'
import { sb } from '@/lib/supabase'

/**
 * عمليات ملفّ أعمال المعماري (مجموعات ومشاريع بدور المعماري) وكاتالوجات ومشاريع المزوّد المرجعية.
 * معرّف الشركة من الجلسة دائماً، وكلّ سقف يُفحص من الباك الجاري قبل الإدخال.
 */

const intOrNull = (raw: string, min: number, max: number): number | null => {
  if (!raw) return null
  const n = Number.parseInt(raw, 10)
  return Number.isFinite(n) && n >= min && n <= max ? n : null
}

async function myTrade(supplierId: string): Promise<string | null> {
  const { data } = await sb().from('suppliers').select('trade').eq('id', supplierId).maybeSingle()
  return (data?.trade as string | null) ?? null
}

// ─────────────────────────────────────────── مجموعات ملفّ أعمال المعماري

export async function createCollectionAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/portfolio`
  if (partnerSpaceOf(await myTrade(session.supplierId)) !== 'architect') redirect(withFlash(page, 'err', 'not_found'))

  const name = str(form, 'name').slice(0, 80)
  const category = str(form, 'category')
  if (name.length < 2) redirect(withFlash(page, 'err', 'name_required'))
  if (!isPortfolioCategory(category)) redirect(withFlash(page, 'err', 'kind_required'))

  const [pack, { count }] = await Promise.all([
    getRunningPack(session.supplierId),
    sb().from('architect_collections').select('id', { count: 'exact', head: true }).eq('supplier_id', session.supplierId),
  ])
  if ((count ?? 0) >= collectionAllowance(pack)) redirect(withFlash(page, 'err', 'collection_limit'))

  const { data, error } = await sb()
    .from('architect_collections')
    .insert({
      supplier_id: session.supplierId,
      name,
      name_fr: frenchField(form, 'name_fr', 80),
      category,
      sort: count ?? 0,
    })
    .select('id')
    .single()
  if (error || !data) redirect(withFlash(page, 'err', 'generic'))

  await audit(session, 'portfolio.collection_create', 'architect_collection', data.id as string, { after: { name, category } })
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'collection_created'))
}

export async function deleteCollectionAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/portfolio`
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(page, 'err', 'not_found'))

  const { error } = await sb().from('architect_collections').delete().eq('id', id).eq('supplier_id', session.supplierId)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(session, 'portfolio.collection_delete', 'architect_collection', id)
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'deleted'))
}

// ─────────────────────────────────────────── كاتالوجات المزوّد

export async function createCatalogAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/articles`
  if (partnerSpaceOf(await myTrade(session.supplierId)) !== 'supplier') redirect(withFlash(page, 'err', 'not_found'))

  const name = str(form, 'name').slice(0, 80)
  if (name.length < 2) redirect(withFlash(page, 'err', 'name_required'))

  const [pack, { count }] = await Promise.all([
    getRunningPack(session.supplierId),
    sb().from('supplier_catalogs').select('id', { count: 'exact', head: true }).eq('supplier_id', session.supplierId),
  ])
  if ((count ?? 0) >= catalogAllowance(pack)) redirect(withFlash(page, 'err', 'catalog_limit'))

  const { data, error } = await sb()
    .from('supplier_catalogs')
    .insert({
      supplier_id: session.supplierId,
      name,
      name_fr: frenchField(form, 'name_fr', 80),
      description: opt(form, 'description')?.slice(0, 400) ?? null,
      sort: count ?? 0,
    })
    .select('id')
    .single()
  if (error || !data) redirect(withFlash(page, 'err', 'generic'))

  await audit(session, 'supplier.catalog_create', 'supplier_catalog', data.id as string, { after: { name } })
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'catalog_created'))
}

export async function deleteCatalogAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/articles`
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(page, 'err', 'not_found'))

  const { error } = await sb().from('supplier_catalogs').delete().eq('id', id).eq('supplier_id', session.supplierId)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(session, 'supplier.catalog_delete', 'supplier_catalog', id)
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'deleted'))
}

// ─────────────────────────────────────────── مشاريع المعماري ومشاريع المزوّد المرجعية

export async function createPartnerProjectAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const space = partnerSpaceOf(await myTrade(session.supplierId))
  const kind = str(form, 'kind') === 'reference' ? 'reference' : 'portfolio'
  const page = kind === 'reference' ? `/${locale}/fournisseur/projets` : `/${locale}/fournisseur/portfolio`
  if (kind === 'portfolio' && space !== 'architect') redirect(withFlash(page, 'err', 'not_found'))
  if (kind === 'reference' && space !== 'supplier') redirect(withFlash(page, 'err', 'not_found'))

  const title = str(form, 'title').slice(0, 120)
  if (title.length < 2) redirect(withFlash(page, 'err', 'name_required'))

  const [pack, { count }] = await Promise.all([
    getRunningPack(session.supplierId),
    sb().from('partner_projects').select('id', { count: 'exact', head: true }).eq('supplier_id', session.supplierId).eq('kind', kind),
  ])
  const limit = kind === 'portfolio' ? portfolioProjectAllowance(pack) : refProjectAllowance(pack)
  if ((count ?? 0) >= limit) redirect(withFlash(page, 'err', 'project_limit'))

  const collectionRaw = str(form, 'collection_id')
  let collectionId: string | null = null
  if (kind === 'portfolio' && isUuid(collectionRaw)) {
    const { data: col } = await sb().from('architect_collections').select('id').eq('id', collectionRaw).eq('supplier_id', session.supplierId).maybeSingle()
    if (col) collectionId = col.id as string
  }

  const govRaw = str(form, 'governorate_code')
  const roles = kind === 'portfolio' ? cleanArchitectRoles(form.getAll('roles').map(String)) : []
  const supplyRaw = str(form, 'supply_mode')
  const supplyMode = kind === 'reference' ? (supplyRaw === 'supply_install' ? 'supply_install' : 'supply_only') : null

  const { data, error } = await sb()
    .from('partner_projects')
    .insert({
      supplier_id: session.supplierId,
      kind,
      collection_id: collectionId,
      title,
      title_fr: frenchField(form, 'title_fr', 120),
      summary: opt(form, 'summary')?.slice(0, 1200) ?? null,
      summary_fr: frenchField(form, 'summary_fr', 1200),
      governorate_code: govRaw || null,
      year: intOrNull(str(form, 'year'), 1980, 2035),
      area_m2: intOrNull(str(form, 'area_m2'), 10, 100000),
      roles,
      supply_mode: supplyMode,
      sort: count ?? 0,
    })
    .select('id')
    .single()
  if (error || !data) redirect(withFlash(page, 'err', 'generic'))

  await audit(session, kind === 'portfolio' ? 'portfolio.project_create' : 'supplier.ref_project_create', 'partner_project', data.id as string, {
    after: { title, kind, roles, supply_mode: supplyMode },
  })
  revalidatePublic(page)
  redirect(withFlash(`${page}#project-${data.id}`, 'ok', 'portfolio_project_created'))
}

export async function deletePartnerProjectAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const kind = str(form, 'kind') === 'reference' ? 'reference' : 'portfolio'
  const page = kind === 'reference' ? `/${locale}/fournisseur/projets` : `/${locale}/fournisseur/portfolio`
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(page, 'err', 'not_found'))

  const { data: photos } = await sb().from('partner_media').select('storage_path').eq('project_id', id).eq('supplier_id', session.supplierId)
  const { error } = await sb().from('partner_projects').delete().eq('id', id).eq('supplier_id', session.supplierId)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  for (const p of (photos ?? []) as { storage_path: string }[]) await removeStored('partner', p.storage_path)

  await audit(session, 'portfolio.project_delete', 'partner_project', id)
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'deleted'))
}

export async function uploadProjectPhotoAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const kind = str(form, 'kind') === 'reference' ? 'reference' : 'portfolio'
  const base = kind === 'reference' ? `/${locale}/fournisseur/projets` : `/${locale}/fournisseur/portfolio`
  const projectId = str(form, 'project_id')
  if (!isUuid(projectId)) redirect(withFlash(base, 'err', 'not_found'))
  const page = `${base}#project-${projectId}`

  const { data: project } = await sb().from('partner_projects').select('id, kind').eq('id', projectId).eq('supplier_id', session.supplierId).maybeSingle()
  if (!project) redirect(withFlash(base, 'err', 'not_found'))

  const [pack, { count }] = await Promise.all([
    getRunningPack(session.supplierId),
    sb().from('partner_media').select('id', { count: 'exact', head: true }).eq('project_id', projectId).eq('supplier_id', session.supplierId),
  ])
  const maxPhotos = project.kind === 'portfolio' ? projectPhotoAllowance(pack) : Math.max(6, pack?.max_article_photos ?? 6)
  if ((count ?? 0) >= maxPhotos) redirect(withFlash(page, 'err', 'photo_limit'))

  const stored = await storeUpload('partner', fileOf(form, 'photo'))
  if (!stored.ok) redirect(withFlash(page, 'err', stored.error))

  const { error } = await sb().from('partner_media').insert({
    supplier_id: session.supplierId,
    project_id: projectId,
    storage_path: stored.file.path,
    mime: stored.file.mime,
    size_bytes: stored.file.size,
    caption: opt(form, 'caption')?.slice(0, 120) ?? null,
    sort: count ?? 0,
  })
  if (error) {
    await removeStored('partner', stored.file.path)
    redirect(withFlash(page, 'err', 'generic'))
  }

  revalidatePublic(base)
  redirect(withFlash(page, 'ok', 'photo_added'))
}

export async function removeProjectPhotoAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const kind = str(form, 'kind') === 'reference' ? 'reference' : 'portfolio'
  const base = kind === 'reference' ? `/${locale}/fournisseur/projets` : `/${locale}/fournisseur/portfolio`
  const mediaId = str(form, 'media_id')
  if (!isUuid(mediaId)) redirect(withFlash(base, 'err', 'not_found'))

  const { data: media } = await sb()
    .from('partner_media')
    .select('id, project_id, storage_path')
    .eq('id', mediaId)
    .eq('supplier_id', session.supplierId)
    .not('project_id', 'is', null)
    .maybeSingle()
  if (!media) redirect(withFlash(base, 'err', 'not_found'))

  const { error } = await sb().from('partner_media').delete().eq('id', mediaId).eq('supplier_id', session.supplierId)
  if (error) redirect(withFlash(base, 'err', 'generic'))
  await removeStored('partner', media.storage_path as string)

  revalidatePublic(base)
  redirect(withFlash(`${base}#project-${media.project_id}`, 'ok', 'deleted'))
}
