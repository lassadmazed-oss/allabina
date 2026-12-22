import 'server-only'
import { ORDER_AWAITING, floatState, lineAmount, remainingQuantity, type AdvanceRequestStatus, type AttendanceLine, type FloatState, type KnownWorker, type NeedStatus, type TransportStatus, type WorkerLine, type WorkerPaymentLine } from '@/lib/sites'
import type { Session } from '@/lib/auth'
import { lineMaterial } from '@/lib/need-lines'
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

/** خدّامة هذه الحضيرة (قائمتها، 30/11/2026): الاسم، الاختصاص، الأجرة — اللي يخدمو برك */
export async function getSiteWorkers(projectId: string): Promise<KnownWorker[]> {
  return (await getWorkerList(projectId)).filter((w) => w.active).map((w) => ({ id: w.id, name: w.name, labor_category_id: w.labor_category_id, unit: w.unit, unit_amount: w.day_rate }))
}

// ───────────────────────────────────────────────── خدّامة الحضيرة وخلاص السبت (30/11/2026)

export type SiteWorker = {
  id: string
  project_id: string
  name: string
  phone: string | null
  labor_category_id: string | null
  unit: 'jour' | 'm2'
  day_rate: number
  active: boolean
  rate_set_at: string | null
  rate_setter: string | null
}

const WORKER_SELECT = 'id, project_id, name, phone, labor_category_id, unit, day_rate, active, rate_set_at, setter:users!site_workers_rate_set_by_fkey(full_name)'
type WorkerRow = Omit<SiteWorker, 'day_rate' | 'rate_setter'> & { day_rate: number | string; setter: { full_name: string } | null }
const toWorker = ({ setter, ...w }: WorkerRow): SiteWorker => ({ ...w, day_rate: Number(w.day_rate), rate_setter: setter?.full_name ?? null })

/** قائمة خدّامة الحضيرة، بالحروف */
export async function getWorkerList(projectId: string): Promise<SiteWorker[]> {
  const { data } = await sb().from('site_workers').select(WORKER_SELECT).eq('project_id', projectId).order('active', { ascending: false }).order('name').limit(300)
  return ((data ?? []) as unknown as WorkerRow[]).map(toWorker)
}

export async function getWorker(projectId: string, id: string): Promise<SiteWorker | null> {
  const { data } = await sb().from('site_workers').select(WORKER_SELECT).eq('project_id', projectId).eq('id', id).maybeSingle()
  return data ? toWorker(data as unknown as WorkerRow) : null
}

export type WorkerAttendance = AttendanceLine & { id: string; worker_id: string; unit_amount: number; status: string }
export type WorkerPayment = WorkerPaymentLine & {
  id: string
  ref: string
  worker_id: string
  paid_on: string
  note: string | null
  paid_by: string
  payer: string
  cancel_reason: string | null
  /** 'float' من عهدة الشيف؛ 'office' من المكتب (30/11/2026) */
  source: 'float' | 'office'
  method: string | null
  reference: string | null
}

