import 'server-only'
import { cache } from 'react'
import { liveProjectId, REQUEST_PROJECT, type WithRequestProject } from '@/lib/client-bin'
import { finishesOpen } from '@/lib/finishes'
import { contractAmounts } from '@/lib/project-card'
import { getPhases, type Phase } from '@/lib/site-queries'
import { sb } from '@/lib/supabase'
import { overallOf, paymentsStatement, stageStates, type InstallmentIn, type PaymentIn, type StageView, type Statement } from '@/lib/client-space-calc'

/**
 * فضاء الحريف كيما «استوديو التصميم» (07/12/2026، C1–C4): كلّ قراءة بمعرّف ملفّ صاحب الجلسة — ما يتقرا حتّى
 * مشروع من العنوان. «مشروعي» = آخر مطلب عندو مشروع مربوط (`housing_requests.project_id`)، وإلّا آخر مطلب.
 *
 * الحريف يشوف: مبلغ العقد، المقبوض، المراحل، التقارير المصادق عليها وتصاورها، ومسؤول مشروعو. ما يشوفش: الكلفة،
 * المصاريف، الخدّامة، ولا التقارير اللي ما تصادقش عليها.
 */

export type ClientRequest = { id: string; ref: string; status: string; project_id: string | null; created_at: string }

export type ClientProject = {
  id: string
  ref: string
  name: string
  status: string
  contractTtc: number | null
  contractSignedOn: string | null
  contractRef: string | null
}

export type ClientNews = { date: string; phase_code: string | null; text: string | null; media: number }

export type ClientOverview = {
  request: ClientRequest | null
  requests: ClientRequest[]
  project: ClientProject | null
  stages: StageView<Phase>[]
  progress: number
  news: ClientNews | null
  photos: number
  statement: Statement | null
}

