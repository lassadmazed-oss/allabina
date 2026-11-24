import 'server-only'
import { floatState, knownWorkers, lineAmount, type FloatState, type KnownWorker, type NeedStatus, type WorkerLine } from '@/lib/sites'
import { sb } from '@/lib/supabase'

/**
 * نهار رئيس المشروع (24/11/2026) — القراءة: خدّامة الحضيرة كما عُرفوا، طلبات السلعة، والعهدة.
 * كلّ صفحة تنادي من هنا مرّت بباب الحضيرة (getSiteAccess) أو بصلاحيتها قبل ذلك.
 */

type CostRow = { payee: string | null; labor_category_id: string | null; unit: string; quantity: number; unit_amount: number; kind: string; label: string; report_id: string }

async function laborRows(projectId: string, beforeDate?: string): Promise<(CostRow & { report_date: string })[]> {
  let reports = sb().from('site_reports').select('id, report_date').eq('project_id', projectId)
  if (beforeDate) reports = reports.lt('report_date', beforeDate)
  const { data: reportData } = await reports.order('report_date', { ascending: false }).limit(60)
  const list = (reportData ?? []) as { id: string; report_date: string }[]
  if (list.length === 0) return []
  const dateOf = new Map(list.map((r) => [r.id, r.report_date]))
  const { data } = await sb()
    .from('site_report_costs')
    .select('payee, labor_category_id, unit, quantity, unit_amount, kind, label, report_id')
    .in('report_id', [...dateOf.keys()])
    .eq('kind', 'labor')
    .not('payee', 'is', null)
    .order('created_at', { ascending: false })
    .limit(600)
  return ((data ?? []) as CostRow[])
    .map((c) => ({ ...c, quantity: Number(c.quantity), unit_amount: Number(c.unit_amount), report_date: dateOf.get(c.report_id) ?? '' }))
    .sort((a, b) => (a.report_date < b.report_date ? 1 : a.report_date > b.report_date ? -1 : 0))
}

/** خدّامة هذه الحضيرة كما عُرفوا في تقاريرها: الاسم، آخر اختصاص، آخر أجر */
export async function getSiteWorkers(projectId: string): Promise<KnownWorker[]> {
  return knownWorkers(await laborRows(projectId))
}

/** خدّامة آخر نهار كُتب قبل هذا التاريخ: «كيما آخر نهار» */
export async function getLastCrew(projectId: string, date: string): Promise<{ date: string; lines: WorkerLine[] } | null> {
  const rows = await laborRows(projectId, date)
  if (rows.length === 0) return null
  const last = rows[0].report_date
  return { date: last, lines: rows.filter((r) => r.report_date === last) }
}

/** ما كُتب من قبل في خانة «على شنوّا» لهذه الحضيرة: يُقترح عند الكتابة */
export async function getCostHints(projectId: string): Promise<{ labels: string[]; payees: string[] }> {
  const { data: reportData } = await sb().from('site_reports').select('id').eq('project_id', projectId).order('report_date', { ascending: false }).limit(60)
  const ids = ((reportData ?? []) as { id: string }[]).map((r) => r.id)
  if (ids.length === 0) return { labels: [], payees: [] }
  const { data } = await sb().from('site_report_costs').select('label, payee').in('report_id', ids).neq('kind', 'labor').order('created_at', { ascending: false }).limit(300)
  const rows = (data ?? []) as { label: string; payee: string | null }[]
  const unique = (values: (string | null)[]) => [...new Set(values.map((v) => (v ?? '').trim()).filter((v) => v.length >= 2))].slice(0, 12)
  return { labels: unique(rows.map((r) => r.label)), payees: unique(rows.map((r) => r.payee)) }
}

// ───────────────────────────────────────────────── طلب السلعة

export type SiteNeed = {
  id: string
  ref: string
  project_id: string
  need: string
  delivery_address: string | null
  needed_on: string | null
  status: NeedStatus
  created_at: string
  decided_at: string | null
  decision_note: string | null
  supplier: string | null
  requester: string
  project: { ref: string; name: string } | null
}

