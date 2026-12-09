import 'server-only'
import { cache } from 'react'
import type { Session } from '@/lib/auth'
import { ORDER_AWAITING, accessOf, currentPhase, lineAmount, overallProgress, storyAccessOf, type ReportStatus, type SiteAccess, type StoryAccess, type StoryShift } from '@/lib/sites'
import { sb } from '@/lib/supabase'

/**
 * متابعة الحضيرة — القراءة. كلّ صفحة تمرّ بـgetSiteAccess أوّلاً: عضوٌ في الفريق يرى
 * حضيرته، ومن يدير الحضائر يراها كلّها. معرّف مشروعٍ في العنوان لا يفتح شيئاً وحده.
 */

export type Named = { name_ar: string; name_fr: string }
export type Phase = Named & { code: string }
export type PhaseRow = { phase_code: string; planned_date: string | null; actual_date: string | null; progress: number }

export const getPhases = cache(async (): Promise<Phase[]> => {
  const { data } = await sb().from('project_phases').select('code, name_ar, name_fr').order('sort')
  return (data ?? []) as Phase[]
})

export async function getSiteAccess(session: Session, projectId: string): Promise<SiteAccess | null> {
  if (session.kind !== 'staff') return null
  const { data } = await sb().from('project_members').select('site_role').eq('project_id', projectId).eq('user_id', session.userId).maybeSingle()
  return accessOf(session.permissions, (data?.site_role as string | undefined) ?? null)
}

/** وقت هذا الحساب في قصّة هذه الحضيرة، إن كُلّف بها (25/11/2026) */
export async function getStoryMission(userId: string, projectId: string): Promise<string | null> {
  const { data } = await sb().from('site_story_members').select('shift').eq('project_id', projectId).eq('user_id', userId).maybeSingle()
  return (data?.shift as string | undefined) ?? null
}

/** باب القصّة: باب الحضيرة، أو التكليف بقصّتها (lib/sites.ts · storyAccessOf) */
export async function getStoryAccess(session: Session, projectId: string): Promise<StoryAccess | null> {
  if (session.kind !== 'staff') return null
  const [site, mission] = await Promise.all([getSiteAccess(session, projectId), getStoryMission(session.userId, projectId)])
  return storyAccessOf(session.permissions, site, mission)
}

export type StoryMember = { user_id: string; shift: StoryShift; full_name: string; status: string; roles: Named[] }

/** المكلَّفون بقصّة هذه الحضيرة، بأدوارهم في المنصّة (معماري، مهندس، مصوّر…) */
export async function getStoryMembers(projectId: string): Promise<StoryMember[]> {
  const { data } = await sb()
    .from('site_story_members')
    .select('user_id, shift, added_at, users!site_story_members_user_id_fkey(full_name, status, user_roles!user_roles_user_id_fkey(roles(name_ar, name_fr)))')
    .eq('project_id', projectId)
    .order('added_at')
  type Row = { user_id: string; shift: StoryShift; users: { full_name: string; status: string; user_roles: { roles: Named | null }[] } | null }
  return ((data ?? []) as unknown as Row[]).map((m) => ({
    user_id: m.user_id,
    shift: m.shift,
    full_name: m.users?.full_name ?? '—',
    status: m.users?.status ?? 'active',
    roles: (m.users?.user_roles ?? []).map((r) => r.roles).filter((r): r is Named => r !== null),
  }))
}

// ───────────────────────────────────────────────── القائمة

export type SiteCard = {
  id: string
  ref: string
  name: string
  status: string
  progress: number
  phase: Phase | null
  todayStatus: ReportStatus | null
  myTasks: number
  toValidate: number
  /** طلبيات مبعوثة تنتظر الوصول — لمن يسجّل الاستلام وحده (25/11/2026) */
  incoming: number
  /** مكلَّف بقصّة هذه الحضيرة، ووقته */
  mission: StoryShift | null
  /** دخلها من باب القصّة وحده: لا يرى منها غير قصّتها */
  storyOnly: boolean
  /** في فريق الحضيرة (موش داخل من باب «الحضائر كلّها» برك) — «اليوم» يقولو يحضّر تقرير اليوم (02/12/2026) */
  member: boolean
}