/** مطالب الحريف، الأحدث أوّلاً — a binned request is gone, a binned project counts as none (lib/client-bin.ts) */
export const getClientRequests = cache(async (citizenId: string): Promise<ClientRequest[]> => {
  const { data } = await sb()
    .from('housing_requests')
    .select(`id, ref, status, project_id, created_at, ${REQUEST_PROJECT}`)
    .eq('citizen_id', citizenId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
  return ((data ?? []) as unknown as (ClientRequest & WithRequestProject)[]).map((r) => ({ id: r.id, ref: r.ref, status: r.status, created_at: r.created_at, project_id: liveProjectId(r) }))
})

/** «مطلبي»: آخر واحد مربوط بمشروع، وإلّا الأخير */
export const mainRequestOf = (requests: readonly ClientRequest[]): ClientRequest | null => requests.find((r) => r.project_id) ?? requests[0] ?? null

async function projectOf(projectId: string): Promise<ClientProject | null> {
  const { data } = await sb()
    .from('projects')
    .select('id, ref, name, status, contract_amount, contract_tax_mode, contract_vat_rate, contract_signed_on, contract_ref')
    .eq('id', projectId)
    .is('deleted_at', null)
    .maybeSingle()
  if (!data) return null
  const contract = contractAmounts({
    amount: data.contract_amount === null ? null : Number(data.contract_amount),
    mode: data.contract_tax_mode as string,
    vatRate: Number(data.contract_vat_rate),
  })
  return {
    id: data.id as string,
    ref: data.ref as string,
    name: data.name as string,
    status: data.status as string,
    contractTtc: contract?.ttc ?? null,
    contractSignedOn: (data.contract_signed_on as string | null) ?? null,
    contractRef: (data.contract_ref as string | null) ?? null,
  }
}

/** آخر تقرير صادقت عليه الإدارة: النهار، المرحلة، أوّل سطر، وعدد تصاورو */
async function lastNewsOf(projectId: string): Promise<ClientNews | null> {
  const { data } = await sb()
    .from('site_reports')
    .select('id, report_date, phase_code')
    .eq('project_id', projectId)
    .eq('status', 'validated')
    .order('report_date', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (!data) return null
  const [{ data: entries }, { count }] = await Promise.all([
    sb().from('site_report_entries').select('body').eq('report_id', data.id).order('created_at').limit(5),
    sb().from('site_media').select('id', { count: 'exact', head: true }).eq('report_id', data.id).is('discarded_at', null),
  ])
  const text = ((entries ?? []) as { body: string | null }[]).map((e) => e.body?.trim()).find(Boolean) ?? null
  return { date: data.report_date as string, phase_code: (data.phase_code as string | null) ?? null, text, media: count ?? 0 }
}

/** عدد التصاور والفيديوهات اللي يشوفها الحريف: متاع التقارير المصادق عليها، موش المنحّاة */
export async function clientMediaCount(projectId: string): Promise<number> {
  const { data: reports } = await sb().from('site_reports').select('id').eq('project_id', projectId).eq('status', 'validated').limit(2000)
  const ids = ((reports ?? []) as { id: string }[]).map((r) => r.id)
  if (ids.length === 0) return 0
  const { count } = await sb().from('site_media').select('id', { count: 'exact', head: true }).eq('project_id', projectId).in('report_id', ids).is('discarded_at', null)
  return count ?? 0
}

async function statementOf(project: ClientProject): Promise<Statement> {
  const [{ data: ins }, { data: pay }] = await Promise.all([
    sb().from('project_installments').select('id, label, amount, due_date, phase_code, sort').eq('project_id', project.id),
    sb().from('client_payments').select('id, installment_id, amount, paid_on, method, reference, cancelled_at').eq('project_id', project.id).order('paid_on').order('created_at'),
  ])
  const installments = ((ins ?? []) as InstallmentIn[]).map((r) => ({ ...r, amount: Number(r.amount), sort: Number(r.sort) }))
  const payments = ((pay ?? []) as PaymentIn[]).map((p) => ({ ...p, amount: Number(p.amount) }))
  return paymentsStatement(installments, payments, project.contractTtc)
}

const EMPTY = { project: null, stages: [], progress: 0, news: null, photos: 0, statement: null }

/** كلّ ما تحتاجو الأبواب الخمسة، بقراءات متوازية، مرّة في الطلب (القائمة والصفحة يتشاركوها) */
export const getClientOverview = cache(async (citizenId: string): Promise<ClientOverview> => {
  const requests = await getClientRequests(citizenId)
  const request = mainRequestOf(requests)
  const projectId = request?.project_id ?? null
  if (!projectId) return { request, requests, ...EMPTY }

  const [project, phases, { data: rows }, photos, news] = await Promise.all([
    projectOf(projectId),
    getPhases(),
    sb().from('project_phase_progress').select('phase_code, progress').eq('project_id', projectId),
    clientMediaCount(projectId),
    lastNewsOf(projectId),
  ])
  if (!project) return { request, requests, ...EMPTY }
  const stages = stageStates(phases, ((rows ?? []) as { phase_code: string; progress: number }[]).map((r) => ({ ...r, progress: Number(r.progress) })))
  const statement = await statementOf(project)
  return { request, requests, project, stages, progress: overallOf(stages), news, photos, statement }
})

export type ProjectLead = { name: string; phone: string | null }

/**
 * The «chef_projet» member's name and phone, as embedded from project_members: ONE place for one project (projectLeadOf)
 * and for many (projectChiefsOf, the client's cards). project_members has two links to users (user_id, added_by): a bare
 * `users(…)` embed was refused by PostgREST (PGRST201), the member was never found and the technical lead answered in
 * his place (09/12/2026). The embed names its link, the member's own (fix 10/12/2026, manager); the rows keep `users`.
 */
const CHIEF = 'users!project_members_user_id_fkey(full_name, phone)'
type Chief = { full_name: string; phone: string | null } | null

/** مسؤول المشروع اللي يجاوب الحريف: عضو الحضيرة بدور «رئيس مشروع»، وإلّا المسؤول التقني على المشروع */
export async function projectLeadOf(projectId: string): Promise<ProjectLead | null> {
  const { data } = await sb().from('project_members').select(CHIEF).eq('project_id', projectId).eq('site_role', 'chef_projet').limit(1)
  const member = ((data ?? []) as unknown as { users: { full_name: string; phone: string | null } | null }[])[0]?.users
  if (member?.full_name) return { name: member.full_name, phone: member.phone ?? null }
  const { data: project } = await sb().from('projects').select('lead:users!projects_technical_lead_id_fkey(full_name, phone)').eq('id', projectId).maybeSingle()
  const lead = (project?.lead ?? null) as unknown as { full_name: string; phone: string | null } | null
  return lead?.full_name ? { name: lead.full_name, phone: lead.phone ?? null } : null
}

/**
 * projectLeadOf's first step for many projects in ONE read (speed 09/12/2026, report #1 C1): each project's «chef_projet»
 * member — the first one found, as projectLeadOf's `.limit(1)`. The caller falls back to the technical lead, as it does.
 */
export async function projectChiefsOf(projectIds: readonly string[]): Promise<Map<string, Chief>> {
  const out = new Map<string, Chief>()
  if (projectIds.length === 0) return out
  const { data } = await sb().from('project_members').select(`project_id, ${CHIEF}`).in('project_id', [...projectIds]).eq('site_role', 'chef_projet')
  for (const row of (data ?? []) as unknown as { project_id: string; users: Chief }[]) if (!out.has(row.project_id)) out.set(row.project_id, row.users)
  return out
}

export type FinishRequest = {
  id: string
  ref: string
  status: string
  created_at: string
  housing_type: string
  work_kind: string | null
  linear_meters: number | null
  space_kind: string | null
  city: string | null
  governorate_code: string | null
  desired_area_m2: number | null
  floors: number | null
}

/** «لأيّا مشروع؟» (finishes per project, owner 08/12/2026): his requests that take finishes, the newest first */
export const getFinishRequests = cache(async (citizenId: string): Promise<FinishRequest[]> => {
  const { data } = await sb()
    .from('housing_requests')
    .select('id, ref, status, created_at, housing_type, work_kind, linear_meters, space_kind, city, governorate_code, desired_area_m2, floors')
    .eq('citizen_id', citizenId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
  return ((data ?? []) as FinishRequest[]).filter(finishesOpen)
})

/** عدد القطع في آخر لوحة اختيارات (المسودّة ولّا المبعوثة) — عدّاد باب «اختياراتي وحسابي» */
export const clientChoicesCount = cache(async (citizenId: string): Promise<number> => {
  // the cart he works on (the one he touched last: one open cart per request, 09/12/2026), else the newest he sent —
  // with its pieces counted in the same read (speed 09/12/2026, report #1 C4: the count waited for the cart)
  const { data: board } = await sb().from('client_projects').select('id, client_project_choices(count)').eq('citizen_id', citizenId).order('status').order('updated_at', { ascending: false }).limit(1).maybeSingle()
  if (!board) return 0
  return (board as unknown as { client_project_choices: { count: number }[] | null }).client_project_choices?.[0]?.count ?? 0
})

/** آخر تقييم بالنجوم (1..5) — علامة باب «اقتراحي وتجربتي» */
export const clientLastRating = cache(async (citizenId: string): Promise<number | null> => {
  const { data } = await sb().from('citizen_feedback').select('rating').eq('citizen_id', citizenId).order('created_at', { ascending: false }).limit(1).maybeSingle()
  return data ? Number(data.rating) : null
})
