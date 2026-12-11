import 'server-only'
import { getConstructionMethods } from '@/lib/construction-queries'
import { OPEN_PROJECT_STATUSES } from '@/lib/estimate-rules'
import { getActiveStaff, getFinishingLevels, getProjectTypes } from '@/lib/project-queries'
import { FILE_EMBED, fileEmbedFilters, type FileEmbed } from '@/lib/project-file-queries'
import { getGovernorates, safeSearch } from '@/lib/queries'
import { sb } from '@/lib/supabase'
import { requestMatches } from './files'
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

/**
 * Speed (09/12/2026, report #4): each file's facts come with the list (FILE_EMBED, with fileEmbedFilters), like «توّا»,
 * so getFileStepsOf needs no 7 more reads by `in project_id` and no last-report read per worksite (it was N+1).
 */
const COLUMNS = `id, ref, name, client_name, built_area_m2, status, created_at, contract_signed_on, contract_amount, project_type_code, project_types(name_ar, name_fr), governorates(name_ar, name_fr), technical_lead_id, lead:users!projects_technical_lead_id_fkey(full_name), ${FILE_EMBED}`

/** a row of the list: the card's columns and its file's facts */
export type ProjectListRow = ProjectCardRow & FileEmbed

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- PostgREST filter builder without generated types
type Filter = any
const searched = (query: Filter, q: string): Filter => (q ? query.or(`name.ilike.%${q}%,ref.ilike.%${q}%,client_name.ilike.%${q}%`) : query)

/**
 * One tab of the list (or one exact status, for old `?status=` links) and the size of each tab, in one wait:
 * the rows and their total come from the same query; the other two tabs are head counts.
 */
export async function getProjectList(input: { q: string; tab: ProjectTab; status: string | null }): Promise<{ rows: ProjectListRow[]; total: number; tabs: Record<ProjectTab, number> }> {
  const q = safeSearch(input.q)
  const base = () => sb().from('projects').select('id', { count: 'exact', head: true }).is('deleted_at', null)
  const tabCount = (tab: ProjectTab) => Promise.resolve(searched(base(), q).in('status', [...STATUSES_OF[tab]])).then(({ count }: { count: number | null }) => count ?? 0)
  let list: Filter = sb().from('projects').select(COLUMNS, { count: 'exact' }).is('deleted_at', null)
  list = searched(list, q)
  list = input.status ? list.eq('status', input.status) : list.in('status', [...STATUSES_OF[input.tab]])
  const [{ data, count }, ...counts] = await Promise.all([
    fileEmbedFilters(list).order('created_at', { ascending: false }).range(0, LIST_CAP - 1),
    ...PROJECT_TABS.map((tab) => (tab === input.tab && !input.status ? Promise.resolve(-1) : tabCount(tab))),
  ])
  const total = (count as number | null) ?? 0
  const tabs = Object.fromEntries(PROJECT_TABS.map((tab, i) => [tab, counts[i] === -1 ? total : (counts[i] as number)])) as Record<ProjectTab, number>
  return { rows: (data ?? []) as unknown as ProjectListRow[], total, tabs }
}

/** a request that has no project yet: a file at the first stage («المطلب») in «الملفّات» */
export type RequestCardRow = {
  id: string
  ref: string
  housing_type: string
  work_kind: string | null
  linear_meters: number | string | null
  space_kind: string | null
  status: string
  created_at: string
  assigned_to: string | null
  citizens: { full_name: string } | null
  governorates: Named | null
}

/**
 * The open requests without a project (not deleted, not refused or completed), newest first, searched by ref or client
 * name. One query; at most LIST_CAP.
 */
export async function getOpenRequests(q: string): Promise<RequestCardRow[]> {
  const { data } = await sb()
    .from('housing_requests')
    .select('id, ref, housing_type, work_kind, linear_meters, space_kind, status, created_at, assigned_to, citizens(full_name), governorates(name_ar, name_fr)')
    .is('deleted_at', null)
    .is('project_id', null)
    .not('status', 'in', '(refused,completed)')
    .order('created_at', { ascending: false })
    .limit(LIST_CAP)
  return ((data ?? []) as unknown as RequestCardRow[]).filter((r) => requestMatches(r, q))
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
  const [types, levels, governorates, staff, defaultVat, methods, bringers] = await Promise.all([getProjectTypes(), getFinishingLevels(), getGovernorates(), getActiveStaff(), getVatRate(), getConstructionMethods(false), getBringers()])
  return { types, levels, governorates, staff, defaultVat, methods, bringers }
}

/** «شكون جاب الحريف؟» (البريم، القطعة 2): ملفّات الموظّفين اللي مازالو يخدمو */
async function getBringers(): Promise<{ id: string; full_name: string }[]> {
  const { data } = await sb().from('staff_files').select('id, full_name').eq('status', 'active').order('full_name').limit(500)
  return (data ?? []) as { id: string; full_name: string }[]
}
