'use server'

import { revalidatePath, revalidatePublic } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff, type Session } from '@/lib/auth'
import { parseDecimal } from '@/lib/format'
import { isUuid, opt, str, withFlash } from '@/lib/form'
import { toLocale, type Locale } from '@/lib/i18n'
import { getLastCrew, getNeedSuppliers, getSiteOrder, getSiteWorkers, getWorkerList } from '@/lib/site-day-queries'
import { matchMaterial, needSummary, parseNeedLines } from '@/lib/need-lines'
import { needCatalogue, needUnits } from '@/lib/need-sourcing-queries'
import { getCosts, getLaborChoices, getMembers, getPhaseRows, getPhases, getSiteAccess, getSiteStaff, getStory, getStoryAccess, getTaskTemplates } from '@/lib/site-queries'
import {
  ATTENDANCE_MAX,
  DELIVERY_NOTES_PER_ORDER,
  DELIVERY_NOTES_PER_UPLOAD,
  PHOTOS_PER_REPORT,
  PHOTOS_PER_UPLOAD,
  VIDEOS_PER_REPORT,
  cleanWorkerName,
  costTotals,
  currentPhase,
  defaultVat,
  isCostKind,
  isIsoDate,
  isSiteRole,
  isStoryShift,
  isTaskStatus,
  isVatChoice,
  isWeather,
  nextStep,
  receptionLines,
  reportDateOk,
  storyReady,
  storySlug,
  tunisToday,
  videoHost,
  workerKey,
  type SiteAccess,
  type StoryAccess,
} from '@/lib/sites'
import { ensureSiteWorker } from '@/lib/site-workers'
import { recordSitePhoto } from '@/lib/photo-meta'
import { removeStored, storeUpload } from '@/lib/storage'
import { checkUploadedVideo, prepareVideoUpload, removeVideo } from '@/lib/site-video'
import { VIDEO_MAX_BYTES, isVideoPath, videoMime } from '@/lib/story-media'
import { sb } from '@/lib/supabase'

/**
 * متابعة الحضيرة وقصّة النجاح — العمليات (طلب صاحب المشروع، 18/11/2026).
 *
 * كلّ عملية: هويّة موظّف بصلاحيتها ← ثمّ باب الحضيرة (gate): عضوٌ في فريقها أو من له
 * «الحضائر كلّها». معرّف المشروع يأتي من النموذج فلا يُصدَّق حتّى يمرّ بالباب.
 *
 * الصلاحية للشخص (24/11/2026): «يوزّع المهامّ» لا تفتح له إلّا حضائر فريقه، و«يكتب الخدّامة»
 * و«يسجّل المصاريف» علامتان منفصلتان — واحد نعطيه وواحد ما نعطيهش.
 *
 * المال: خدّامة اليوم ومصاريفه تُكتب في التقرير ولا تدخل دفتر المصاريف إلّا بالمصادقة
 * (القاعدة: validate_site_report). بعدها التقرير مجمَّد كأيّ سطر مال.
 */

const base = (locale: Locale): string => `/${locale}/admin/chantiers`

async function gate(session: Session, locale: Locale, projectId: string): Promise<SiteAccess> {
  if (!isUuid(projectId)) redirect(withFlash(base(locale), 'err', 'not_found'))
  const access = await getSiteAccess(session, projectId)
  if (!access) redirect(withFlash(base(locale), 'err', 'not_found'))
  return access
}

/**
 * باب القصّة (25/11/2026): مكلَّف بقصّة هذه الحضيرة، أو يحمل «يحضّر قصّة النجاح» في حضيرة يدخلها.
 * لا يفتح شيئاً آخر من الحضيرة: التقارير والمهامّ والمصاريف تمرّ بـgate.
 */
async function storyDoor(session: Session, locale: Locale, projectId: string): Promise<StoryAccess> {
  if (!isUuid(projectId)) redirect(withFlash(base(locale), 'err', 'not_found'))
  const story = await getStoryAccess(session, projectId)
  if (!story?.prepare) redirect(withFlash(base(locale), 'err', 'not_found'))
  return story
}

type ReportRef = { id: string; ref: string; status: string; phase_code: string | null }

const findReport = async (projectId: string, date: string): Promise<ReportRef | null> => {
  const { data } = await sb().from('site_reports').select('id, ref, status, phase_code').eq('project_id', projectId).eq('report_date', date).maybeSingle()
  return (data as ReportRef | null) ?? null
}

/** تقرير هذا اليوم، يُفتح مسودّةً على المرحلة الجارية إن لم يوجد */
async function ensureReport(session: Session, access: SiteAccess, projectId: string, date: string): Promise<ReportRef | 'date' | 'closed' | 'error'> {
  const existing = await findReport(projectId, date)
  if (existing) return existing
  if (!reportDateOk(date, tunisToday(), access.all)) return 'date'
  const [{ data: project }, phases, rows] = await Promise.all([
    sb().from('projects').select('status').eq('id', projectId).maybeSingle(),
    getPhases(),
    getPhaseRows(projectId),
  ])
  if (!project) return 'error'
  if (project.status === 'archived') return 'closed'
  const { data, error } = await sb()
    .from('site_reports')
    .insert({ project_id: projectId, report_date: date, phase_code: currentPhase(phases, rows)?.code ?? null, created_by: session.userId })
    .select('id, ref, status, phase_code')
    .single()
  // عضوٌ آخر فتحه في نفس اللحظة: نأخذ تقريره
  if (error || !data) return (await findReport(projectId, date)) ?? 'error'
  return data as ReportRef
}

const REPORT_ERRORS: Record<'date' | 'closed' | 'error', string> = { date: 'report_date', closed: 'site_closed', error: 'generic' }

// ───────────────────────────────────────────────── الفريق (من يكوّن فرق الحضائر)

export async function addSiteMemberAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'sites.team')
  const projectId = str(form, 'project_id')
  await gate(actor, locale, projectId)
  const page = `${base(locale)}/${projectId}/equipe`

  const userId = str(form, 'user_id')
  const role = str(form, 'site_role')
  if (!isUuid(userId) || !isSiteRole(role)) redirect(withFlash(page, 'err', 'member_invalid'))
  // حسابٌ مفعَّل له صلاحية العمل في الحضائر، لا أيّ معرّف
  const staff = await getSiteStaff()
  if (!staff.some((u) => u.id === userId)) redirect(withFlash(page, 'err', 'member_invalid'))

  const { error } = await sb()
    .from('project_members')
    .upsert({ project_id: projectId, user_id: userId, site_role: role, added_by: actor.userId }, { onConflict: 'project_id,user_id' })
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, 'site.member_add', 'project', projectId, { after: { user_id: userId, site_role: role } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'member_added'))
}

export async function removeSiteMemberAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'sites.team')
  const projectId = str(form, 'project_id')
  await gate(actor, locale, projectId)
  const page = `${base(locale)}/${projectId}/equipe`
  const userId = str(form, 'user_id')
  if (!isUuid(userId)) redirect(withFlash(page, 'err', 'not_found'))

  const { error } = await sb().from('project_members').delete().eq('project_id', projectId).eq('user_id', userId)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await audit(actor, 'site.member_remove', 'project', projectId, { before: { user_id: userId } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'deleted'))
}

// ───────────────────────────────────────────────── المهامّ

/** من يُسنَد إليه: عضوٌ في فريق هذه الحضيرة، أو لا أحد */
async function assigneeOf(form: FormData, projectId: string): Promise<string | null | 'invalid'> {
  const id = str(form, 'assigned_to')
  if (!id) return null
  if (!isUuid(id)) return 'invalid'
  const members = await getMembers(projectId)
  return members.some((m) => m.user_id === id) ? id : 'invalid'
}

/**
 * صفحة الحضيرة خفيفة (04/12/2026، «باهي كمّل خفّف صفحة الحضيرة»): كلّ نموذج في شاشتو، والنتيجة فوق.
 * مهمّة جديدة ← شاشتها؛ مهامّ المرحلة ← صفحة الحضيرة؛ بديت / كملت / المكلَّف ← شاشة المهمّة؛
 * المراحل ← شاشة المراحل؛ الفريق ← شاشة الفريق. الغلطة ترجع للشاشة اللي تبعث منها.
 */
const taskScreen = (locale: Locale, projectId: string, taskId: string): string => `${base(locale)}/${projectId}/taches/${taskId}`
const newTaskScreen = (locale: Locale, projectId: string): string => `${base(locale)}/${projectId}/taches/nouvelle`

