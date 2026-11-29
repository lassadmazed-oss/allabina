import 'server-only'
import { sb } from '@/lib/supabase'
import type { BordereauItem } from '@/lib/bordereau'

/** الميتري — قراءة للفريق وحده (lib/metres.ts) */

export type MetreRow = {
  id: string
  ref: string
  project_id: string
  title: string
  kind: string
  status: string
  plan_document_id: string | null
  notes: string | null
  estimate_id: string | null
  /** ميتري «خدمة» متاع إصدار ديفي يتحضّر في الجدول (29/11/2026) */
  version_id: string | null
  created_at: string
  validated_at: string | null
  creator: { full_name: string } | null
  validator: { full_name: string } | null
}

export type MetreLine = {
  id: string
  work_item_id: string | null
  work_category_id: string
  code: string | null
  designation: string
  unit: string
  /** null = «كمّية ناقصة» في «حضّر الديفي»؛ 0 = «ما يلزمش» (28/11/2026) */
  quantity: number | null
  /** سوم البيع للوحدة دون أداء، للمشروع هذا وحدو */
  sale_rate: number | null
  detail: string | null
  source: string
  sort: number
}

const SELECT =
  'id, ref, project_id, title, kind, status, plan_document_id, notes, estimate_id, version_id, created_at, validated_at, creator:users!metres_created_by_fkey(full_name), validator:users!metres_validated_by_fkey(full_name)'

/** ميتريات مشروع، الأحدث أوّلاً، مع عدد سطورها */
export async function getProjectMetres(projectId: string): Promise<(MetreRow & { lines: number })[]> {
  const { data } = await sb().from('metres').select(`${SELECT}, metre_lines(count)`).eq('project_id', projectId).order('created_at', { ascending: false })
  return ((data ?? []) as unknown as (MetreRow & { metre_lines: { count: number }[] })[]).map(({ metre_lines, ...m }) => ({
    ...m,
    lines: metre_lines?.[0]?.count ?? 0,
  }))
}

/** المشروع كيما يتكتب فوق «حضّر الديفي» (الماكيت 29/11/2026: «دار فردية • 100 م² • صفاقس · PRJ-0100») */
export type MetreProject = {
  id: string
  ref: string
  name: string
  work_scope: string[] | null
  project_type_code: string | null
  governorate_code: string | null
  built_area_m2: number | null
}

export async function loadMetre(id: string): Promise<{ metre: MetreRow; lines: MetreLine[]; project: MetreProject } | null> {
  const { data } = await sb().from('metres').select(SELECT).eq('id', id).maybeSingle()
  if (!data) return null
  const metre = data as unknown as MetreRow
  const [{ data: lineData }, { data: project }] = await Promise.all([
    sb().from('metre_lines').select('id, work_item_id, work_category_id, code, designation, unit, quantity, sale_rate, detail, source, sort').eq('metre_id', id).order('sort').order('created_at'),
    sb().from('projects').select('id, ref, name, work_scope, project_type_code, governorate_code, built_area_m2').eq('id', metre.project_id).maybeSingle(),
  ])
  if (!project) return null
  return {
    metre,
    lines: ((lineData ?? []) as MetreLine[]).map((l) => ({ ...l, quantity: l.quantity === null ? null : Number(l.quantity), sale_rate: l.sale_rate === null ? null : Number(l.sale_rate) })),
    project: { ...(project as MetreProject), built_area_m2: project.built_area_m2 === null ? null : Number(project.built_area_m2) },
  }
}

/** البنود المفعّلة في المكتبة، بترتيبها — لاختيار بندٍ يُضاف */
export async function getActiveWorkItems(): Promise<{ id: string; code: string; work_category_id: string; name_ar: string; name_fr: string; unit: string }[]> {
  const { data } = await sb().from('work_items').select('id, code, work_category_id, name_ar, name_fr, unit').eq('is_active', true).order('sort')
  return (data ?? []) as { id: string; code: string; work_category_id: string; name_ar: string; name_fr: string; unit: string }[]
}

/**
 * البوردرو (28/11/2026): البنود المفعّلة بأسوامها و«ما يشملش»، وهامش الشركة — نفس اللي يستعملو الديفي.
 * الأسوام أرقام (numeric يجي نصّ من القاعدة).
 */
export async function getBordereauLibrary(): Promise<{ items: BordereauItem[]; margin_rate: number }> {
  const [{ data }, { data: settings }] = await Promise.all([
    sb()
      .from('work_items')
      .select('id, code, work_category_id, unit, name_ar, name_fr, excludes_ar, excludes_fr, labor_min, labor_max, labor_rate, supply_min, supply_max, supply_rate, supply_provisional')
      .eq('is_active', true)
      .order('sort'),
    sb().from('estimate_settings').select('margin_rate').eq('id', true).maybeSingle(),
  ])
  const n = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : Number(v))
  const items = ((data ?? []) as Record<string, unknown>[]).map((w) => ({
    id: w.id as string,
    code: w.code as string,
    work_category_id: w.work_category_id as string,
    unit: w.unit as string,
    name_ar: w.name_ar as string,
    name_fr: w.name_fr as string,
    excludes_ar: (w.excludes_ar as string | null) ?? null,
    excludes_fr: (w.excludes_fr as string | null) ?? null,
    labor_min: n(w.labor_min),
    labor_max: n(w.labor_max),
    labor_rate: n(w.labor_rate),
    supply_min: n(w.supply_min),
    supply_max: n(w.supply_max),
    supply_rate: n(w.supply_rate),
    supply_provisional: Boolean(w.supply_provisional),
  }))
  return { items, margin_rate: Number(settings?.margin_rate ?? 0) }
}

/** «ما يشملش» لبنود الديفي، من المكتبة (28/11/2026): الحريف يعرف وين يوقف كلّ سطر */
export async function getItemExcludes(workItemIds: readonly (string | null)[], locale: string): Promise<Record<string, string>> {
  const ids = [...new Set(workItemIds.filter((x): x is string => !!x))]
  if (ids.length === 0) return {}
  const { data } = await sb().from('work_items').select('id, excludes_ar, excludes_fr').in('id', ids)
  const out: Record<string, string> = {}
  for (const w of (data ?? []) as { id: string; excludes_ar: string | null; excludes_fr: string | null }[]) {
    const text = locale === 'fr' ? w.excludes_fr : w.excludes_ar
    if (text) out[w.id] = text
  }
  return out
}
