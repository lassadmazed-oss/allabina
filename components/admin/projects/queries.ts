import 'server-only'
import { getConstructionMethods } from '@/lib/construction-queries'
import { OPEN_PROJECT_STATUSES } from '@/lib/estimate-rules'
import { getActiveStaff, getFinishingLevels, getProjectTypes } from '@/lib/project-queries'
import { getGovernorates, safeSearch } from '@/lib/queries'
import { sb } from '@/lib/supabase'
import { getVatRate } from '@/lib/vat-settings'

/**
 * Reads for the projects list (V4, agent 3). New reads live here, not in the shared lib/*-queries.ts (TRACKS.md).
 */

type Named = { name_ar: string; name_fr: string }
export type ProjectCardRow = {
  id: string
  ref: string
  name: string
  client_name: string | null
  built_area_m2: number | null
  status: string
  created_at: string
  contract_signed_on: string | null
  contract_amount: number | string | null
  project_type_code: string | null
  project_types: Named | null
  governorates: Named | null
  /** the technical lead: an initials avatar in the card's corner, and the «مشاريعي» chip */
  technical_lead_id: string | null
  lead: { full_name: string } | null
}

/** the three tabs of the list: work in progress, handed over, archived */
export const PROJECT_TABS = ['open', 'done', 'archived'] as const
export type ProjectTab = (typeof PROJECT_TABS)[number]
const STATUSES_OF: Record<ProjectTab, readonly string[]> = { open: OPEN_PROJECT_STATUSES, done: ['done'], archived: ['archived'] }

/** the list reads up to this many projects of a tab, to know each one's step (the stage chips count them) */
export const LIST_CAP = 200

const COLUMNS =
  'id, ref, name, client_name, built_area_m2, status, created_at, contract_signed_on, contract_amount, project_type_code, project_types(name_ar, name_fr), governorates(name_ar, name_fr), technical_lead_id, lead:users!projects_technical_lead_id_fkey(full_name)'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- PostgREST filter builder without generated types
type Filter = any
const searched = (query: Filter, q: string): Filter => (q ? query.or(`name.ilike.%${q}%,ref.ilike.%${q}%,client_name.ilike.%${q}%`) : query)

/**
 * One tab of the list (or one exact status, for old `?status=` links) and the size of each tab, in one wait:
 * the rows and their total come from the same query; the other two tabs are head counts.
 */
export async function getProjectList(input: { q: string; tab: ProjectTab; status: string | null }): Promise<{ rows: ProjectCardRow[]; total: number; tabs: Record<ProjectTab, number> }> {
  const q = safeSearch(input.q)
  const base = () => sb().from('projects').select('id', { count: 'exact', head: true }).is('deleted_at', null)
  const tabCount = (tab: ProjectTab) => Promise.resolve(searched(base(), q).in('status', [...STATUSES_OF[tab]])).then(({ count }: { count: number | null }) => count ?? 0)
  let list: Filter = sb().from('projects').select(COLUMNS, { count: 'exact' }).is('deleted_at', null)
  list = searched(list, q)
  list = input.status ? list.eq('status', input.status) : list.in('status', [...STATUSES_OF[input.tab]])
  const [{ data, count }, ...counts] = await Promise.all([
    list.order('created_at', { ascending: false }).range(0, LIST_CAP - 1),
    ...PROJECT_TABS.map((tab) => (tab === input.tab && !input.status ? Promise.resolve(-1) : tabCount(tab))),
  ])
  const total = (count as number | null) ?? 0
  const tabs = Object.fromEntries(PROJECT_TABS.map((tab, i) => [tab, counts[i] === -1 ? total : (counts[i] as number)])) as Record<ProjectTab, number>
  return { rows: (data ?? []) as unknown as ProjectCardRow[], total, tabs }
}

/** the latest worksite photo of each project (view project_covers, migration 20270407090000) */
export async function getProjectCovers(ids: readonly string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map()
  const { data } = await sb().from('project_covers').select('project_id, media_id').in('project_id', [...ids])
  return new Map(((data ?? []) as { project_id: string; media_id: string }[]).map((c) => [c.project_id, c.media_id]))
}

/**
 * What the project form needs (new project on the list, edit on the file): read only when its sheet is open
 * (`?nouveau=1`, `?modifier=1`), in one wait.
 */
export async function getProjectFormData() {
  const [types, levels, governorates, staff, defaultVat, methods] = await Promise.all([getProjectTypes(), getFinishingLevels(), getGovernorates(), getActiveStaff(), getVatRate(), getConstructionMethods(false)])
  return { types, levels, governorates, staff, defaultVat, methods }
}