export async function saveSiteTaskAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'sites.tasks')
  const projectId = str(form, 'project_id')
  await gate(actor, locale, projectId)
  const page = `${base(locale)}/${projectId}`
  const screen = newTaskScreen(locale, projectId)

  const title = str(form, 'title')
  const phase = str(form, 'phase_code')
  const due = str(form, 'due_date')
  if (title.length < 2) redirect(withFlash(screen, 'err', 'task_title'))
  if (due && !isIsoDate(due)) redirect(withFlash(screen, 'err', 'date_bad'))
  const phases = await getPhases()
  if (phase && !phases.some((p) => p.code === phase)) redirect(withFlash(screen, 'err', 'not_found'))
  const assignee = await assigneeOf(form, projectId)
  if (assignee === 'invalid') redirect(withFlash(screen, 'err', 'member_invalid'))

  const { data, error } = await sb()
    .from('site_tasks')
    .insert({
      project_id: projectId,
      phase_code: phase || null,
      title: title.slice(0, 160),
      details: opt(form, 'details')?.slice(0, 600) ?? null,
      assigned_to: assignee,
      due_date: due || null,
      created_by: actor.userId,
    })
    .select('id')
    .single()
  if (error || !data) redirect(withFlash(screen, 'err', 'generic'))
  revalidatePath(page)
  redirect(withFlash(taskScreen(locale, projectId, data.id as string), 'ok', 'task_added'))
}

/** المكلَّف والأجل لمهمّة موجودة — ما يُبدَّل بعد تحميل المهامّ الجاهزة */
export async function assignSiteTaskAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'sites.tasks')
  const projectId = str(form, 'project_id')
  await gate(actor, locale, projectId)
  const page = `${base(locale)}/${projectId}`
  const id = str(form, 'task_id')
  const due = str(form, 'due_date')
  if (!isUuid(id)) redirect(withFlash(page, 'err', 'not_found'))
  const screen = taskScreen(locale, projectId, id)
  if (due && !isIsoDate(due)) redirect(withFlash(screen, 'err', 'date_bad'))
  const assignee = await assigneeOf(form, projectId)
  if (assignee === 'invalid') redirect(withFlash(screen, 'err', 'member_invalid'))

  const { error } = await sb().from('site_tasks').update({ assigned_to: assignee, due_date: due || null }).eq('id', id).eq('project_id', projectId)
  if (error) redirect(withFlash(screen, 'err', 'generic'))
  revalidatePath(page)
  redirect(withFlash(screen, 'ok', 'saved'))
}

/** مهامّ المرحلة الجاهزة تُحمَّل بضغطة. ما حُمّل من قبل لا يتكرّر. النتيجة: صفحة الحضيرة والمهامّ فيها. */
export async function loadPhaseTasksAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'sites.tasks')
  const projectId = str(form, 'project_id')
  await gate(actor, locale, projectId)
  const page = `${base(locale)}/${projectId}`
  const screen = newTaskScreen(locale, projectId)

  const phase = str(form, 'phase_code')
  const assignee = await assigneeOf(form, projectId)
  if (assignee === 'invalid') redirect(withFlash(screen, 'err', 'member_invalid'))
  const templates = (await getTaskTemplates()).filter((x) => x.phase_code === phase)
  if (templates.length === 0) redirect(withFlash(screen, 'err', 'not_found'))

  const { data: loaded } = await sb().from('site_tasks').select('template_id').eq('project_id', projectId).not('template_id', 'is', null)
  const have = new Set((loaded ?? []).map((r) => r.template_id as string))
  const rows = templates
    .filter((x) => !have.has(x.id))
    .map((x) => ({
      project_id: projectId,
      phase_code: phase,
      template_id: x.id,
      title: locale === 'fr' ? x.title_fr : x.title_ar,
      assigned_to: assignee,
      created_by: actor.userId,
    }))
  if (rows.length > 0) {
    const { error } = await sb().from('site_tasks').insert(rows)
    if (error) redirect(withFlash(screen, 'err', 'generic'))
  }
  revalidatePath(page)
  redirect(withFlash(page, 'ok', rows.length > 0 ? 'tasks_loaded' : 'tasks_already'))
}

/** تتنحّى من شاشتها بعد «أكّد»؛ النتيجة صفحة الحضيرة */
export async function deleteSiteTaskAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'sites.tasks')
  const projectId = str(form, 'project_id')
  await gate(actor, locale, projectId)
  const page = `${base(locale)}/${projectId}`
  const id = str(form, 'task_id')
  if (!isUuid(id)) redirect(withFlash(page, 'err', 'not_found'))

  const { error } = await sb().from('site_tasks').delete().eq('id', id).eq('project_id', projectId)
  if (error) redirect(withFlash(taskScreen(locale, projectId, id), 'err', 'generic'))
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'deleted'))
}

/** «بديت» / «كملت»: صاحب المهمّة، أو من يسيّر الحضيرة. مهمّة بلا صاحب يأخذها من يبدؤها. */
export async function setSiteTaskStatusAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.work')
  const projectId = str(form, 'project_id')
  const access = await gate(session, locale, projectId)
  const page = `${base(locale)}/${projectId}`
  const id = str(form, 'task_id')
  const to = str(form, 'to')
  if (!isUuid(id) || !isTaskStatus(to)) redirect(withFlash(page, 'err', 'not_found'))
  const screen = taskScreen(locale, projectId, id)

  const { data: task } = await sb().from('site_tasks').select('id, assigned_to, status').eq('id', id).eq('project_id', projectId).maybeSingle()
  if (!task) redirect(withFlash(page, 'err', 'not_found'))
  const mine = task.assigned_to === session.userId || task.assigned_to === null
  if (!access.costs && !access.tasks && !mine) redirect(withFlash(screen, 'err', 'forbidden'))

  const done = to === 'done'
  const { error } = await sb()
    .from('site_tasks')
    .update({
      status: to,
      assigned_to: task.assigned_to ?? (access.member ? session.userId : null),
      done_at: done ? new Date().toISOString() : null,
      done_by: done ? session.userId : null,
      done_note: done ? (opt(form, 'done_note')?.slice(0, 400) ?? null) : null,
    })
    .eq('id', id)
    .eq('project_id', projectId)
  if (error) redirect(withFlash(screen, 'err', 'generic'))
  revalidatePath(page)
  redirect(withFlash(screen, 'ok', done ? 'task_done' : 'saved'))
}

/** نسبة تقدّم مرحلة، من شاشة المراحل. مرحلةٌ بلغت المئة تأخذ تاريخ اليوم إن لم يُكتب لها تاريخ. */
export async function setPhaseProgressAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'sites.tasks')
  const projectId = str(form, 'project_id')
  await gate(actor, locale, projectId)
  const page = `${base(locale)}/${projectId}/etapes`

  const phase = str(form, 'phase_code')
  const progress = Number.parseInt(str(form, 'progress'), 10)
  if (!Number.isFinite(progress) || progress < 0 || progress > 100) redirect(withFlash(page, 'err', 'rate_invalid'))
  const phases = await getPhases()
  if (!phases.some((p) => p.code === phase)) redirect(withFlash(page, 'err', 'not_found'))

  const { data: before } = await sb().from('project_phase_progress').select('progress, actual_date').eq('project_id', projectId).eq('phase_code', phase).maybeSingle()
  const row: Record<string, unknown> = { project_id: projectId, phase_code: phase, progress, updated_by: actor.userId, updated_at: new Date().toISOString() }
  if (progress === 100 && !before?.actual_date) row.actual_date = tunisToday()
  const { error } = await sb().from('project_phase_progress').upsert(row, { onConflict: 'project_id,phase_code' })
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, 'project.phase', 'project', projectId, { before: before ?? null, after: { phase_code: phase, progress } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'saved'))
}

// ───────────────────────────────────────────────── تقرير اليوم

const reportPage = (locale: Locale, projectId: string, date: string, step?: string): string =>
  `${base(locale)}/${projectId}/rapport/${date}${step ? `?step=${step}` : ''}`

/** الخطوة 1 — «شنوّا عملت اليوم»: كلّ عضو يكتب سطره. المرحلة والطقس يكتبهما من يسيّر الحضيرة. */
export async function saveReportDayAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.work')
  const projectId = str(form, 'project_id')
  const access = await gate(session, locale, projectId)
  const date = str(form, 'date')
  if (!isIsoDate(date)) redirect(withFlash(`${base(locale)}/${projectId}`, 'err', 'date_bad'))
  const page = reportPage(locale, projectId, date, 'jour')

  const body = str(form, 'body')
  if (body.length < 2) redirect(withFlash(page, 'err', 'entry_required'))
  const report = await ensureReport(session, access, projectId, date)
  if (typeof report === 'string') redirect(withFlash(`${base(locale)}/${projectId}`, 'err', REPORT_ERRORS[report]))
  if (report.status === 'validated') redirect(withFlash(page, 'err', 'report_locked'))

  if (access.costs) {
    const phase = str(form, 'phase_code')
    const weather = str(form, 'weather')
    const phases = await getPhases()
    const patch: Record<string, unknown> = {}
    if (phases.some((p) => p.code === phase)) patch.phase_code = phase
    if (weather === '' || isWeather(weather)) patch.weather = weather || null
    if (Object.keys(patch).length > 0) {
      const { error } = await sb().from('site_reports').update(patch).eq('id', report.id)
      if (error) redirect(withFlash(page, 'err', 'generic'))
      // صور اليوم تتبع مرحلة تقريره
      if (patch.phase_code) await sb().from('site_media').update({ phase_code: patch.phase_code }).eq('report_id', report.id)
    }
  }

  const { error } = await sb()
    .from('site_report_entries')
    .upsert(
      {
        report_id: report.id,
        author_id: session.userId,
        site_role: access.role,
        body: body.slice(0, 2000),
        issues: opt(form, 'issues')?.slice(0, 1000) ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'report_id,author_id' }
    )
  if (error) redirect(withFlash(page, 'err', 'generic'))

  revalidatePath(reportPage(locale, projectId, date))
  redirect(reportPage(locale, projectId, date, nextStep('jour', access)))
}