/**
 * حضائر هذا الحساب: كلّها لمن له «الحضائر كلّها»، وحضائر فريقه لغيره — ومعها الحضائر التي كُلّف بقصّتها
 * (25/11/2026)، ومن هذه لا يرى غير القصّة. المؤرشَف لا يظهر.
 */
export async function getSites(session: Session, today: string): Promise<SiteCard[]> {
  const all = session.permissions.has('sites.all')
  const receives = session.permissions.has('sites.receive')
  // فريقه: حتّى لمن يدخل الحضائر الكلّ — تقارير حضيرة هو في فريقها ما تتحسبش عليه للمصادقة (28/11/2026).
  const teamRead = siteTeam(session.userId)
  // المشاريع وأرقامها. `ids` = null: الحضائر الكلّ — تتقرا مع الفريق في نفس الرحلة (السرعة، 09/12/2026: كانت الفريق،
  // ثمّ المشاريع، ثمّ أرقامها). الأرقام تتحسب تحت بالمشروع، فاللي موش في القائمة ما يدخلش.
  const read = (ids: string[] | null) => {
    let query = sb().from('projects').select('id, ref, name, status').neq('status', 'archived')
    if (ids) query = query.in('id', ids)
    const progress = sb().from('project_phase_progress').select('project_id, phase_code, progress, projects!inner(status)').neq('projects.status', 'archived')
    const todays = sb().from('site_reports').select('project_id, status').eq('report_date', today)
    const tasks = sb().from('site_tasks').select('project_id').eq('assigned_to', session.userId).neq('status', 'done')
    const waiting = sb().from('site_reports').select('project_id').eq('status', 'submitted')
    const coming = receives ? sb().from('purchase_orders').select('project_id').in('status', [...ORDER_AWAITING]) : null
    return Promise.all([
      query.order('created_at', { ascending: false }).limit(200),
      getPhases(),
      ids ? progress.in('project_id', ids) : progress,
      ids ? todays.in('project_id', ids) : todays,
      ids ? tasks.in('project_id', ids) : tasks,
      ids ? waiting.in('project_id', ids) : waiting,
      coming ? (ids ? coming.in('project_id', ids) : coming) : Promise.resolve({ data: [] as { project_id: string }[] }),
    ])
  }

  let team: SiteTeam
  let reads: Awaited<ReturnType<typeof read>>
  if (all) {
    ;[team, reads] = await Promise.all([teamRead, read(null)])
  } else {
    team = await teamRead
    const ids = [...new Set([...team.memberOf, ...team.missions.keys()])]
    if (ids.length === 0) return []
    reads = await read(ids)
  }
  const { missions, memberOf } = team
  const [{ data: projects }, phases, { data: progress }, { data: todays }, { data: tasks }, { data: waiting }, { data: coming }] = reads
  const rows = (projects ?? []) as { id: string; ref: string; name: string; status: string }[]
  if (rows.length === 0) return []

  const count = (list: { project_id: string }[] | null, id: string) => (list ?? []).filter((x) => x.project_id === id).length
  return rows.map((p) => {
    const own = ((progress ?? []) as { project_id: string; phase_code: string; progress: number }[]).filter((r) => r.project_id === p.id)
    // من دخل من باب القصّة وحده: لا تقرير ولا مهامّ ولا مصادقة تُحسب له
    const storyOnly = !all && !memberOf.has(p.id)
    // الإدارة تصادق، موش فريق الحضيرة (28/11/2026)
    const member = memberOf.has(p.id)
    return {
      ...p,
      progress: overallProgress(phases, own),
      phase: currentPhase(phases, own),
      todayStatus: storyOnly ? null : ((((todays ?? []) as { project_id: string; status: string }[]).find((r) => r.project_id === p.id)?.status as ReportStatus | undefined) ?? null),
      myTasks: storyOnly ? 0 : count(tasks as { project_id: string }[] | null, p.id),
      toValidate: storyOnly || member ? 0 : count(waiting as { project_id: string }[] | null, p.id),
      incoming: storyOnly ? 0 : count(coming as { project_id: string }[] | null, p.id),
      mission: missions.get(p.id) ?? null,
      storyOnly,
      member,
    }
  })
}