const NEED = 'id, ref, project_id, need, delivery_address, needed_on, status, created_at, decided_at, decision_note, suppliers(company_name), requester:users!site_needs_requested_by_fkey(full_name), projects(ref, name)'

type NeedRow = Omit<SiteNeed, 'supplier' | 'requester' | 'project'> & { suppliers: { company_name: string } | null; requester: { full_name: string } | null; projects: { ref: string; name: string } | null }

const toNeed = ({ suppliers, requester, projects, ...n }: NeedRow): SiteNeed => ({ ...n, supplier: suppliers?.company_name ?? null, requester: requester?.full_name ?? '—', project: projects ?? null })

export async function getSiteNeeds(projectId: string, limit = 30): Promise<SiteNeed[]> {
  const { data } = await sb().from('site_needs').select(NEED).eq('project_id', projectId).order('created_at', { ascending: false }).limit(limit)
  return ((data ?? []) as unknown as NeedRow[]).map(toNeed)
}

/** ما ينتظر قرار من يصادق على الشراءات، من كلّ الحضائر */
export async function getPendingNeeds(): Promise<SiteNeed[]> {
  const { data } = await sb().from('site_needs').select(NEED).eq('status', 'sent').order('created_at').limit(100)
  return ((data ?? []) as unknown as NeedRow[]).map(toNeed)
}

/** المزوّدون المفعَّلون بأسمائهم: «يخرجوا له اسامي لي كونتوار» */
export async function getNeedSuppliers(): Promise<{ id: string; company_name: string }[]> {
  const { data } = await sb().from('suppliers').select('id, company_name').eq('status', 'active').order('company_name').limit(300)
  return (data ?? []) as { id: string; company_name: string }[]
}

// ───────────────────────────────────────────────── العهدة

export type Advance = { id: string; ref: string; user_id: string; amount: number; given_on: string; method: string; note: string | null; cancelled_at: string | null; cancel_reason: string | null; holder: string }

export async function getAdvances(projectId: string): Promise<Advance[]> {
  const { data } = await sb()
    .from('site_advances')
    .select('id, ref, user_id, amount, given_on, method, note, cancelled_at, cancel_reason, holder:users!site_advances_user_id_fkey(full_name)')
    .eq('project_id', projectId)
    .order('given_on', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(200)
  type Row = Omit<Advance, 'holder'> & { holder: { full_name: string } | null }
  return ((data ?? []) as unknown as Row[]).map(({ holder, ...a }) => ({ ...a, amount: Number(a.amount), holder: holder?.full_name ?? '—' }))
}

/** عهدة كلّ شخص على هذه الحضيرة: ما سُلّم له وما صرفه في تقاريره */
export async function getFloats(projectId: string): Promise<Map<string, FloatState>> {
  const [advances, { data: reportData }] = await Promise.all([getAdvances(projectId), sb().from('site_reports').select('id, status').eq('project_id', projectId).limit(1000)])
  const statusOf = new Map(((reportData ?? []) as { id: string; status: string }[]).map((r) => [r.id, r.status]))
  const ids = [...statusOf.keys()]
  const { data: costData } = ids.length > 0 ? await sb().from('site_report_costs').select('report_id, quantity, unit_amount, created_by').in('report_id', ids).limit(5000) : { data: [] }
  const costs = (costData ?? []) as { report_id: string; quantity: number; unit_amount: number; created_by: string | null }[]

  const people = new Set<string>([...advances.filter((a) => !a.cancelled_at).map((a) => a.user_id), ...costs.map((c) => c.created_by ?? '').filter(Boolean)])
  const out = new Map<string, FloatState>()
  for (const user of people) {
    const mine = costs.filter((c) => c.created_by === user)
    const amount = (c: (typeof costs)[number]) => lineAmount({ quantity: Number(c.quantity), unit_amount: Number(c.unit_amount) })
    out.set(
      user,
      floatState(
        advances.filter((a) => a.user_id === user && !a.cancelled_at).map((a) => a.amount),
        mine.filter((c) => statusOf.get(c.report_id) !== 'draft').map(amount),
        mine.filter((c) => statusOf.get(c.report_id) === 'draft').map(amount)
      )
    )
  }
  return out
}