/**
 * مسودّة يكتب فيها من أُعطي ذلك: خطوة الخدّامة لمن «يكتب خدّامة اليوم وأجورهم»، وخطوة المصاريف لمن
 * «يسجّل مصاريف اليوم الأخرى». المبعوث لا يُعدَّل حتّى يُردّ للتصحيح.
 */
async function costsGate(session: Session, locale: Locale, projectId: string, date: string, step: 'equipe' | 'frais'): Promise<{ access: SiteAccess; report: ReportRef; page: string }> {
  const access = await gate(session, locale, projectId)
  const site = `${base(locale)}/${projectId}`
  if (!isIsoDate(date)) redirect(withFlash(site, 'err', 'date_bad'))
  const page = reportPage(locale, projectId, date, step)
  if (!(step === 'equipe' ? access.pay : access.expenses)) redirect(withFlash(site, 'err', 'forbidden'))
  const report = await ensureReport(session, access, projectId, date)
  if (typeof report === 'string') redirect(withFlash(site, 'err', REPORT_ERRORS[report]))
  if (report.status !== 'draft') redirect(withFlash(page, 'err', 'report_locked'))
  return { access, report, page }
}

/**
 * «كمّل» في خطوة الخدّامة والمصاريف (28/11/2026، صاحب المشروع من الهاتف: «زدناها مصاريف أخرى ما خذاهمش»): كان رابط
 * يعدّي للخطوة الجاية ويخلّي اللي مكتوب في النموذج. توّا هو زرّ في نفس النموذج: النموذج فارغ ← يعدّي برك؛ فيه حاجة ←
 * تتسجّل ومن بعد يعدّي، والرسالة فوق الخطوة الجاية. غلطة ← يقعد في خطوتو بالرسالة.
 */
const thenNext = (form: FormData): boolean => str(form, 'then') === 'next'

const amountOf = (raw: string): number | null => {
  if (raw === '') return 0
  const n = parseDecimal(raw)
  return n === null || n < 0 || n > 10_000_000 ? null : n
}

/**
 * الخطوة 2 — خدّامة اليوم بأسمائهم (24/11/2026): «خلص خدام كذا، شو اسمه الخدام اللي خذا فلوس».
 * سطرٌ لكلّ خدّام: اسمه، اختصاصه، كم يوماً (أو كم متراً) وأجره. ما لم يُكتب يُعمَّر: الاختصاص والأجر
 * من آخر مرّة خدم فيها في هذه الحضيرة، وإلّا من تعريفة الاختصاص. الاسم لا يتكرّر في نفس اليوم.
 */
export async function addReportWorkerAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.work')
  const projectId = str(form, 'project_id')
  const date = str(form, 'date')
  const { access, report, page } = await costsGate(session, locale, projectId, date, 'equipe')
  const next = reportPage(locale, projectId, date, nextStep('equipe', access))

  const name = cleanWorkerName(str(form, 'worker_name'))
  if (thenNext(form) && name === '') redirect(next)
  await addWorkerLine(form, session, locale, projectId, report, page)
  revalidatePath(reportPage(locale, projectId, date))
  redirect(withFlash(thenNext(form) ? next : page, 'ok', 'worker_added'))
}

/** سطر خدّام جديد (ولّا معروف بإسمو) في تقرير اليوم — الغلطة ترجّع لخطوة الخدّامة برسالتها */
async function addWorkerLine(form: FormData, session: Session, locale: Locale, projectId: string, report: ReportRef, page: string): Promise<void> {
  const name = cleanWorkerName(str(form, 'worker_name'))
  if (name.length < 2) redirect(withFlash(page, 'err', 'worker_name'))
  const [choices, known, todays] = await Promise.all([getLaborChoices(), getSiteWorkers(projectId), getCosts([report.id])])
  if (todays.some((c) => c.kind === 'labor' && c.payee && workerKey(c.payee) === workerKey(name))) redirect(withFlash(page, 'err', 'worker_twice'))

  const before = known.find((w) => workerKey(w.name) === workerKey(name))
  const tradeId = str(form, 'labor_category_id') || before?.labor_category_id || ''
  const trade = choices.find((c) => c.id === tradeId)
  if (!trade) redirect(withFlash(page, 'err', 'worker_trade'))
  const quantityRaw = str(form, 'quantity')
  const quantity = quantityRaw === '' ? 1 : parseDecimal(quantityRaw)
  if (quantity === null || quantity <= 0 || quantity > 100_000) redirect(withFlash(page, 'err', 'quantity_invalid'))
  const rateRaw = str(form, 'rate')
  const rate = rateRaw === '' ? (before && before.unit_amount > 0 ? before.unit_amount : trade.amount) : amountOf(rateRaw)
  if (rate === null) redirect(withFlash(page, 'err', 'amount_invalid'))

  // قائمة خدّامة الحضيرة (30/11/2026): الخدّام يتزاد ليها (ولّا يتلقى فيها)، وسطر اليوم حضورو بأجرة القائمة
  const worker = await ensureSiteWorker(projectId, name, trade, rate, session.userId)
  if (!worker) redirect(withFlash(page, 'err', 'generic'))
  const { error } = await sb().from('site_report_costs').insert({
    report_id: report.id,
    kind: 'labor',
    labor_category_id: trade.id,
    label: locale === 'fr' ? trade.name_fr : trade.name_ar,
    payee: worker.name,
    worker_id: worker.id,
    unit: trade.unit,
    quantity,
    unit_amount: worker.day_rate > 0 ? worker.day_rate : rate,
    vat_rate: defaultVat('labor'),
    created_by: session.userId,
  })
  if (error) redirect(withFlash(page, 'err', error.code === '23505' ? 'worker_twice' : 'generic'))
}

/**
 * «حضور اليوم» (04/12/2026، صاحب المشروع: «الخدامة … عنده عهدة وعنده خدامة وش خلص وش مازال لهم»، كيما الماكيتة V2): جدول
 * فيه كلّ خدّامة الحضيرة اللي يخلصو بالنهار، ولكلّ واحد نهار كامل / نصّ نهار / غايب. نفس النموذج فيه «خدّام جديد»: كان
 * مكتوب يتزاد زادة. غايب ← سطرو يتنحّى؛ حاضر ← سطرو يتكتب ولّا يتبدّل عددو. الأجرة من القائمة (ولّا تعريفة الاختصاص).
 * النهار يبان في الحين في الكشف، أما ما يدخلش في الفلوس كان بعد ما الإدارة تصادق على التقرير («بالمصادقة»).
 */