type SiteTeam = { missions: Map<string, StoryShift>; memberOf: Set<string> }

/** الحضائر اللي صاحب الحساب في فريقها، واللي كُلّف بقصّتها (ووقته فيها) */
async function siteTeam(userId: string): Promise<SiteTeam> {
  // القصّة والفريق مع بعضهم (السرعة، 04/12/2026: كانو وحدة ورا وحدة)
  const [{ data: storyRows }, { data: mine }] = await Promise.all([
    sb().from('site_story_members').select('project_id, shift').eq('user_id', userId),
    sb().from('project_members').select('project_id').eq('user_id', userId),
  ])
  return {
    missions: new Map(((storyRows ?? []) as { project_id: string; shift: StoryShift }[]).map((m) => [m.project_id, m.shift])),
    memberOf: new Set((mine ?? []).map((m) => m.project_id as string)),
  }
}

/** تقارير مبعوثة تنتظر المصادقة — شارة القائمة ولوحة من يصادق */
export async function countReportsToValidate(userId: string): Promise<number> {
  // حضيرة هو في فريقها ما يصادقش عليها (28/11/2026): ما تتحسبش في شارتو
  const { data: mine } = await sb().from('project_members').select('project_id').eq('user_id', userId)
  const own = (mine ?? []).map((m) => m.project_id as string)
  let query = sb().from('site_reports').select('id', { count: 'exact', head: true }).eq('status', 'submitted')
  if (own.length > 0) query = query.not('project_id', 'in', `(${own.join(',')})`)
  const { count } = await query
  return count ?? 0
}

// ───────────────────────────────────────────────── الحضيرة

export type SiteProject = {
  id: string
  ref: string
  name: string
  status: string
  /** اختياريان: سورٌ لا مساحة مبنية له ولا طوابق */
  built_area_m2: number | null
  floors: number | null
  planned_start: string | null
  planned_end: string | null
  created_at: string
  /** طريقة البناء: التقليدي، البلوك… */
  construction_methods: Named | null
  project_types: Named | null
  governorates: Named | null
}

export async function getSiteProject(projectId: string): Promise<SiteProject | null> {
  const { data } = await sb()
    .from('projects')
    .select('id, ref, name, status, built_area_m2, floors, planned_start, planned_end, created_at, construction_methods(name_ar, name_fr), project_types(name_ar, name_fr), governorates(name_ar, name_fr)')
    .eq('id', projectId)
    .maybeSingle()
  if (!data) return null
  const row = data as unknown as SiteProject
  return { ...row, built_area_m2: row.built_area_m2 === null ? null : Number(row.built_area_m2) }
}

export async function getPhaseRows(projectId: string): Promise<PhaseRow[]> {
  const { data } = await sb().from('project_phase_progress').select('phase_code, planned_date, actual_date, progress').eq('project_id', projectId)
  return (data ?? []) as PhaseRow[]
}

export type Member = { user_id: string; site_role: string; full_name: string; status: string }

export async function getMembers(projectId: string): Promise<Member[]> {
  const { data } = await sb()
    .from('project_members')
    .select('user_id, site_role, added_at, users!project_members_user_id_fkey(full_name, status)')
    .eq('project_id', projectId)
    .order('added_at')
  return ((data ?? []) as unknown as { user_id: string; site_role: string; users: { full_name: string; status: string } | null }[]).map((m) => ({
    user_id: m.user_id,
    site_role: m.site_role,
    full_name: m.users?.full_name ?? '—',
    status: m.users?.status ?? 'active',
  }))
}

