import 'server-only'
import type { ArchitectRole, PortfolioCategory } from '@/lib/partners'
import { sb } from '@/lib/supabase'

/**
 * قراءات ملفّ أعمال المعماري (مجموعات ومشاريع بدور المعماري) وكاتالوجات ومشاريع المزوّد المرجعية.
 * الصفحات العمومية تقرأ للمعلن الظاهر فقط، وفضاء الشريك يقرأ لشركته من الجلسة وحدها.
 */

export type ArchitectCollection = {
  id: string
  supplier_id: string
  name: string
  name_fr: string | null
  category: PortfolioCategory
  sort: number
}

export type SupplierCatalog = {
  id: string
  supplier_id: string
  name: string
  name_fr: string | null
  description: string | null
  sort: number
}

export type ProjectPhoto = {
  id: string
  project_id: string
  caption: string | null
  sort: number
}

export type PartnerProject = {
  id: string
  supplier_id: string
  kind: 'portfolio' | 'reference'
  collection_id: string | null
  title: string
  title_fr: string | null
  summary: string | null
  summary_fr: string | null
  governorate_code: string | null
  year: number | null
  area_m2: number | null
  roles: ArchitectRole[]
  supply_mode: 'supply_only' | 'supply_install' | null
  sort: number
  created_at: string
  photos: ProjectPhoto[]
}

export async function getArchitectCollections(supplierId: string, limit?: number): Promise<ArchitectCollection[]> {
  let q = sb().from('architect_collections').select('id, supplier_id, name, name_fr, category, sort').eq('supplier_id', supplierId).order('sort').order('created_at')
  if (limit !== undefined) q = q.limit(limit)
  const { data } = await q
  return (data ?? []) as ArchitectCollection[]
}

export async function getSupplierCatalogs(supplierId: string, limit?: number): Promise<SupplierCatalog[]> {
  let q = sb().from('supplier_catalogs').select('id, supplier_id, name, name_fr, description, sort').eq('supplier_id', supplierId).order('sort').order('created_at')
  if (limit !== undefined) q = q.limit(limit)
  const { data } = await q
  return (data ?? []) as SupplierCatalog[]
}

export async function getPartnerProjects(
  supplierId: string,
  kind: 'portfolio' | 'reference',
  limits?: { maxProjects?: number; maxPhotosPerProject?: number }
): Promise<PartnerProject[]> {
  let q = sb()
    .from('partner_projects')
    .select('id, supplier_id, kind, collection_id, title, title_fr, summary, summary_fr, governorate_code, year, area_m2, roles, supply_mode, sort, created_at')
    .eq('supplier_id', supplierId)
    .eq('kind', kind)
    .order('sort')
    .order('created_at', { ascending: false })
  if (limits?.maxProjects !== undefined) q = q.limit(limits.maxProjects)
  const { data } = await q
  const rows = (data ?? []) as Omit<PartnerProject, 'photos'>[]
  if (rows.length === 0) return []

  const ids = rows.map((r) => r.id)
  const { data: mediaData } = await sb()
    .from('partner_media')
    .select('id, project_id, caption, sort')
    .in('project_id', ids)
    .order('sort')
    .order('created_at')

  const byProject = new Map<string, ProjectPhoto[]>()
  for (const m of (mediaData ?? []) as ProjectPhoto[]) {
    const list = byProject.get(m.project_id) ?? []
    if (limits?.maxPhotosPerProject === undefined || list.length < limits.maxPhotosPerProject) {
      list.push(m)
      byProject.set(m.project_id, list)
    }
  }

  return rows.map((r) => ({
    ...r,
    roles: (r.roles ?? []) as ArchitectRole[],
    photos: byProject.get(r.id) ?? [],
  }))
}