export async function saveCrewAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.work')
  const projectId = str(form, 'project_id')
  const date = str(form, 'date')
  const { access, report, page } = await costsGate(session, locale, projectId, date, 'equipe')
  const next = reportPage(locale, projectId, date, nextStep('equipe', access))

  const [roster, choices, todays] = await Promise.all([getWorkerList(projectId), getLaborChoices(), getCosts([report.id])])
  let changed = 0
  for (const w of roster) {
    if (!w.active || w.unit !== 'jour') continue
    const raw = form.get(`att_${w.id}`)
    if (typeof raw !== 'string' || raw === '') continue
    const quantity = parseDecimal(raw)
    const line = todays.find((c) => c.kind === 'labor' && c.worker_id === w.id)
    if (quantity === null || quantity < 0 || (quantity > ATTENDANCE_MAX && quantity !== line?.quantity)) redirect(withFlash(page, 'err', 'quantity_invalid'))
    if (quantity === 0) {
      if (!line) continue
      const { error } = await sb().from('site_report_costs').delete().eq('id', line.id).eq('report_id', report.id)
      if (error) redirect(withFlash(page, 'err', 'generic'))
      changed++
      continue
    }
    if (line) {
      if (line.quantity === quantity) continue
      const { error } = await sb().from('site_report_costs').update({ quantity }).eq('id', line.id).eq('report_id', report.id)
      if (error) redirect(withFlash(page, 'err', 'generic'))
      changed++
      continue
    }
    const trade = choices.find((c) => c.id === w.labor_category_id)
    if (!trade) redirect(withFlash(page, 'err', 'worker_trade'))
    const { error } = await sb()
      .from('site_report_costs')
      .insert({
        report_id: report.id,
        kind: 'labor',
        labor_category_id: trade.id,
        label: locale === 'fr' ? trade.name_fr : trade.name_ar,
        payee: w.name,
        worker_id: w.id,
        unit: trade.unit,
        quantity,
        unit_amount: w.day_rate > 0 ? w.day_rate : trade.amount,
        vat_rate: defaultVat('labor'),
        created_by: session.userId,
      })
    // نفس الخدّام مكتوب بإسمو من قبل (سطر قديم بلا ربط): ما يتكتبش مرّتين
    if (error && error.code !== '23505') redirect(withFlash(page, 'err', 'generic'))
    if (!error) changed++
  }

  const added = cleanWorkerName(str(form, 'worker_name')) !== ''
  if (added) await addWorkerLine(form, session, locale, projectId, report, page)
  revalidatePath(reportPage(locale, projectId, date))
  if (changed > 0) {
    revalidatePath(`${base(locale)}/${projectId}/khlas`)
    await audit(session, 'site.attendance', 'site_report', report.id, { after: { ref: report.ref, date, changed } })
  }
  // «ثبّت الحضور» بلا تبديل (09/12/2026، تجربة كلّ البوطونات): الحضور اللي في الشاشة هو المسجّل، والصفحة تقولها —
  // قبل كانت ترجع كيما هي بلا كلمة، كأنّ البوطون ما خدمش. «كمّل» بلا تبديل يمشي للخطوة الجاية برك.
  const flash = added ? 'worker_added' : changed > 0 || !thenNext(form) ? 'attendance_saved' : null
  const target = thenNext(form) ? next : page
  redirect(flash ? withFlash(target, 'ok', flash) : target)
}

/** «كيما آخر نهار»: خدّامة آخر تقرير يُنسخون لليوم بأسمائهم واختصاصاتهم وأجورهم. من كُتب اليوم لا يتكرّر. */
export async function copyLastCrewAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.work')
  const projectId = str(form, 'project_id')
  const date = str(form, 'date')
  const { report, page } = await costsGate(session, locale, projectId, date, 'equipe')

  const [last, choices, todays] = await Promise.all([getLastCrew(projectId, date), getLaborChoices(), getCosts([report.id])])
  if (!last) redirect(withFlash(page, 'err', 'crew_none'))
  const have = new Set(todays.filter((c) => c.kind === 'labor' && c.payee).map((c) => workerKey(c.payee as string)))
  const rows = []
  for (const line of last.lines) {
    const name = cleanWorkerName(line.payee ?? '')
    const trade = choices.find((c) => c.id === line.labor_category_id)
    if (name.length < 2 || !trade || have.has(workerKey(name))) continue
    have.add(workerKey(name))
    // نفس الخدّام في القائمة، بأجرتو متاع القائمة (الإدارة تنجّم تكون صلّحتها)
    const worker = await ensureSiteWorker(projectId, name, trade, line.unit_amount, session.userId)
    if (!worker) continue
    rows.push({
      report_id: report.id,
      kind: 'labor',
      labor_category_id: trade.id,
      label: locale === 'fr' ? trade.name_fr : trade.name_ar,
      payee: worker.name,
      worker_id: worker.id,
      unit: trade.unit,
      // خدّام اليوم: يوم واحد. من يخلص بالمتر: أمتاره تتبدّل كلّ يوم، فتُنسخ كما كانت ليصحّحها
      quantity: trade.unit === 'jour' ? 1 : line.quantity,
      unit_amount: worker.day_rate > 0 ? worker.day_rate : line.unit_amount,
      vat_rate: defaultVat('labor'),
      created_by: session.userId,
    })
  }
  if (rows.length > 0) {
    const { error } = await sb().from('site_report_costs').insert(rows)
    if (error) redirect(withFlash(page, 'err', 'generic'))
  }
  revalidatePath(reportPage(locale, projectId, date))
  redirect(withFlash(page, 'ok', rows.length > 0 ? 'crew_copied' : 'crew_already'))
}

/** الخطوة 3 — مصروفٌ آخر من اليوم: شراء صغير، كراء معدّة، نقل… المبلغ كما دُفع. */
export async function addReportCostAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.work')
  const projectId = str(form, 'project_id')
  const date = str(form, 'date')
  const { access, report, page } = await costsGate(session, locale, projectId, date, 'frais')
  const next = reportPage(locale, projectId, date, nextStep('frais', access))

  const kind = str(form, 'kind')
  const label = str(form, 'label')
  const amountRaw = str(form, 'amount')
  if (thenNext(form) && label === '' && amountRaw === '' && str(form, 'payee') === '') redirect(next)
  const amount = parseDecimal(amountRaw)
  // «يطلب نقلة وتسجيل مصروف»: لمن دُفع — الناقل، الدكّان. اختياري، ويدخل الدفتر مع المصروف.
  const payee = cleanWorkerName(str(form, 'payee'))
  if (payee.length === 1) redirect(withFlash(page, 'err', 'payee_short'))
  if (!isCostKind(kind)) redirect(withFlash(page, 'err', 'kind_required'))
  if (label.length < 2) redirect(withFlash(page, 'err', 'label_required'))
  if (amount === null || amount <= 0 || amount > 10_000_000) redirect(withFlash(page, 'err', 'amount_invalid'))

  const { error } = await sb().from('site_report_costs').insert({
    report_id: report.id,
    kind,
    label: label.slice(0, 160),
    payee: payee || null,
    unit: 'forfait',
    quantity: 1,
    unit_amount: amount,
    vat_rate: defaultVat(kind),
    created_by: session.userId,
  })
  if (error) redirect(withFlash(page, 'err', 'generic'))
  revalidatePath(reportPage(locale, projectId, date))
  redirect(withFlash(thenNext(form) ? next : page, 'ok', 'cost_added'))
}

export async function removeReportCostAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.work')
  const projectId = str(form, 'project_id')
  const date = str(form, 'date')
  const id = str(form, 'cost_id')
  // أيّ خطوة؟ من السطر نفسه في القاعدة: خدّام ← خطوة الخدّامة، غيره ← خطوة المصاريف
  const { data: line } = isUuid(id) ? await sb().from('site_report_costs').select('id, kind').eq('id', id).maybeSingle() : { data: null }
  const { report, page } = await costsGate(session, locale, projectId, date, line?.kind === 'labor' ? 'equipe' : 'frais')
  if (!line) redirect(withFlash(page, 'err', 'not_found'))

  const { error } = await sb().from('site_report_costs').delete().eq('id', id).eq('report_id', report.id)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  revalidatePath(reportPage(locale, projectId, date))
  redirect(withFlash(page, 'ok', 'deleted'))
}

// ───────────────────────────────────────────────── الصور والفيديو

/**
 * الخطوة 4 — صور اليوم، عدّة في رفعة واحدة. المتصفّح يصغّرها قبل الإرسال
 * (components/SitePhotoInput) والخادم يفحص كلّ واحدة كأيّ ملفّ: النوع من بايتاتها والحجم.
 * تُنادى من الواجهة رفعةً رفعةً، فتردّ نتيجتها ولا تحوّل: الصفحة تُعاد بعد آخر رفعة.
 */
export async function uploadSitePhotosAction(form: FormData): Promise<{ ok: boolean; error?: string }> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.work')
  const projectId = str(form, 'project_id')
  const access = await gate(session, locale, projectId)
  const date = str(form, 'date')
  if (!isIsoDate(date)) return { ok: false, error: 'date_bad' }

  const files = form.getAll('photos').filter((v): v is File => typeof v !== 'string' && v.size > 0)
  if (files.length === 0) return { ok: false, error: 'file_missing' }
  if (files.length > PHOTOS_PER_UPLOAD) return { ok: false, error: 'too_many_files' }
  const report = await ensureReport(session, access, projectId, date)
  if (typeof report === 'string') return { ok: false, error: REPORT_ERRORS[report] }

  const { count } = await sb().from('site_media').select('id', { count: 'exact', head: true }).eq('report_id', report.id).eq('kind', 'photo')
  if ((count ?? 0) + files.length > PHOTOS_PER_REPORT) return { ok: false, error: 'too_many_files' }

  const caption = opt(form, 'caption')?.slice(0, 160) ?? null
  for (const file of files) {
    const stored = await storeUpload('site', file)
    if (!stored.ok) return { ok: false, error: stored.error }
    const { error } = await sb().from('site_media').insert({
      project_id: projectId,
      report_id: report.id,
      phase_code: report.phase_code,
      kind: 'photo',
      storage_path: stored.file.path,
      mime: stored.file.mime,
      size_bytes: stored.file.size,
      caption,
      taken_on: date,
      uploaded_by: session.userId,
    })
    if (error) {
      await removeStored('site', stored.file.path)
      return { ok: false, error: 'generic' }
    }
    // مقاسها ومغبّشتها (السرعة U1، lib/photo-meta.ts): بعد الإضافة وبلا ما يطيّح الرفع
    await recordSitePhoto(stored.file.path, stored.file.meta)
  }

  revalidatePath(reportPage(locale, projectId, date))
  return { ok: true }
}