/** حضور كلّ خدّام (سطور التقارير المربوطة بيه) وتسبقاتو وخلاصو، في هذه الحضيرة */
export async function getWorkerLedgers(projectId: string, workerId?: string): Promise<{ attendance: WorkerAttendance[]; payments: WorkerPayment[] }> {
  // السطور مع تقاريرها في نفس الطلب (السرعة، 09/12/2026: كانت التقارير أوّلاً، ثمّ سطورها بـ`in report_id`)
  let costs = sb()
    .from('site_report_costs')
    .select('id, report_id, worker_id, quantity, unit_amount, amount, site_reports!inner(report_date, status)')
    .eq('site_reports.project_id', projectId)
    .not('worker_id', 'is', null)
  if (workerId) costs = costs.eq('worker_id', workerId)
  let pays = sb()
    .from('site_worker_payments')
    .select('id, ref, worker_id, kind, amount, paid_on, week_end, note, paid_by, cancelled_at, cancel_reason, source, method, reference, payer:users!site_worker_payments_paid_by_fkey(full_name)')
    .eq('project_id', projectId)
  if (workerId) pays = pays.eq('worker_id', workerId)
  const [{ data: costData }, { data: payData }] = await Promise.all([
    costs.limit(5000),
    pays.order('paid_on', { ascending: false }).order('created_at', { ascending: false }).limit(2000),
  ])
  type Report = { report_date: string; status: string }
  type CostData = { id: string; report_id: string; worker_id: string; quantity: number | string; unit_amount: number | string; amount: number | string; site_reports: Report | Report[] | null }
  const attendance = ((costData ?? []) as unknown as CostData[])
    .map((c) => {
      const r = Array.isArray(c.site_reports) ? c.site_reports[0] : c.site_reports
      return { id: c.id, worker_id: c.worker_id, report_date: r?.report_date ?? '', status: r?.status ?? 'draft', quantity: Number(c.quantity), unit_amount: Number(c.unit_amount), amount: Number(c.amount) }
    })
    .sort((a, b) => (a.report_date < b.report_date ? 1 : a.report_date > b.report_date ? -1 : 0))
  type PayData = Omit<WorkerPayment, 'amount' | 'cancelled' | 'payer'> & { amount: number | string; cancelled_at: string | null; payer: { full_name: string } | null }
  const payments = ((payData ?? []) as unknown as PayData[]).map(({ cancelled_at, payer, ...p }) => ({ ...p, amount: Number(p.amount), cancelled: cancelled_at !== null, payer: payer?.full_name ?? '—' }))
  return { attendance, payments }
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

/**
 * ما كتبه صاحب الحساب في «شنوّا عملت اليوم» في هذه الحضيرة قبل هذا اليوم (25/11/2026): آخر نصّ لزرّ
 * «كيما آخر مرّة»، والنصوص الأحدث أوّلاً لسطوره المعروفة. نصوصه هو وحده، لا نصوص بقيّة الفريق.
 */
export async function getMyPastEntries(projectId: string, userId: string, beforeDate: string): Promise<{ last: { date: string; body: string } | null; bodies: string[] }> {
  const { data: reportData } = await sb().from('site_reports').select('id, report_date').eq('project_id', projectId).lt('report_date', beforeDate).order('report_date', { ascending: false }).limit(30)
  const reports = (reportData ?? []) as { id: string; report_date: string }[]
  if (reports.length === 0) return { last: null, bodies: [] }
  const dateOf = new Map(reports.map((r) => [r.id, r.report_date]))
  const { data } = await sb().from('site_report_entries').select('report_id, body').in('report_id', [...dateOf.keys()]).eq('author_id', userId).limit(30)
  const rows = ((data ?? []) as { report_id: string; body: string }[])
    .map((r) => ({ date: dateOf.get(r.report_id) ?? '', body: r.body }))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
  return { last: rows[0] ?? null, bodies: rows.map((r) => r.body) }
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

/** طلب سلعة وحدو في حضيرتو (شاشة الطلب، 03/12/2026): معرّف من حضيرة أخرى ← لا شيء */
export async function getSiteNeed(projectId: string, id: string): Promise<SiteNeed | null> {
  const { data } = await sb().from('site_needs').select(NEED).eq('id', id).eq('project_id', projectId).maybeSingle()
  return data ? toNeed(data as unknown as NeedRow) : null
}

/** ما ينتظر قرار من يصادق على الشراءات، من كلّ الحضائر */
export async function getPendingNeeds(): Promise<SiteNeed[]> {
  const { data } = await sb().from('site_needs').select(NEED).eq('status', 'sent').order('created_at').limit(100)
  return ((data ?? []) as unknown as NeedRow[]).map(toNeed)
}

/** المزوّدون المفعَّلون بأسمائهم: «يخرجوا له اسامي لي كونتوار» */
export async function getNeedSuppliers(): Promise<{ id: string; company_name: string }[]> {
  const { data } = await sb().from('suppliers').select('id, company_name').eq('status', 'active').eq('is_house', false).order('company_name').limit(300)
  return (data ?? []) as { id: string; company_name: string }[]
}

// ───────────────────────────────────────────────── طلب النقلة (25/11/2026)

export type SiteTransport = {
  id: string
  ref: string
  project_id: string
  load: string
  pickup: string
  dropoff: string | null
  needed_on: string | null
  carrier: string | null
  price: number | null
  status: TransportStatus
  created_at: string
  decided_at: string | null
  decision_note: string | null
  done_at: string | null
  requester: string
  project: { ref: string; name: string } | null
}

const TRANSPORT = 'id, ref, project_id, load, pickup, dropoff, needed_on, carrier, price, status, created_at, decided_at, decision_note, done_at, requester:users!site_transports_requested_by_fkey(full_name), projects(ref, name)'

type TransportRow = Omit<SiteTransport, 'requester' | 'project' | 'price'> & { price: number | string | null; requester: { full_name: string } | null; projects: { ref: string; name: string } | null }

const toTransport = ({ requester, projects, price, ...x }: TransportRow): SiteTransport => ({ ...x, price: price === null ? null : Number(price), requester: requester?.full_name ?? '—', project: projects ?? null })

export async function getSiteTransports(projectId: string, limit = 30): Promise<SiteTransport[]> {
  const { data } = await sb().from('site_transports').select(TRANSPORT).eq('project_id', projectId).order('created_at', { ascending: false }).limit(limit)
  return ((data ?? []) as unknown as TransportRow[]).map(toTransport)
}

/** طلب نقلة وحدو في حضيرتو (شاشة الطلب، 03/12/2026) */
export async function getSiteTransport(projectId: string, id: string): Promise<SiteTransport | null> {
  const { data } = await sb().from('site_transports').select(TRANSPORT).eq('id', id).eq('project_id', projectId).maybeSingle()
  return data ? toTransport(data as unknown as TransportRow) : null
}

/** ما ينتظر قرار من يقرّر في النقلة، من كلّ الحضائر */
export async function getPendingTransports(): Promise<SiteTransport[]> {
  const { data } = await sb().from('site_transports').select(TRANSPORT).eq('status', 'sent').order('created_at').limit(100)
  return ((data ?? []) as unknown as TransportRow[]).map(toTransport)
}

/** النقلات الموافَق عليها ولم تُسجَّل بعد في مصاريف يوم: خطوة «مصاريف أخرى» من تقرير اليوم */
export async function getApprovedTransports(projectId: string): Promise<SiteTransport[]> {
  const { data } = await sb().from('site_transports').select(TRANSPORT).eq('project_id', projectId).eq('status', 'approved').order('created_at').limit(30)
  return ((data ?? []) as unknown as TransportRow[]).map(toTransport)
}

/** ما كُتب من قبل في طلبات نقلة هذه الحضيرة: أماكن التحميل والنّاقلون، يُقترحون عند الكتابة */
export async function getTransportHints(projectId: string): Promise<{ pickups: string[]; carriers: string[] }> {
  const { data } = await sb().from('site_transports').select('pickup, carrier').eq('project_id', projectId).order('created_at', { ascending: false }).limit(100)
  const rows = (data ?? []) as { pickup: string; carrier: string | null }[]
  const unique = (values: (string | null)[]) => [...new Set(values.map((v) => (v ?? '').trim()).filter((v) => v.length >= 2))].slice(0, 12)
  return { pickups: unique(rows.map((r) => r.pickup)), carriers: unique(rows.map((r) => r.carrier)) }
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

/** طلب عهدة (30/11/2026): من طلب، قدّاش، علاش، وشنوّة صار فيه */
export type AdvanceRequest = {
  id: string
  ref: string
  project_id: string
  user_id: string
  amount: number
  reason: string | null
  status: AdvanceRequestStatus
  advance_ref: string | null
  /** المبلغ اللي تعطى فعلاً (ينجّم يكون أقلّ من المطلوب) */
  given_amount: number | null
  decided_at: string | null
  decision_note: string | null
  created_at: string
  requester: string
  decider: string | null
}

const ADVANCE_REQUEST_SELECT =
  'id, ref, project_id, user_id, amount, reason, status, decided_at, decision_note, created_at, requester:users!site_advance_requests_user_id_fkey(full_name), decider:users!site_advance_requests_decided_by_fkey(full_name), advance:site_advances!site_advance_requests_advance_id_fkey(ref, amount)'

type AdvanceRequestRow = Omit<AdvanceRequest, 'requester' | 'decider' | 'advance_ref' | 'given_amount' | 'amount'> & {
  amount: number | string
  requester: { full_name: string } | null
  decider: { full_name: string } | null
  advance: { ref: string; amount: number | string } | null
}

const toAdvanceRequest = ({ requester, decider, advance, ...r }: AdvanceRequestRow): AdvanceRequest => ({
  ...r,
  amount: Number(r.amount),
  requester: requester?.full_name ?? '—',
  decider: decider?.full_name ?? null,
  advance_ref: advance?.ref ?? null,
  given_amount: advance ? Number(advance.amount) : null,
})

/** طلبات العهدة على حضيرة (الأحدث في الأوّل)، ولّا طلبات شخص واحد فيها */
export async function getAdvanceRequests(projectId: string, userId?: string, limit = 30): Promise<AdvanceRequest[]> {
  let q = sb().from('site_advance_requests').select(ADVANCE_REQUEST_SELECT).eq('project_id', projectId)
  if (userId) q = q.eq('user_id', userId)
  const { data } = await q.order('created_at', { ascending: false }).limit(limit)
  return ((data ?? []) as unknown as AdvanceRequestRow[]).map(toAdvanceRequest)
}

export async function getAdvanceRequest(projectId: string, id: string): Promise<AdvanceRequest | null> {
  const { data } = await sb().from('site_advance_requests').select(ADVANCE_REQUEST_SELECT).eq('project_id', projectId).eq('id', id).maybeSingle()
  return data ? toAdvanceRequest(data as unknown as AdvanceRequestRow) : null
}

/** عهدة كلّ شخص على هذه الحضيرة: ما سُلّم له وما صرفه في تقاريره */
export async function getFloats(projectId: string): Promise<Map<string, FloatState>> {
  // السرعة (09/12/2026، تقرير السرعة #6): سطور المصاريف مع حالة تقريرها في نفس الطلب (site_reports!inner، كيما
  // getWorkerLedgers) — كانت التقارير أوّلاً، ثمّ سطورها بـ`in report_id` (جولة زايدة، وقائمة معرّفات حتّى 1000)
  const [advances, { data: costData }, { data: payData }, { data: returnData }, { data: buyData }] = await Promise.all([
    getAdvances(projectId),
    sb().from('site_report_costs').select('report_id, quantity, unit_amount, created_by, worker_id, site_reports!inner(status)').eq('site_reports.project_id', projectId).is('worker_id', null).limit(5000),
    // خلاص الخدّامة وتسبقاتهم (30/11/2026): يخرجو من عهدة اللي خلّص، نهار يتخلّصو — خلاص المكتب لا
    sb().from('site_worker_payments').select('amount, paid_by').eq('project_id', projectId).eq('source', 'float').is('cancelled_at', null).limit(5000),
    // الفلوس اللي رجّعها من عهدتو (كشف الحساب، 30/11/2026): تنقص من الباقي، وتبان وحدها (09/12: «تسلّم» يقعد كامل)
    sb().from('site_float_returns').select('amount, user_id').eq('project_id', projectId).is('cancelled_at', null).limit(2000),
    // «أخذت السلعة وخلّصت من عهدتي» (الشراءات 3ب-1، 11/12/2026): الشركة اللي خلّصها من عهدتو، على طلبيات الحضيرة هاذي
    floatBuys(projectId).is('cancelled_at', null),
  ])
  type CostRow = { report_id: string; quantity: number; unit_amount: number; created_by: string | null; worker_id: string | null; site_reports: { status: string } | null }
  const costRows = (costData ?? []) as unknown as CostRow[]
  const statusOf = new Map(costRows.map((c) => [c.report_id, c.site_reports?.status ?? '']))
  // سطر حضور خدّام (worker_id) يحسب قدّاش يستحقّ، موش فلوس خرجت: العهدة تنقص كي يتخلّص (السبت) ولّا ياخذ تسبقة.
  // السطور القدم بلا خدّام تقعد كيما كانت: تخلّصت نهارها.
  const costs = costRows.filter((c) => !c.worker_id)
  const pays = ((payData ?? []) as { amount: number | string; paid_by: string }[]).map((p) => ({ amount: Number(p.amount), paid_by: p.paid_by }))
  const returns = ((returnData ?? []) as { amount: number | string; user_id: string }[]).map((r) => ({ amount: Number(r.amount), user_id: r.user_id }))
  const buys = ((buyData ?? []) as unknown as { amount: number | string; float_user_id: string }[]).map((b) => ({ amount: Number(b.amount), paid_by: b.float_user_id }))

  const people = new Set<string>([
    ...advances.filter((a) => !a.cancelled_at).map((a) => a.user_id),
    ...costs.map((c) => c.created_by ?? '').filter(Boolean),
    ...pays.map((p) => p.paid_by),
    ...buys.map((b) => b.paid_by),
  ])
  const out = new Map<string, FloatState>()
  for (const user of people) {
    const mine = costs.filter((c) => c.created_by === user)
    const amount = (c: (typeof costs)[number]) => lineAmount({ quantity: Number(c.quantity), unit_amount: Number(c.unit_amount) })
    out.set(
      user,
      floatState(
        advances.filter((a) => a.user_id === user && !a.cancelled_at).map((a) => a.amount),
        [
          ...mine.filter((c) => statusOf.get(c.report_id) !== 'draft').map(amount),
          ...pays.filter((p) => p.paid_by === user).map((p) => p.amount),
          ...buys.filter((b) => b.paid_by === user).map((b) => b.amount),
        ],
        mine.filter((c) => statusOf.get(c.report_id) === 'draft').map(amount),
        returns.filter((r) => r.user_id === user).map((r) => r.amount)
      )
    )
  }
  return out
}

// ───────────────────────────────────────────────── كشف الحساب (30/11/2026)

/** الحضائر اللي فيها خدّامة ولّا عهدة: تتختار في «كشف الحساب» */
export async function getStatementSites(): Promise<{ id: string; ref: string; name: string }[]> {
  const [{ data: w }, { data: a }] = await Promise.all([sb().from('site_workers').select('project_id').limit(5000), sb().from('site_advances').select('project_id').limit(5000)])
  const ids = [...new Set([...((w ?? []) as { project_id: string }[]), ...((a ?? []) as { project_id: string }[])].map((x) => x.project_id))]
  if (ids.length === 0) return []
  // اللي في السلّة ما يتختارش (30/11/2026)
  const { data } = await sb().from('projects').select('id, ref, name').in('id', ids).is('deleted_at', null).order('ref', { ascending: false })
  return (data ?? []) as { id: string; ref: string; name: string }[]
}

/** أصحاب العهدة في حضيرة: فريقها، ومن تسلّم عهدة فيها */
export async function getFloatHolders(projectId: string): Promise<{ id: string; full_name: string }[]> {
  const [{ data: members }, { data: adv }] = await Promise.all([
    sb().from('project_members').select('user_id, users!project_members_user_id_fkey(full_name)').eq('project_id', projectId),
    sb().from('site_advances').select('user_id, users!site_advances_user_id_fkey(full_name)').eq('project_id', projectId).limit(2000),
  ])
  type Row = { user_id: string; users: { full_name: string } | null }
  const out = new Map<string, string>()
  for (const r of [...((members ?? []) as unknown as Row[]), ...((adv ?? []) as unknown as Row[])]) out.set(r.user_id, r.users?.full_name ?? '—')
  return [...out.entries()].map(([id, full_name]) => ({ id, full_name })).sort((x, y) => x.full_name.localeCompare(y.full_name))
}

export type FloatReturn = {
  id: string
  ref: string
  user_id: string
  amount: number
  returned_on: string
  method: string
  reference: string | null
  note: string | null
  cancelled_at: string | null
  cancel_reason: string | null
}

export type FloatLedger = {
  advances: Advance[]
  returns: FloatReturn[]
  /** مصاريف كتبها في تقاريرو (موش الحضور): النهار، الوصف، المستفيد، المبلغ، حالة التقرير */
  costs: { id: string; report_date: string; label: string; payee: string | null; amount: number; status: string }[]
  /** خلاص الخدّامة وتسبقاتهم من عهدتو */
  workerPays: { id: string; ref: string; paid_on: string; kind: string; amount: number; worker: string; cancelled: boolean }[]
  /** الشركات اللي خلّصها من عهدتو كي خذا السلعة (الشراءات 3ب-1): الطلبية، الشركة، نمرة البون */
  buys: { id: string; paid_on: string; amount: number; order_id: string; order_ref: string; supplier: string; invoice_no: string; cancelled: boolean }[]
}

/**
 * خلاص الشركات من العهدة (الشراءات 3ب-1): payments.float_user_id، على طلبيات هذه الحضيرة (الفاتورة ← الطلبية).
 * الملغى يقعد في الكشف مشطوب، وما يتحسبش.
 */
const floatBuys = (projectId: string) =>
  sb()
    .from('payments')
    .select('id, amount, paid_on, reference, cancelled_at, float_user_id, invoices!inner(supplier_invoice_no, purchase_orders!inner(id, ref, project_id, suppliers(company_name)))')
    .eq('invoices.purchase_orders.project_id', projectId)
    .not('float_user_id', 'is', null)
    .limit(2000)

/** كلّ حركة في عهدة شخص على حضيرة */
export async function getFloatLedger(projectId: string, userId: string): Promise<FloatLedger> {
  const [advances, { data: returnData }, { data: reportData }, { data: payData }, { data: buyData }] = await Promise.all([
    getAdvances(projectId),
    sb()
      .from('site_float_returns')
      .select('id, ref, user_id, amount, returned_on, method, reference, note, cancelled_at, cancel_reason')
      .eq('project_id', projectId)
      .eq('user_id', userId)
      .order('returned_on', { ascending: false })
      .limit(500),
    sb().from('site_reports').select('id, report_date, status').eq('project_id', projectId).limit(2000),
    sb()
      .from('site_worker_payments')
      .select('id, ref, paid_on, kind, amount, cancelled_at, worker:site_workers!site_worker_payments_worker_id_fkey(name)')
      .eq('project_id', projectId)
      .eq('source', 'float')
      .eq('paid_by', userId)
      .order('paid_on', { ascending: false })
      .limit(2000),
    floatBuys(projectId).eq('float_user_id', userId).order('paid_on', { ascending: false }),
  ])
  const reports = new Map(((reportData ?? []) as { id: string; report_date: string; status: string }[]).map((r) => [r.id, r]))
  const { data: costData } =
    reports.size > 0
      ? await sb().from('site_report_costs').select('id, report_id, label, payee, amount').in('report_id', [...reports.keys()]).eq('created_by', userId).is('worker_id', null).limit(5000)
      : { data: [] }
  type CostRow = { id: string; report_id: string; label: string; payee: string | null; amount: number | string }
  const costs = ((costData ?? []) as CostRow[])
    .map((c) => ({ id: c.id, report_date: reports.get(c.report_id)?.report_date ?? '', label: c.label, payee: c.payee, amount: Number(c.amount), status: reports.get(c.report_id)?.status ?? 'draft' }))
    .sort((x, y) => (x.report_date < y.report_date ? 1 : x.report_date > y.report_date ? -1 : 0))
  type PayRow = { id: string; ref: string; paid_on: string; kind: string; amount: number | string; cancelled_at: string | null; worker: { name: string } | null }
  type ReturnRow = Omit<FloatReturn, 'amount'> & { amount: number | string }
  type BuyRow = {
    id: string
    amount: number | string
    paid_on: string
    cancelled_at: string | null
    invoices: { supplier_invoice_no: string; purchase_orders: { id: string; ref: string; suppliers: { company_name: string } | null } } | null
  }
  return {
    advances: advances.filter((a) => a.user_id === userId),
    returns: ((returnData ?? []) as ReturnRow[]).map((r) => ({ ...r, amount: Number(r.amount) })),
    costs,
    workerPays: ((payData ?? []) as unknown as PayRow[]).map((x) => ({ id: x.id, ref: x.ref, paid_on: x.paid_on, kind: x.kind, amount: Number(x.amount), worker: x.worker?.name ?? '—', cancelled: x.cancelled_at !== null })),
    buys: ((buyData ?? []) as unknown as BuyRow[]).map((b) => ({
      id: b.id,
      paid_on: b.paid_on,
      amount: Number(b.amount),
      order_id: b.invoices?.purchase_orders.id ?? '',
      order_ref: b.invoices?.purchase_orders.ref ?? '—',
      supplier: b.invoices?.purchase_orders.suppliers?.company_name ?? '—',
      invoice_no: b.invoices?.supplier_invoice_no ?? '',
      cancelled: b.cancelled_at !== null,
    })),
  }
}

// ───────────────────────────────────────────────── السلعة الجاية والاستلام (25/11/2026)

type Named = { name_ar: string; name_fr: string }

export type SiteOrderLine = { id: string; unit_code: string; material: Named | null; ordered: number; received: number; remaining: number }
export type SiteOrder = { id: string; ref: string; status: string; expected_date: string | null; sent_at: string | null; supplier: string; lines: SiteOrderLine[] }
export type SiteReceipt = {
  id: string
  ref: string
  received_on: string
  delivery_note_no: string | null
  note: string | null
  receiver: string | null
  lines: { order_item_id: string; quantity: number }[]
}

/**
 * طلبية كما يراها الميدان: المرجع، المزوّد، السطور وكمّياتها. **بلا ثمن ولا مبلغ**: الأعمدة مسمّاة واحداً
 * واحداً والثمن ليس منها — من يستلم السلعة لا يرى كلفتها (tests/reception-chantier.test.ts يحرس ذلك).
 */
const SITE_ORDER = 'id, ref, status, expected_date, sent_at, suppliers(company_name), purchase_order_items(id, unit_code, quantity, created_at, label, materials(name_ar, name_fr), delivery_items(quantity))'

type OrderRow = {
  id: string
  ref: string
  status: string
  expected_date: string | null
  sent_at: string | null
  suppliers: { company_name: string } | null
  purchase_order_items: { id: string; unit_code: string; quantity: number; created_at: string; label: string | null; materials: Named | null; delivery_items: { quantity: number }[] }[]
}

const toSiteOrder = (o: OrderRow): SiteOrder => ({
  id: o.id,
  ref: o.ref,
  status: o.status,
  expected_date: o.expected_date,
  sent_at: o.sent_at,
  supplier: o.suppliers?.company_name ?? '—',
  lines: [...o.purchase_order_items]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((i) => {
      const ordered = Number(i.quantity)
      const received = i.delivery_items.reduce((sum, d) => sum + Math.round(Number(d.quantity) * 1000), 0) / 1000
      // السطر المكتوب باليد (طلب الشيف) ياخذ اسمو
      return { id: i.id, unit_code: i.unit_code, material: lineMaterial(i.materials, i.label), ordered, received, remaining: remainingQuantity(ordered, received) }
    }),
})

/** ما ينتظر الوصول إلى هذه الحضيرة: طلبيات مبعوثة لم تُستلَم كلّها */
export async function getSiteOrders(projectId: string): Promise<SiteOrder[]> {
  const { data } = await sb().from('purchase_orders').select(SITE_ORDER).eq('project_id', projectId).in('status', [...ORDER_AWAITING]).order('sent_at').limit(50)
  return ((data ?? []) as unknown as OrderRow[]).map(toSiteOrder)
}

/**
 * طلبية من طلبيات **هذه** الحضيرة — مبعوثة أو مستلَمة، لا مسودّة ولا ملغاة — باستلاماتها وعدد صور وصلها.
 * معرّف طلبية حضيرة أخرى لا يفتح شيئاً: الشرط في القراءة نفسها.
 */
export async function getSiteOrder(projectId: string, orderId: string): Promise<(SiteOrder & { receipts: SiteReceipt[]; notes: number }) | null> {
  // السرعة (11/12/2026): الاستلامات وعدد البونات يلزمهم معرّف الطلبية برك: يتقراو مع الطلبية، موش بعدها. طلبية من
  // حضيرة أخرى ولّا بحالة أخرى ← null كيما قبل (القرايات الزايدة ترمى)
  const [{ data }, { data: receiptData }, { count }] = await Promise.all([
    sb()
      .from('purchase_orders')
      .select(SITE_ORDER)
      .eq('id', orderId)
      .eq('project_id', projectId)
      .in('status', [...ORDER_AWAITING, 'received'])
      .maybeSingle(),
    sb()
      .from('deliveries')
      .select('id, ref, received_on, delivery_note_no, note, created_at, receiver:users!deliveries_received_by_fkey(full_name), delivery_items(order_item_id, quantity)')
      .eq('order_id', orderId)
      .order('created_at', { ascending: false })
      .limit(100),
    sb().from('project_documents').select('id', { count: 'exact', head: true }).eq('order_id', orderId).eq('kind', 'bon_livraison'),
  ])
  if (!data) return null
  type ReceiptRow = Omit<SiteReceipt, 'receiver' | 'lines'> & { receiver: { full_name: string } | null; delivery_items: { order_item_id: string; quantity: number }[] }
  const receipts = ((receiptData ?? []) as unknown as ReceiptRow[]).map(({ receiver, delivery_items, ...r }) => ({
    id: r.id,
    ref: r.ref,
    received_on: r.received_on,
    delivery_note_no: r.delivery_note_no,
    note: r.note,
    receiver: receiver?.full_name ?? null,
    lines: delivery_items.map((x) => ({ order_item_id: x.order_item_id, quantity: Number(x.quantity) })),
  }))
  return { ...toSiteOrder(data as unknown as OrderRow), receipts, notes: count ?? 0 }
}

export type SiteArrival = { id: string; ref: string; received_on: string; receiver: string | null; order_id: string; order_ref: string; supplier: string }

/** آخر ما وصل هذه الحضيرة: رقم الاستلام، يومه، من استلمه، وطلبيته */
export async function getSiteArrivals(projectId: string, limit = 5): Promise<SiteArrival[]> {
  const { data } = await sb()
    .from('deliveries')
    .select('id, ref, received_on, created_at, receiver:users!deliveries_received_by_fkey(full_name), purchase_orders!inner(id, ref, project_id, suppliers(company_name))')
    .eq('purchase_orders.project_id', projectId)
    .order('created_at', { ascending: false })
    .limit(limit)
  type Row = { id: string; ref: string; received_on: string; receiver: { full_name: string } | null; purchase_orders: { id: string; ref: string; suppliers: { company_name: string } | null } }
  return ((data ?? []) as unknown as Row[]).map((d) => ({
    id: d.id,
    ref: d.ref,
    received_on: d.received_on,
    receiver: d.receiver?.full_name ?? null,
    order_id: d.purchase_orders.id,
    order_ref: d.purchase_orders.ref,
    supplier: d.purchase_orders.suppliers?.company_name ?? '—',
  }))
}

/**
 * شيبات الحضائر فوق «خلاص الخدّامة» (04/12/2026، الماكيتة V2: «PRJ-EX02 · كشف الحساب حسب العامل والحضيرة»): الحضائر
 * اللي فيها خدّامة ويدخلها صاحب الحساب — حضائر فريقو، ولّا الكلّ لمن يدخل الحضائر الكلّ. المؤرشَف واللي في السلّة لا.
 */
export async function getPaySites(session: Session): Promise<{ id: string; ref: string; name: string }[]> {
  const all = session.permissions.has('sites.all')
  if (!all && !session.permissions.has('sites.pay')) return []
  const [{ data: workerRows }, { data: mine }] = await Promise.all([
    sb().from('site_workers').select('project_id').limit(5000),
    all ? Promise.resolve({ data: [] as { project_id: string }[] }) : sb().from('project_members').select('project_id').eq('user_id', session.userId),
  ])
  const withWorkers = new Set(((workerRows ?? []) as { project_id: string }[]).map((w) => w.project_id))
  const memberOf = new Set(((mine ?? []) as { project_id: string }[]).map((m) => m.project_id))
  const ids = [...withWorkers].filter((id) => all || memberOf.has(id))
  if (ids.length === 0) return []
  const { data } = await sb().from('projects').select('id, ref, name').in('id', ids).neq('status', 'archived').is('deleted_at', null).order('created_at', { ascending: false }).limit(40)
  return (data ?? []) as { id: string; ref: string; name: string }[]
}