/** موظّفون مفعَّلون يدخلون الحضائر — من يُختار منهم الفريق */
export async function getSiteStaff(): Promise<{ id: string; full_name: string; roles: string[] }[]> {
  // من يدخل الحضائر فعلاً: بدوره، أو بما زِيد له هو (النظرة تحسب الاثنين)
  const { data: workers } = await sb().from('user_effective_permissions').select('user_id').eq('permission_code', 'sites.work')
  const ids = [...new Set((workers ?? []).map((w) => w.user_id as string))]
  if (ids.length === 0) return []
  const { data } = await sb()
    .from('users')
    .select('id, full_name, user_roles!user_roles_user_id_fkey(roles(code))')
    .eq('kind', 'staff')
    .eq('status', 'active')
    .in('id', ids)
    .order('full_name')
  type Row = { id: string; full_name: string; user_roles: { roles: { code: string } | null }[] }
  return ((data ?? []) as unknown as Row[]).map((u) => ({
    id: u.id,
    full_name: u.full_name,
    roles: u.user_roles.map((r) => r.roles?.code ?? '').filter(Boolean),
  }))
}

export type Task = {
  id: string
  phase_code: string | null
  title: string
  details: string | null
  assigned_to: string | null
  assignee: string | null
  due_date: string | null
  status: string
  done_at: string | null
  done_note: string | null
  template: Named | null
}

const TASK_COLUMNS =
  'id, phase_code, title, details, assigned_to, due_date, status, done_at, done_note, created_at, users!site_tasks_assigned_to_fkey(full_name), site_task_templates(title_ar, title_fr)'
type TaskRow = Omit<Task, 'assignee' | 'template'> & { users: { full_name: string } | null; site_task_templates: { title_ar: string; title_fr: string } | null }
const toTask = (r: TaskRow): Task => ({
  id: r.id,
  phase_code: r.phase_code,
  title: r.title,
  details: r.details,
  assigned_to: r.assigned_to,
  assignee: r.users?.full_name ?? null,
  due_date: r.due_date,
  status: r.status,
  done_at: r.done_at,
  done_note: r.done_note,
  template: r.site_task_templates ? { name_ar: r.site_task_templates.title_ar, name_fr: r.site_task_templates.title_fr } : null,
})

export async function getTasks(projectId: string): Promise<Task[]> {
  const { data } = await sb().from('site_tasks').select(TASK_COLUMNS).eq('project_id', projectId).order('created_at').limit(500)
  return ((data ?? []) as unknown as TaskRow[]).map(toTask)
}

/** مهمّة وحدها، لشاشتها (04/12/2026) — من هذه الحضيرة برك */
export async function getTask(projectId: string, taskId: string): Promise<Task | null> {
  const { data } = await sb().from('site_tasks').select(TASK_COLUMNS).eq('project_id', projectId).eq('id', taskId).maybeSingle()
  return data ? toTask(data as unknown as TaskRow) : null
}

export type TaskTemplate = { id: string; phase_code: string; title_ar: string; title_fr: string }

export const getTaskTemplates = cache(async (): Promise<TaskTemplate[]> => {
  const { data } = await sb().from('site_task_templates').select('id, phase_code, title_ar, title_fr').eq('is_active', true).order('sort')
  return (data ?? []) as TaskTemplate[]
})

// ───────────────────────────────────────────────── تقرير اليوم

export type Report = {
  id: string
  ref: string
  project_id: string
  report_date: string
  phase_code: string | null
  work_category_id: string | null
  weather: string | null
  status: ReportStatus
  return_note: string | null
  submitted_at: string | null
  validated_at: string | null
  submitter: string | null
  validator: string | null
}

const REPORT_COLUMNS =
  'id, ref, project_id, report_date, phase_code, work_category_id, weather, status, return_note, submitted_at, validated_at, submitter:users!site_reports_submitted_by_fkey(full_name), validator:users!site_reports_validated_by_fkey(full_name)'

type ReportJoin = Omit<Report, 'submitter' | 'validator'> & { submitter: { full_name: string } | null; validator: { full_name: string } | null }
const toReport = (r: ReportJoin): Report => ({ ...r, submitter: r.submitter?.full_name ?? null, validator: r.validator?.full_name ?? null })