/** فيديو اليوم: رابطٌ إلى حيث نُشر (يوتيوب، فيسبوك، انستغرام، تيك توك) */
export async function addSiteVideoAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.work')
  const projectId = str(form, 'project_id')
  const access = await gate(session, locale, projectId)
  const date = str(form, 'date')
  if (!isIsoDate(date)) redirect(withFlash(`${base(locale)}/${projectId}`, 'err', 'date_bad'))
  const page = reportPage(locale, projectId, date, 'photos')

  const url = str(form, 'video_url')
  if (!videoHost(url) || url.length > 300) redirect(withFlash(page, 'err', 'video_invalid'))
  const report = await ensureReport(session, access, projectId, date)
  if (typeof report === 'string') redirect(withFlash(`${base(locale)}/${projectId}`, 'err', REPORT_ERRORS[report]))

  const { error } = await sb().from('site_media').insert({
    project_id: projectId,
    report_id: report.id,
    phase_code: report.phase_code,
    kind: 'video',
    video_url: url,
    caption: opt(form, 'caption')?.slice(0, 160) ?? null,
    taken_on: date,
    uploaded_by: session.userId,
  })
  if (error) redirect(withFlash(page, 'err', 'generic'))
  revalidatePath(reportPage(locale, projectId, date))
  redirect(withFlash(page, 'ok', 'video_added'))
}

/**
 * فيديو اليوم مرفوع (28/11/2026، سيف: «خليه يهز تصاور الكل والفيديوهات الكل ونقص انت في الكبر نتاعهم»):
 * المرحلة 1 — عنوان رفع موقّع. المتصفّح يصغّر الفيديو الكبير ثمّ يبعثو مباشرة للتخزين (سلّة site-videos، خاصّة):
 * سقف الطلب على الاستضافة ما يهزّش فيديو. نفس الباب متاع تصاور اليوم.
 */
export async function prepareReportVideoAction(form: FormData): Promise<{ ok: boolean; error?: string; url?: string; path?: string; apikey?: string }> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.work')
  const projectId = str(form, 'project_id')
  const access = await gate(session, locale, projectId)
  const date = str(form, 'date')
  if (!isIsoDate(date)) return { ok: false, error: 'date_bad' }

  const mime = videoMime(str(form, 'mime'))
  if (!mime) return { ok: false, error: 'video_type' }
  const size = Number(str(form, 'size'))
  if (!(size > 0)) return { ok: false, error: 'file_missing' }
  if (size > VIDEO_MAX_BYTES) return { ok: false, error: 'video_too_big' }

  const report = await ensureReport(session, access, projectId, date)
  if (typeof report === 'string') return { ok: false, error: REPORT_ERRORS[report] }
  const { count } = await sb().from('site_media').select('id', { count: 'exact', head: true }).eq('report_id', report.id).eq('kind', 'video').not('storage_path', 'is', null)
  if ((count ?? 0) >= VIDEOS_PER_REPORT) return { ok: false, error: 'too_many_files' }

  const prepared = await prepareVideoUpload(mime)
  if (!prepared) return { ok: false, error: 'generic' }
  // المفتاح العمومي (publishable، معمول باش يتعطى للمتصفّح): خدمة التخزين تطلبو مع العنوان الموقّع
  return { ok: true, url: prepared.url, path: prepared.path, apikey: process.env.SUPABASE_PUBLISHABLE_KEY ?? undefined }
}

/**
 * المرحلة 2 — بعد الرفع: الملفّ يتفحص (موجود، حجمو، فيديو من بايتاتو) ثمّ يتسجّل في تقرير اليوم.
 * أيّ غلطة: الملفّ يتفسخ — لا ملفّ يتيم في التخزين.
 */
export async function saveReportVideoAction(form: FormData): Promise<{ ok: boolean; error?: string }> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.work')
  const projectId = str(form, 'project_id')
  const path = str(form, 'path')
  if (!isVideoPath(path)) return { ok: false, error: 'not_found' }
  // باب الحضيرة كأيّ عملية؛ اللي ما يدخلش: الملفّ يتفسخ قبل ما يتحوّل (لا ملفّ يتيم)
  if (!isUuid(projectId) || !(await getSiteAccess(session, projectId))) await removeVideo(path)
  const access = await gate(session, locale, projectId)
  const date = str(form, 'date')
  if (!isIsoDate(date)) {
    await removeVideo(path)
    return { ok: false, error: 'date_bad' }
  }
  const report = await ensureReport(session, access, projectId, date)
  if (typeof report === 'string') {
    await removeVideo(path)
    return { ok: false, error: REPORT_ERRORS[report] }
  }

  const file = await checkUploadedVideo(path)
  if (!file.ok) return { ok: false, error: 'video_type' }

  const { error } = await sb().from('site_media').insert({
    project_id: projectId,
    report_id: report.id,
    phase_code: report.phase_code,
    kind: 'video',
    storage_path: path,
    mime: file.mime,
    size_bytes: file.size,
    caption: opt(form, 'caption')?.slice(0, 160) ?? null,
    taken_on: date,
    uploaded_by: session.userId,
  })
  if (error) {
    await removeVideo(path)
    return { ok: false, error: 'generic' }
  }
  revalidatePath(reportPage(locale, projectId, date))
  return { ok: true }
}

/** صاحب الصورة يحذفها؛ صورة غيره أو صورةٌ اختيرت للقصّة يحذفها من يحضّر القصّة، والمنشورة من ينشر */
export async function removeSiteMediaAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.work')
  const projectId = str(form, 'project_id')
  // بابان (25/11/2026): باب القصّة لمن كُلّف بها وحدها، وباب الحضيرة لغيره
  const story = isUuid(projectId) ? await getStoryAccess(session, projectId) : null
  const access = story?.site ?? (story?.prepare ? null : await gate(session, locale, projectId))
  const canStory = story?.prepare ?? false
  const site = `${base(locale)}/${projectId}`
  const id = str(form, 'media_id')
  if (!isUuid(id)) redirect(withFlash(site, 'err', 'not_found'))

  const { data: media } = await sb().from('site_media').select('id, kind, storage_path, uploaded_by, in_story, taken_on').eq('id', id).eq('project_id', projectId).maybeSingle()
  if (!media) redirect(withFlash(site, 'err', 'not_found'))
  // من دخل من باب القصّة وحده يرجع لصفحتها: تقرير اليوم ليس له
  const page = str(form, 'back') === 'histoire' || !access ? `${site}/histoire` : reportPage(locale, projectId, media.taken_on as string, 'photos')
  if (!canStory && (media.uploaded_by !== session.userId || media.in_story)) redirect(withFlash(page, 'err', 'forbidden'))
  // مكلَّف بالقصّة وحدها: يحذف ما في القصّة وما رفعه هو، لا صور تقارير غيره
  if (!access && !media.in_story && media.uploaded_by !== session.userId) redirect(withFlash(page, 'err', 'forbidden'))
  if (media.in_story && !access?.validator) {
    const story = await getStory(projectId)
    if (story?.status === 'published') redirect(withFlash(page, 'err', 'story_published'))
  }

  const { error } = await sb().from('site_media').delete().eq('id', id).eq('project_id', projectId)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  // الفيديو المرفوع في سلّتو هو (lib/site-video.ts)، والصورة في سلّة الصور
  if (media.storage_path) {
    if (media.kind === 'video') await removeVideo(media.storage_path as string)
    else await removeStored('site', media.storage_path as string)
  }
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'deleted'))
}

// ───────────────────────────────────────────────── الإرسال والمصادقة

/** الخطوة 5 — من يسيّر الحضيرة يبعث تقرير اليوم للإدارة. تقريرٌ فارغ لا يُبعث. */
export async function submitSiteReportAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.work')
  const projectId = str(form, 'project_id')
  const access = await gate(session, locale, projectId)
  const site = `${base(locale)}/${projectId}`
  const date = str(form, 'date')
  if (!isIsoDate(date)) redirect(withFlash(site, 'err', 'date_bad'))
  const page = reportPage(locale, projectId, date, 'envoi')
  if (!access.costs) redirect(withFlash(page, 'err', 'forbidden'))

  const report = await findReport(projectId, date)
  if (!report) redirect(withFlash(reportPage(locale, projectId, date, 'jour'), 'err', 'entry_required'))
  if (report.status !== 'draft') redirect(withFlash(page, 'err', 'report_locked'))
  const { count } = await sb().from('site_report_entries').select('id', { count: 'exact', head: true }).eq('report_id', report.id)
  if ((count ?? 0) === 0) redirect(withFlash(reportPage(locale, projectId, date, 'jour'), 'err', 'entry_required'))

  const { error } = await sb()
    .from('site_reports')
    .update({ status: 'submitted', submitted_by: session.userId, submitted_at: new Date().toISOString(), return_note: null })
    .eq('id', report.id)
    .eq('status', 'draft')
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(session, 'report.submit', 'site_report', report.id, { after: { ref: report.ref, date } })
  revalidatePath(site)
  redirect(withFlash(page, 'ok', 'report_submitted'))
}

