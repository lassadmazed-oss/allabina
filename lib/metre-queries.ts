import 'server-only'
import { sb } from '@/lib/supabase'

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
  quantity: number
  detail: string | null
  source: string
  sort: number
}

const SELECT =
  'id, ref, project_id, title, kind, status, plan_document_id, notes, estimate_id, created_at, validated_at, creator:users!metres_created_by_fkey(full_name), validator:users!metres_validated_by_fkey(full_name)'

/** ميتريات مشروع، الأحدث أوّلاً، مع عدد سطورها */
export async function getProjectMetres(projectId: string): Promise<(MetreRow & { lines: number })[]> {
  const { data } = await sb().from('metres').select(`${SELECT}, metre_lines(count)`).eq('project_id', projectId).order('created_at', { ascending: false })
  return ((data ?? []) as unknown as (MetreRow & { metre_lines: { count: number }[] })[]).map(({ metre_lines, ...m }) => ({
    ...m,
    lines: metre_lines?.[0]?.count ?? 0,
  }))
}

export async function loadMetre(id: string): Promise<{ metre: MetreRow; lines: MetreLine[]; project: { id: string; ref: string; name: string; work_scope: string[] | null } } | null> {
  const { data } = await sb().from('metres').select(SELECT).eq('id', id).maybeSingle()
  if (!data) return null
  const metre = data as unknown as MetreRow
  const [{ data: lineData }, { data: project }] = await Promise.all([
    sb().from('metre_lines').select('id, work_item_id, work_category_id, code, designation, unit, quantity, detail, source, sort').eq('metre_id', id).order('sort').order('created_at'),
    sb().from('projects').select('id, ref, name, work_scope').eq('id', metre.project_id).maybeSingle(),
  ])
  if (!project) return null
  return {
    metre,
    lines: ((lineData ?? []) as MetreLine[]).map((l) => ({ ...l, quantity: Number(l.quantity) })),
    project: project as { id: string; ref: string; name: string; work_scope: string[] | null },
  }
}

/** البنود المفعّلة في المكتبة، بترتيبها — لاختيار بندٍ يُضاف */
export async function getActiveWorkItems(): Promise<{ id: string; code: string; work_category_id: string; name_ar: string; name_fr: string; unit: string }[]> {
  const { data } = await sb().from('work_items').select('id, code, work_category_id, name_ar, name_fr, unit').eq('is_active', true).order('sort')
  return (data ?? []) as { id: string; code: string; work_category_id: string; name_ar: string; name_fr: string; unit: string }[]
}