export async function getReport(projectId: string, date: string): Promise<Report | null> {
  const { data } = await sb().from('site_reports').select(REPORT_COLUMNS).eq('project_id', projectId).eq('report_date', date).maybeSingle()
  return data ? toReport(data as unknown as ReportJoin) : null
}

export async function getReports(projectId: string, limit = 400): Promise<Report[]> {
  const { data } = await sb().from('site_reports').select(REPORT_COLUMNS).eq('project_id', projectId).order('report_date', { ascending: false }).limit(limit)
  return ((data ?? []) as unknown as ReportJoin[]).map(toReport)
}

export type Entry = { id: string; report_id: string; author_id: string; author: string; site_role: string | null; body: string; issues: string | null }

export async function getEntries(reportIds: readonly string[]): Promise<Entry[]> {
  if (reportIds.length === 0) return []
  const { data } = await sb()
    .from('site_report_entries')
    .select('id, report_id, author_id, site_role, body, issues, created_at, users!site_report_entries_author_id_fkey(full_name)')
    .in('report_id', reportIds as string[])
    .order('created_at')
  type Row = Omit<Entry, 'author'> & { users: { full_name: string } | null }
  return ((data ?? []) as unknown as Row[]).map((r) => ({ id: r.id, report_id: r.report_id, author_id: r.author_id, author: r.users?.full_name ?? '—', site_role: r.site_role, body: r.body, issues: r.issues }))
}

export type Cost = {
  id: string
  report_id: string
  kind: string
  labor_category_id: string | null
  label: string
  unit: string
  quantity: number
  unit_amount: number
  vat_rate: number
  amount: number
  expense_id: string | null
  /** لمن دُفع: اسم الخدّام، الناقل، الدكّان */
  payee: string | null
  /** الخدّام في قائمة الحضيرة (سطر حضور) */
  worker_id: string | null
  created_by: string | null
  /** اسم الاختصاص باللغتين، لسطور اليد العاملة */
  trade: Named | null
}

export async function getCosts(reportIds: readonly string[]): Promise<Cost[]> {
  if (reportIds.length === 0) return []
  const { data } = await sb()
    .from('site_report_costs')
    .select('id, report_id, kind, labor_category_id, label, unit, quantity, unit_amount, vat_rate, expense_id, payee, worker_id, created_by, created_at, labor_categories(name_ar, name_fr)')
    .in('report_id', reportIds as string[])
    .order('created_at')
  type Row = Omit<Cost, 'trade' | 'amount'> & { labor_categories: Named | null }
  return ((data ?? []) as unknown as Row[]).map(({ labor_categories, ...c }) => {
    const line = { ...c, quantity: Number(c.quantity), unit_amount: Number(c.unit_amount), vat_rate: Number(c.vat_rate) }
    return { ...line, amount: lineAmount(line), trade: labor_categories ?? null }
  })
}

export type LaborChoice = { id: string; code: string; name_ar: string; name_fr: string; unit: string; amount: number }

/** اختصاصات اليد العاملة المفعَّلة وتعريفتها الجارية: تُقترح في خانة الأجر */
export async function getLaborChoices(): Promise<LaborChoice[]> {
  const [{ data: categories }, { data: rates }] = await Promise.all([
    sb().from('labor_categories').select('id, code, name_ar, name_fr').eq('is_active', true).order('sort'),
    sb().from('labor_rates').select('labor_category_id, unit, amount').eq('is_current', true).is('governorate_code', null),
  ])
  const rateOf = new Map(((rates ?? []) as { labor_category_id: string; unit: string; amount: number }[]).map((r) => [r.labor_category_id, r]))
  return ((categories ?? []) as { id: string; code: string; name_ar: string; name_fr: string }[]).map((c) => {
    const rate = rateOf.get(c.id)
    return { ...c, unit: rate?.unit === 'm2' ? 'm2' : 'jour', amount: rate ? Number(rate.amount) : 0 }
  })
}

// ───────────────────────────────────────────────── الصور والفيديو