/** الإدارة تردّ التقرير للتصحيح، بسبب يراه من كتبه */
export async function returnSiteReportAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'sites.validate')
  const projectId = str(form, 'project_id')
  const access = await gate(actor, locale, projectId)
  const site = `${base(locale)}/${projectId}`
  const date = str(form, 'date')
  if (!isIsoDate(date)) redirect(withFlash(site, 'err', 'date_bad'))
  const page = reportPage(locale, projectId, date, 'envoi')
  // الإدارة ترجّع، موش فريق الحضيرة (28/11/2026)
  if (!access.validator) redirect(withFlash(page, 'err', 'validate_member'))
  const note = str(form, 'note')
  if (note.length < 3) redirect(withFlash(page, 'err', 'reason_required'))

  const report = await findReport(projectId, date)
  if (!report) redirect(withFlash(site, 'err', 'not_found'))
  if (report.status !== 'submitted') redirect(withFlash(page, 'err', 'report_locked'))
  const { error } = await sb().from('site_reports').update({ status: 'draft', return_note: note.slice(0, 400) }).eq('id', report.id).eq('status', 'submitted')
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, 'report.return', 'site_report', report.id, { after: { ref: report.ref, date }, note })
  revalidatePath(site)
  redirect(withFlash(page, 'ok', 'report_returned'))
}

/**
 * المصادقة: نسب الأداء تُصحَّح سطراً سطراً، يُختار اللوط الذي تُحسب عليه، ثمّ تدخل
 * مصاريف اليوم دفتر المصاريف في عملية واحدة (validate_site_report). بعدها لا يتبدّل شيء.
 */
export async function validateSiteReportAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'sites.validate')
  const projectId = str(form, 'project_id')
  const access = await gate(actor, locale, projectId)
  const site = `${base(locale)}/${projectId}`
  const date = str(form, 'date')
  if (!isIsoDate(date)) redirect(withFlash(site, 'err', 'date_bad'))
  const page = reportPage(locale, projectId, date, 'envoi')
  // الإدارة تصادق، موش فريق الحضيرة (28/11/2026)
  if (!access.validator) redirect(withFlash(page, 'err', 'validate_member'))

  const report = await findReport(projectId, date)
  if (!report) redirect(withFlash(site, 'err', 'not_found'))
  if (report.status !== 'submitted') redirect(withFlash(page, 'err', 'report_locked'))

  const lot = str(form, 'work_category_id')
  if (lot) {
    const { data: row } = isUuid(lot) ? await sb().from('work_categories').select('id').eq('id', lot).maybeSingle() : { data: null }
    if (!row) redirect(withFlash(page, 'err', 'lot_required'))
  }
  const costs = await getCosts([report.id])
  for (const c of costs) {
    const raw = str(form, `vat_${c.id}`)
    if (raw === '') continue
    const rate = Number(raw)
    if (!isVatChoice(rate)) redirect(withFlash(page, 'err', 'rate_invalid'))
    if (rate !== c.vat_rate) {
      const { error } = await sb().from('site_report_costs').update({ vat_rate: rate }).eq('id', c.id).eq('report_id', report.id)
      if (error) redirect(withFlash(page, 'err', 'generic'))
      c.vat_rate = rate
    }
  }
  const { error: lotError } = await sb().from('site_reports').update({ work_category_id: lot || null }).eq('id', report.id).eq('status', 'submitted')
  if (lotError) redirect(withFlash(page, 'err', 'generic'))

  const { data: posted, error } = await sb().rpc('validate_site_report', { p_report: report.id, p_actor: actor.userId })
  if (error) redirect(withFlash(page, 'err', 'generic'))

  const totals = costTotals(costs)
  await audit(actor, 'report.validate', 'site_report', report.id, { after: { ref: report.ref, date, expenses: Number(posted ?? 0), total: totals.total } })
  revalidatePath(site)
  revalidatePath(`/${locale}/admin/depenses`)
  redirect(withFlash(page, 'ok', 'report_validated'))
}

// ───────────────────────────────────────────────── طلب السلعة (24/11/2026)

/**
 * «يعمل كوموند نتاع سلع … يخرجوا له اسامي لي كونتوار باش يبعث البزوان نتاعو، يبعث البزوان والادريس،
 * ويصادق عليها المدير»: الحاجة بكلماته، المزوّد إن عرفه، عنوان التسليم (معمَّر بعنوان الحضيرة)،
 * ومتى يحتاجها. تُبعث لمن يصادق على الشراءات (lib/actions/site-money.ts).
 */
export async function sendSiteNeedAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.supply')
  const projectId = str(form, 'project_id')
  await gate(session, locale, projectId)
  const site = `${base(locale)}/${projectId}`
  const page = `${site}/besoin`

  // السطور (11/12/2026): السلعة من القائمة ولّا مكتوبة باليد، الكمّية والوحدة. نصّ الطلب يتكتب منها + الملاحظة
  const [catalogue, units] = await Promise.all([needCatalogue(), needUnits()])
  const read = (k: string) => form.getAll(k).map((v) => (typeof v === 'string' ? v : ''))
  const parsed = parseNeedLines(read('line_label'), read('line_qty'), read('line_unit'), new Set(units.map((u) => u.code)))
  if ('error' in parsed) redirect(withFlash(page, 'err', parsed.error))
  const lines = parsed.lines.map((l) => {
    const material = matchMaterial(l.label, catalogue)
    return { ...l, material_id: material?.id ?? null, unit: l.unit ?? material?.unit_code ?? null }
  })
  const unitName = (code: string) => {
    const u = units.find((x) => x.code === code)
    return u ? (locale === 'fr' ? (u.symbol ?? u.name_fr) : u.name_ar) : code
  }
  const need = needSummary(lines, unitName, str(form, 'note'))
  if (need.length < 3) redirect(withFlash(page, 'err', 'need_required'))
  const neededOn = str(form, 'needed_on')
  if (neededOn && !isIsoDate(neededOn)) redirect(withFlash(page, 'err', 'date_bad'))
  const supplierId = str(form, 'supplier_id')
  if (supplierId) {
    const suppliers = await getNeedSuppliers()
    if (!suppliers.some((s) => s.id === supplierId)) redirect(withFlash(page, 'err', 'not_found'))
  }
  const { data: project } = await sb().from('projects').select('status').eq('id', projectId).maybeSingle()
  if (!project || project.status === 'archived') redirect(withFlash(site, 'err', 'site_closed'))

  const { data, error } = await sb()
    .from('site_needs')
    .insert({
      project_id: projectId,
      supplier_id: supplierId || null,
      need: need.slice(0, 1000),
      delivery_address: opt(form, 'delivery_address')?.slice(0, 300) ?? null,
      needed_on: neededOn || null,
      requested_by: session.userId,
    })
    .select('id, ref')
    .single()
  if (error || !data) redirect(withFlash(page, 'err', 'generic'))
  const { error: linesError } = await sb()
    .from('site_need_lines')
    .insert(lines.map((l, i) => ({ need_id: data.id, position: i + 1, material_id: l.material_id, label: l.label, quantity: l.quantity, unit_code: l.unit })))
  if (linesError) {
    // الطلب بلا سطورو ما يتبعثش: يتنحّى، والشاف يعاود
    await sb().from('site_needs').delete().eq('id', data.id)
    redirect(withFlash(page, 'err', 'generic'))
  }

  await audit(session, 'site.need_send', 'project', projectId, { after: { ref: data.ref, supplier_id: supplierId || null, needed_on: neededOn || null, lines: lines.length } })
  revalidatePath(site)
  redirect(`${withFlash(site, 'ok', 'need_sent')}#besoins`)
}

// ───────────────────────────────────────────────── طلب النقلة (25/11/2026)

const MAX_PRICE = 10_000_000

/**
 * «النقلة كطلب وحدها» (25/11/2026)، وقبلها «يطلب نقلة وتسجيل مصروف» (24/11/2026): شنوّا يتنقل، من وين، لوين
 * (معمَّر بعنوان الحضيرة)، وقتاش، والناقل والسوم إن عرفهما. تُبعث لمن يقرّر في النقلة (lib/actions/site-money.ts).
 */
export async function sendSiteTransportAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.transport')
  const projectId = str(form, 'project_id')
  await gate(session, locale, projectId)
  const site = `${base(locale)}/${projectId}`
  const page = `${site}/transport`

  const load = str(form, 'load')
  const pickup = str(form, 'pickup')
  if (load.length < 3) redirect(withFlash(page, 'err', 'transport_load'))
  if (pickup.length < 2) redirect(withFlash(page, 'err', 'transport_pickup'))
  const neededOn = str(form, 'needed_on')
  if (neededOn && !isIsoDate(neededOn)) redirect(withFlash(page, 'err', 'date_bad'))
  const carrier = str(form, 'carrier').replace(/\s+/g, ' ')
  if (carrier && (carrier.length < 2 || carrier.length > 80)) redirect(withFlash(page, 'err', 'transport_carrier'))
  const priceRaw = str(form, 'price')
  const price = priceRaw ? parseDecimal(priceRaw) : null
  if (priceRaw && (price === null || price < 0 || price > MAX_PRICE)) redirect(withFlash(page, 'err', 'amount_invalid'))
  const { data: project } = await sb().from('projects').select('status').eq('id', projectId).maybeSingle()
  if (!project || project.status === 'archived') redirect(withFlash(site, 'err', 'site_closed'))

  const { data, error } = await sb()
    .from('site_transports')
    .insert({
      project_id: projectId,
      load: load.slice(0, 600),
      pickup: pickup.slice(0, 300),
      dropoff: opt(form, 'dropoff')?.slice(0, 300) ?? null,
      needed_on: neededOn || null,
      carrier: carrier || null,
      price,
      requested_by: session.userId,
    })
    .select('id, ref')
    .single()
  if (error || !data) redirect(withFlash(page, 'err', 'generic'))

  await audit(session, 'site.transport_send', 'project', projectId, { after: { ref: data.ref, needed_on: neededOn || null, carrier: carrier || null, price } })
  revalidatePath(site)
  redirect(`${withFlash(site, 'ok', 'transport_sent')}#transports`)
}

/**
 * نقلة موافَق عليها ← سطر «نقل» في مصاريف اليوم بضغطة (25/11/2026): الناقل والمبلغ المدفوع، معمَّر بالسوم
 * المتّفق عليه. القاعدة تكتب السطر وتعلّم النقلة «تمّت» في معاملة واحدة (record_site_transport): النقلة لهذه
 * الحضيرة، موافَق عليها، والتقرير مسودّة.
 */
export async function recordTransportCostAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.work')
  const projectId = str(form, 'project_id')
  const date = str(form, 'date')
  const { report, page } = await costsGate(session, locale, projectId, date, 'frais')

  const id = str(form, 'transport_id')
  if (!isUuid(id)) redirect(withFlash(page, 'err', 'not_found'))
  const raw = str(form, 'amount')
  const amount = raw === '' ? null : amountOf(raw)
  if (amount === null || amount > MAX_PRICE) redirect(withFlash(page, 'err', 'amount_invalid'))

  const { data, error } = await sb().rpc('record_site_transport', { p_transport: id, p_report: report.id, p_amount: amount, p_actor: session.userId })
  if (error) {
    const m = error.message
    redirect(withFlash(page, 'err', m.includes('not approved') ? 'transport_state' : m.includes('not for this site') || m.includes('not found') ? 'not_found' : m.includes('report locked') ? 'report_locked' : 'generic'))
  }

  await audit(session, 'site.transport_cost', 'project', projectId, { after: { transport_id: id, cost_id: String(data), amount, date } })
  revalidatePath(reportPage(locale, projectId, date))
  revalidatePath(`${base(locale)}/${projectId}`)
  redirect(withFlash(page, 'ok', 'transport_recorded'))
}

// ───────────────────────────────────────────────── استلام السلعة من الحضيرة (25/11/2026)

const receptionPage = (locale: Locale, projectId: string, orderId: string): string => `${base(locale)}/${projectId}/reception/${orderId}`

/**
 * «استلام السلعة من صفحة الحضيرة»: من أُعطي ذلك يسجّل ما وصل حضيرته — الكمّيات لكلّ سطر، يوم الوصول،
 * ورقم وصل التسليم — بلا قائمة الشراءات ولا مبالغ الطلبيات. الطلبية تُقرأ من طلبيات **هذه** الحضيرة
 * (getSiteOrder) والسطور سطورها هي: معرّف من النموذج لا يُصدَّق. والقاعدة تعيد القفل (record_site_delivery)
 * وتُشعر من يحرّر الطلبيات.
 */
export async function recordSiteDeliveryAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.receive')
  const projectId = str(form, 'project_id')
  const access = await gate(session, locale, projectId)
  const site = `${base(locale)}/${projectId}`
  const orderId = str(form, 'order_id')
  if (!isUuid(orderId)) redirect(withFlash(site, 'err', 'not_found'))
  const order = await getSiteOrder(projectId, orderId)
  if (!order) redirect(withFlash(site, 'err', 'not_found'))
  const page = receptionPage(locale, projectId, order.id)
  if (order.status === 'received') redirect(withFlash(page, 'err', 'order_locked'))

  // يوم الوصول: اليوم، أو يومٌ فات قريب (كتقرير اليوم) — لا يومٌ في المستقبل
  const today = tunisToday()
  const receivedOn = str(form, 'received_on') || today
  if (!reportDateOk(receivedOn, today, access.all)) redirect(withFlash(page, 'err', 'date_bad'))

  const lines = receptionLines(order.lines, (lineId) => {
    const raw = str(form, `qty:${lineId}`)
    return raw ? parseDecimal(raw) : undefined
  })
  if (typeof lines === 'string') redirect(withFlash(page, 'err', lines))

  const { data, error } = await sb().rpc('record_site_delivery', {
    p_project: projectId,
    p_order: order.id,
    p_received_on: receivedOn,
    p_note_no: opt(form, 'delivery_note_no')?.slice(0, 60) ?? null,
    p_note: opt(form, 'note')?.slice(0, 300) ?? null,
    p_lines: lines,
    p_actor: session.userId,
  })
  if (error || !data) {
    const m = error?.message ?? ''
    redirect(withFlash(page, 'err', m.includes('exceeds') ? 'delivery_exceeds' : m.includes('not awaiting') ? 'order_locked' : m.includes('not for this site') ? 'not_found' : 'generic'))
  }

  await audit(session, 'site.delivery', 'purchase_order', order.id, { after: { ref: order.ref, delivery: String(data), project_id: projectId, received_on: receivedOn, lines } })
  revalidatePath(site)
  revalidatePath(`/${locale}/admin/commandes/${order.id}`)
  redirect(withFlash(page, 'ok', 'delivery_recorded'))
}

/**
 * صورة وصل التسليم من الهاتف: تُحفظ وثيقةً على الطلبية («وصل تسليم») فيجدها المكتب في صفحتها. المتصفّح
 * يصغّرها قبل الإرسال (components/DeliveryNoteInput) والخادم يفحصها كأيّ ملفّ. تردّ نتيجتها ولا تحوّل.
 * الوثيقة لا تُمحى (كوثائق المشروع كلّها): لذلك حدٌّ لعددها على الطلبية الواحدة.
 */
export async function uploadDeliveryNoteAction(form: FormData): Promise<{ ok: boolean; error?: string }> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.receive')
  const projectId = str(form, 'project_id')
  await gate(session, locale, projectId)
  const orderId = str(form, 'order_id')
  const order = isUuid(orderId) ? await getSiteOrder(projectId, orderId) : null
  // الوصل وصلُ استلامٍ سُجّل: طلبية لم يصل منها شيء لا وصل لها بعد
  const last = order?.receipts[0]
  if (!order || !last) return { ok: false, error: 'not_found' }

  const files = form.getAll('photos').filter((v): v is File => typeof v !== 'string' && v.size > 0)
  if (files.length === 0) return { ok: false, error: 'file_missing' }
  if (files.length > DELIVERY_NOTES_PER_UPLOAD || order.notes + files.length > DELIVERY_NOTES_PER_ORDER) return { ok: false, error: 'too_many_files' }

  for (const file of files) {
    const stored = await storeUpload('project', file)
    if (!stored.ok) return { ok: false, error: stored.error }
    const { data, error } = await sb()
      .from('project_documents')
      .insert({ project_id: projectId, kind: 'bon_livraison', order_id: order.id, title: last.ref, storage_path: stored.file.path, mime: stored.file.mime, size_bytes: stored.file.size, uploaded_by: session.userId })
      .select('id')
      .single()
    if (error || !data) {
      await removeStored('project', stored.file.path)
      return { ok: false, error: 'generic' }
    }
    await audit(session, 'document.add', 'project', projectId, { after: { document: data.id, kind: 'bon_livraison', title: last.ref, order_id: order.id } })
  }

  revalidatePath(receptionPage(locale, projectId, order.id))
  revalidatePath(`/${locale}/admin/commandes/${order.id}`)
  return { ok: true }
}