export type Media = {
  id: string
  project_id: string
  report_id: string | null
  phase_code: string | null
  kind: 'photo' | 'video'
  video_url: string | null
  /** فيديو مرفوع (موش رابط): مسارو في السلّة الخاصّة — يتعرض برابط موقّع (lib/site-video.ts) */
  storage_path: string | null
  /** شكون يحكي في الفيديو، ورضا الحريف (24/11/2026) */
  speaker: 'client' | 'owner' | 'team' | null
  rating: number | null
  caption: string | null
  taken_on: string
  in_story: boolean
  uploaded_by: string | null
  uploader: string | null
  created_at: string
  /** نحّاه مسؤول النشر (25/11/2026): متخبّي، ما يدخلش القصّة، وما يتفسخش */
  discarded_at: string | null
  /** الفيديو النهائي بعد المونتاج */
  is_final: boolean
}

const MEDIA_COLUMNS =
  'id, project_id, report_id, phase_code, kind, video_url, storage_path, speaker, rating, caption, taken_on, in_story, uploaded_by, created_at, discarded_at, is_final, users!site_media_uploaded_by_fkey(full_name)'
type MediaJoin = Omit<Media, 'uploader'> & { users: { full_name: string } | null }
const toMedia = (m: MediaJoin): Media => ({
  id: m.id,
  project_id: m.project_id,
  report_id: m.report_id,
  phase_code: m.phase_code,
  kind: m.kind,
  video_url: m.video_url,
  storage_path: m.storage_path,
  speaker: m.speaker,
  rating: m.rating == null ? null : Number(m.rating),
  caption: m.caption,
  taken_on: m.taken_on,
  in_story: m.in_story,
  uploaded_by: m.uploaded_by,
  uploader: m.users?.full_name ?? null,
  created_at: m.created_at,
  discarded_at: m.discarded_at ?? null,
  is_final: m.is_final === true,
})

/** فيديو مرفوع = ملفّ (موش رابط يوتيوب/فيسبوك) */
export const isVideoFile = (m: Pick<Media, 'kind' | 'storage_path'>): boolean => m.kind === 'video' && Boolean(m.storage_path)

export async function getMedia(projectId: string, filter: { reportId?: string; storyOnly?: boolean } = {}): Promise<Media[]> {
  let query = sb().from('site_media').select(MEDIA_COLUMNS).eq('project_id', projectId)
  if (filter.reportId) query = query.eq('report_id', filter.reportId)
  if (filter.storyOnly) query = query.eq('in_story', true)
  const { data } = await query.order('taken_on').order('created_at').limit(2000)
  return ((data ?? []) as unknown as MediaJoin[]).map(toMedia)
}

// ───────────────────────────────────────────────── قصّة النجاح

export type StoryMedia = Pick<Media, 'id' | 'phase_code' | 'kind' | 'video_url' | 'storage_path' | 'speaker' | 'rating' | 'caption' | 'taken_on'>

/** صور القصّة وفيديوهاتها كما تُعرض للعموم: المختارة وحدها، وبلا اسم من رفعها */
export async function getStoryMedia(projectId: string): Promise<StoryMedia[]> {
  const { data } = await sb()
    .from('site_media')
    .select('id, phase_code, kind, video_url, storage_path, speaker, rating, caption, taken_on')
    .eq('project_id', projectId)
    .eq('in_story', true)
    .order('taken_on')
    .order('created_at')
    .limit(500)
  return ((data ?? []) as StoryMedia[]).map((m) => ({ ...m, rating: m.rating == null ? null : Number(m.rating) }))
}

export type Story = {
  project_id: string
  slug: string
  title_ar: string
  title_fr: string
  summary_ar: string | null
  summary_fr: string | null
  cover_media_id: string | null
  status: 'draft' | 'published'
  published_at: string | null
}

const STORY_COLUMNS = 'project_id, slug, title_ar, title_fr, summary_ar, summary_fr, cover_media_id, status, published_at'

export async function getStory(projectId: string): Promise<Story | null> {
  const { data } = await sb().from('success_stories').select(STORY_COLUMNS).eq('project_id', projectId).maybeSingle()
  return (data as Story | null) ?? null
}

export type PublicStory = Story & { project: Pick<SiteProject, 'built_area_m2' | 'floors' | 'project_types' | 'governorates'>; cover: string | null; photos: number }

type StoryJoin = Story & { projects: { built_area_m2: number | null; floors: number | null; project_types: Named | null; governorates: Named | null } | null }

/**
 * ما يُعرض للعموم من مشروعٍ منشورة قصّته: العنوان المكتوب للقصّة، نوع البناء، مساحته،
 * طوابقه وولايته. اسم المشروع الداخلي، عنوانه، حريفه ومصاريفه لا تُقرأ هنا أصلاً.
 */
const STORY_PUBLIC = `${STORY_COLUMNS}, projects(built_area_m2, floors, project_types(name_ar, name_fr), governorates(name_ar, name_fr))`

async function withCover(rows: StoryJoin[]): Promise<PublicStory[]> {
  if (rows.length === 0) return []
  const { data: media } = await sb()
    .from('site_media')
    .select('id, project_id')
    .in('project_id', rows.map((r) => r.project_id))
    .eq('in_story', true)
    .eq('kind', 'photo')
    .order('taken_on')
    .order('created_at')
  const photos = (media ?? []) as { id: string; project_id: string }[]
  return rows.map((r) => {
    const own = photos.filter((m) => m.project_id === r.project_id)
    const cover = own.find((m) => m.id === r.cover_media_id) ?? own[own.length - 1] ?? null
    return {
      project_id: r.project_id,
      slug: r.slug,
      title_ar: r.title_ar,
      title_fr: r.title_fr,
      summary_ar: r.summary_ar,
      summary_fr: r.summary_fr,
      cover_media_id: r.cover_media_id,
      status: r.status,
      published_at: r.published_at,
      project: {
        // ما لم يُكتب لا يُخترع: لا «صفر متر» ولا «طابق واحد» لسور
        built_area_m2: r.projects?.built_area_m2 == null ? null : Number(r.projects.built_area_m2),
        floors: r.projects?.floors == null ? null : Number(r.projects.floors),
        project_types: r.projects?.project_types ?? null,
        governorates: r.projects?.governorates ?? null,
      },
      cover: cover?.id ?? null,
      photos: own.length,
    }
  })
}

export async function getPublishedStories(limit = 60): Promise<PublicStory[]> {
  const { data } = await sb().from('success_stories').select(STORY_PUBLIC).eq('status', 'published').order('published_at', { ascending: false }).limit(limit)
  return withCover((data ?? []) as unknown as StoryJoin[])
}

/**
 * قصص منشورة لحضائر بُنيت بطريقة معيّنة — «نعملو ديمونستراسيون حقيقية … يشوفها كيفاش يتبنى»
 * (صاحب المشروع، 19/11/2026). الحضيرة الحقيقية هي العرض: صورها يوماً بيوم، من تقاريرها.
 */
export async function getStoriesByMethod(methodCode: string, limit = 6): Promise<PublicStory[]> {
  const { data: projects } = await sb().from('projects').select('id').eq('construction_method', methodCode).limit(500)
  const ids = ((projects ?? []) as { id: string }[]).map((p) => p.id)
  if (ids.length === 0) return []
  const { data } = await sb().from('success_stories').select(STORY_PUBLIC).eq('status', 'published').in('project_id', ids).order('published_at', { ascending: false }).limit(limit)
  return withCover((data ?? []) as unknown as StoryJoin[])
}

export async function getPublishedStory(slug: string): Promise<PublicStory | null> {
  const { data, error } = await sb().from('success_stories').select(STORY_PUBLIC).eq('slug', slug).eq('status', 'published').maybeSingle()
  // قراءة فشلت ≠ قصّة موش موجودة (أوديت 05/12/2026 العشية): ترمي، وما يتحفظش 404
  if (error) throw new Error(`success_stories: ${error.code ?? 'read failed'}`)
  if (!data) return null
  return (await withCover([data as unknown as StoryJoin]))[0] ?? null
}