// ───────────────────────────────────────────────── قصّة النجاح

const storyPage = (locale: Locale, projectId: string): string => `${base(locale)}/${projectId}/histoire`
const montagePage = (locale: Locale, projectId: string): string => `/${locale}/admin/montage/${projectId}`

/**
 * العنوان والتقديم باللغتين وصورة الغلاف. اسم المشروع الداخلي لا يُعرض للعموم (قد يحمل
 * اسم الحريف): ما يُعرض هو ما يُكتب هنا. يكتبها مسؤول النشر والمونتاج وحدو (25/11/2026).
 */
export async function saveStoryAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'sites.work')
  const projectId = str(form, 'project_id')
  const access = await storyDoor(actor, locale, projectId)
  const page = storyPage(locale, projectId)
  // العنوان والتقديم والغلاف: لمسؤول النشر وحدو (25/11/2026) — اللي يصوّر يبعث للخام برك
  if (!access.publisher) redirect(withFlash(page, 'err', 'forbidden'))

  const titleAr = str(form, 'title_ar')
  const titleFr = str(form, 'title_fr')
  if (titleAr.length < 2 || titleFr.length < 2) redirect(withFlash(page, 'err', 'name_required'))
  const [existing, { data: project }] = await Promise.all([getStory(projectId), sb().from('projects').select('id').eq('id', projectId).maybeSingle()])
  if (!project) redirect(withFlash(base(locale), 'err', 'not_found'))

  const cover = str(form, 'cover_media_id')
  let coverId: string | null = null
  if (cover) {
    const { data: media } = isUuid(cover)
      ? await sb().from('site_media').select('id').eq('id', cover).eq('project_id', projectId).eq('kind', 'photo').eq('in_story', true).maybeSingle()
      : { data: null }
    if (!media) redirect(withFlash(page, 'err', 'not_found'))
    coverId = cover
  }

  const payload = {
    project_id: projectId,
    // العنوان العمومي لا يتبدّل بعد أوّل حفظ: رابطٌ شُورك يبقى شغّالاً
    slug: existing?.slug ?? storySlug(titleFr, projectId),
    title_ar: titleAr.slice(0, 120),
    title_fr: titleFr.slice(0, 120),
    summary_ar: opt(form, 'summary_ar')?.slice(0, 1500) ?? null,
    summary_fr: opt(form, 'summary_fr')?.slice(0, 1500) ?? null,
    cover_media_id: coverId,
    ...(existing ? {} : { created_by: actor.userId }),
  }
  const { error } = await sb().from('success_stories').upsert(payload, { onConflict: 'project_id' })
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, 'story.save', 'success_story', projectId, { after: { slug: payload.slug, title_fr: payload.title_fr } })
  revalidatePublic(page)
  if (existing?.status === 'published') {
    revalidatePublic(`/${locale}/realisations`)
    revalidatePublic(`/${locale}/realisations/${payload.slug}`)
  }
  redirect(withFlash(page, 'ok', 'saved'))
}

/**
 * صورةٌ (أو فيديو) تدخل القصّة أو تخرج منها — لمسؤول النشر والمونتاج وحدو (25/11/2026)، من صفحة القصّة ولّا من
 * شاشة المونتاج (back=montage). المنحّاة ما تدخلش حتّى ترجع.
 */
export async function setStoryMediaAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'sites.work')
  const projectId = str(form, 'project_id')
  const access = await storyDoor(actor, locale, projectId)
  const page = str(form, 'back') === 'montage' ? montagePage(locale, projectId) : storyPage(locale, projectId)
  if (!access.publisher) redirect(withFlash(page, 'err', 'forbidden'))
  const id = str(form, 'media_id')
  const on = str(form, 'on') === '1'
  if (!isUuid(id)) redirect(withFlash(page, 'err', 'not_found'))

  const story = await getStory(projectId)
  let update = sb().from('site_media').update({ in_story: on }).eq('id', id).eq('project_id', projectId)
  if (on) update = update.is('discarded_at', null)
  const { data: changed, error } = await update.select('id')
  if (error) redirect(withFlash(page, 'err', 'generic'))
  if (!changed || changed.length === 0) redirect(withFlash(page, 'err', 'not_found'))

  revalidatePublic(storyPage(locale, projectId))
  revalidatePublic(montagePage(locale, projectId))
  if (story?.status === 'published') revalidatePublic(`/${locale}/realisations/${story.slug}`)
  redirect(`${page}#m-${id}`)
}

/**
 * النشر قرار: الصفحة تصير عمومية بصورها المختارة. والسحب يرجعها مسودّة. «ما فما حتى واحد ينشر … إلا اللي مش
 * نعطيوه البوبليكاسيون» (25/11/2026): مسؤول النشر والمونتاج وحدو، في الحضائر الكلّ.
 */
export async function publishStoryAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'media.publish')
  const projectId = str(form, 'project_id')
  if (!isUuid(projectId)) redirect(withFlash(base(locale), 'err', 'not_found'))
  const page = str(form, 'back') === 'montage' ? montagePage(locale, projectId) : storyPage(locale, projectId)
  const publish = str(form, 'to') === 'published'

  const story = await getStory(projectId)
  if (!story) redirect(withFlash(page, 'err', 'story_incomplete'))
  if (publish) {
    const { count } = await sb().from('site_media').select('id', { count: 'exact', head: true }).eq('project_id', projectId).eq('in_story', true).eq('kind', 'photo')
    if (!storyReady(story, count ?? 0)) redirect(withFlash(page, 'err', 'story_incomplete'))
  }
  const { error } = await sb()
    .from('success_stories')
    .update({ status: publish ? 'published' : 'draft', published_at: publish ? new Date().toISOString() : null })
    .eq('project_id', projectId)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, publish ? 'story.publish' : 'story.unpublish', 'success_story', projectId, { after: { slug: story.slug } })
  revalidatePublic(storyPage(locale, projectId))
  revalidatePublic(montagePage(locale, projectId))
  for (const l of ['ar', 'fr']) {
    revalidatePublic(`/${l}`)
    revalidatePublic(`/${l}/realisations`)
    revalidatePublic(`/${l}/realisations/${story.slug}`)
  }
  redirect(withFlash(page, 'ok', publish ? 'story_published' : 'story_unpublished'))
}

// ───────────────────────────────────────────────── فريق القصّة (من يكوّن فرق الحضائر)

/**
 * قصّة النجاح مهمّة وحدها (25/11/2026): تُعطى لشخصين أو ثلاثة، كلٌّ بوقته — «اللي يمشي الصباح واللي يمشي
 * العشية». من كُلّف يحضّر قصّة هذه الحضيرة ولو لم يكن في فريق أشغالها. التكليف قرار من يكوّن الفريق، في
 * حضيرة يدخلها هو. من كُلّف يُشعَر (القاعدة: on_story_member_added).
 */
export async function addStoryMemberAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'sites.team')
  const projectId = str(form, 'project_id')
  await gate(actor, locale, projectId)
  const page = storyPage(locale, projectId)
  const back = (kind: 'ok' | 'err', code: string) => `${withFlash(page, kind, code)}#equipe-histoire`

  const userId = str(form, 'user_id')
  const shift = str(form, 'shift') || 'any'
  if (!isUuid(userId) || !isStoryShift(shift)) redirect(back('err', 'member_invalid'))
  // حسابٌ مفعَّل يدخل فضاء الحضائر، لا أيّ معرّف
  const staff = await getSiteStaff()
  if (!staff.some((u) => u.id === userId)) redirect(back('err', 'member_invalid'))

  const { data: existing } = await sb().from('site_story_members').select('shift').eq('project_id', projectId).eq('user_id', userId).maybeSingle()
  const { error } = existing
    ? await sb().from('site_story_members').update({ shift }).eq('project_id', projectId).eq('user_id', userId)
    : await sb().from('site_story_members').insert({ project_id: projectId, user_id: userId, shift, added_by: actor.userId })
  if (error) redirect(back('err', 'generic'))

  await audit(actor, 'story.member_add', 'project', projectId, { after: { user_id: userId, shift } })
  revalidatePath(page)
  redirect(back('ok', 'story_member_added'))
}

export async function removeStoryMemberAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'sites.team')
  const projectId = str(form, 'project_id')
  await gate(actor, locale, projectId)
  const page = storyPage(locale, projectId)
  const back = (kind: 'ok' | 'err', code: string) => `${withFlash(page, kind, code)}#equipe-histoire`
  const userId = str(form, 'user_id')
  if (!isUuid(userId)) redirect(back('err', 'not_found'))

  const { error } = await sb().from('site_story_members').delete().eq('project_id', projectId).eq('user_id', userId)
  if (error) redirect(back('err', 'generic'))
  await audit(actor, 'story.member_remove', 'project', projectId, { before: { user_id: userId } })
  revalidatePath(page)
  redirect(back('ok', 'deleted'))
}
