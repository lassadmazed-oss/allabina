import 'server-only'
import { liveProjectId, REQUEST_PROJECT, type WithRequestProject } from '@/lib/client-bin'
import type { Media } from '@/lib/site-queries'
import { sb } from '@/lib/supabase'

/**
 * فرجة الحريف على حضيرته (29/11/2026). سيف: «الحريف يشوف التقارير والتصاور وما يصدقش عليهم، دونك يشوفوا برا
 * وكاو… يبعث لنا ملاحظاته بار ميل… واحنا نجاوبوها عليه. ما عندوش انترفونسيون باش يصادق».
 *
 * - الحريف = مولى مطلب مربوط بالمشروع (`housing_requests.project_id` و`citizen_id`).
 * - يشوف كان التقارير اللي صادقت عليها الإدارة (`validated`). المسودّة والتقرير اللي يستنّى المصادقة ما يوصلوهش.
 * - من التقرير: النهار، المرحلة، وشنوّة تخدم (`body`). المشاكل، الخدّامة، المصاريف والأسماء ما يوصلوهش.
 * - التصاور والفيديوهات متاع التقارير المصادق عليها، إلّا اللي نحّاها مسؤول النشر.
 * - ما ثمّاش حتّى زرّ: لا يصادق، لا يرفض، لا يكتب. ملاحظاتو بالإيميل.
 */

/** كم تقرير في الصفحة: الأحدث أوّلاً، و«اللي قبل» تحلّ اللي بعدهم */
export const CLIENT_REPORTS_PER_PAGE = 15

/** الصورة/الفيديو كما يوصل للحريف: بلا اسم اللي رفعو */
export type ClientMedia = Pick<Media, 'id' | 'report_id' | 'kind' | 'video_url' | 'storage_path' | 'caption' | 'speaker' | 'rating'>

export type ClientReport = {
  id: string
  date: string
  phase_code: string | null
  /** شنوّة تخدم ذاك النهار — نصّ كلّ واحد من الفريق، بلا اسمو */
  works: string[]
  media: ClientMedia[]
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** المشروع مشروعُه: عندو مطلب مربوط بيه — and neither is in the bin (manager 10/12/2026, lib/client-bin.ts) */
export async function citizenOwnsProject(citizenId: string, projectId: string): Promise<boolean> {
  const { data } = await sb()
    .from('housing_requests')
    .select(`id, project_id, ${REQUEST_PROJECT}`)
    .eq('citizen_id', citizenId)
    .eq('project_id', projectId)
    .is('deleted_at', null)
  return ((data ?? []) as unknown as WithRequestProject[]).some((r) => liveProjectId(r) === projectId)
}

/** تقرير الجمعة (T6، 07/12/2026): صورة مختارة في تقرير جمعة مصادق عليه في مشروعو */
async function inValidatedWeekly(citizenId: string, mediaId: string, projectId: string): Promise<boolean> {
  const [{ data }, owns] = await Promise.all([
    sb().from('site_weekly_reports').select('id').eq('project_id', projectId).eq('status', 'validated').contains('media_ids', [mediaId]).limit(1),
    citizenOwnsProject(citizenId, projectId),
  ])
  return owns && (data ?? []).length > 0
}

/** صورة من الحضيرة يشوفها الحريف: من تقرير مصادق عليه في مشروعو (تقرير اليوم ولّا تقرير الجمعة)، وموش منحّاة */
export async function citizenSeesSiteMedia(citizenId: string, media: { id?: string; project_id: string; report_id: string | null; discarded_at: string | null }): Promise<boolean> {
  if (media.discarded_at) return false
  if (!media.report_id) return media.id ? inValidatedWeekly(citizenId, media.id, media.project_id) : false
  const [{ data: report }, owns] = await Promise.all([
    sb().from('site_reports').select('project_id, status').eq('id', media.report_id).maybeSingle(),
    citizenOwnsProject(citizenId, media.project_id),
  ])
  return owns && report?.status === 'validated' && report.project_id === media.project_id
}

/** عدد التقارير المصادق عليها وآخر نهار — للبطاقة في صفحة المطلب */
export async function clientSiteSummary(projectId: string): Promise<{ count: number; last: string | null }> {
  const { data, count } = await sb()
    .from('site_reports')
    .select('report_date', { count: 'exact' })
    .eq('project_id', projectId)
    .eq('status', 'validated')
    .order('report_date', { ascending: false })
    .limit(1)
  return { count: count ?? 0, last: ((data ?? [])[0] as { report_date: string } | undefined)?.report_date ?? null }
}

/**
 * التقارير المصادق عليها، الأحدث أوّلاً، `CLIENT_REPORTS_PER_PAGE` في المرّة. `before` = نهار: اللي قبلو برك.
 * `more` يقول إذا كان ثمّ تقارير أقدم.
 */
export async function getClientReports(projectId: string, before?: string | null): Promise<{ reports: ClientReport[]; more: boolean }> {
  let query = sb().from('site_reports').select('id, report_date, phase_code').eq('project_id', projectId).eq('status', 'validated')
  if (before && DAY.test(before)) query = query.lt('report_date', before)
  const { data } = await query.order('report_date', { ascending: false }).limit(CLIENT_REPORTS_PER_PAGE + 1)
  const rows = (data ?? []) as { id: string; report_date: string; phase_code: string | null }[]
  const more = rows.length > CLIENT_REPORTS_PER_PAGE
  const page = rows.slice(0, CLIENT_REPORTS_PER_PAGE)
  if (page.length === 0) return { reports: [], more: false }

  const ids = page.map((r) => r.id)
  const [{ data: entries }, { data: media }] = await Promise.all([
    sb().from('site_report_entries').select('report_id, body').in('report_id', ids).order('created_at'),
    sb()
      .from('site_media')
      .select('id, report_id, kind, video_url, storage_path, caption, speaker, rating')
      .eq('project_id', projectId)
      .in('report_id', ids)
      .is('discarded_at', null)
      .order('taken_on')
      .order('created_at')
      .limit(2000),
  ])
  const bodies = (entries ?? []) as { report_id: string; body: string | null }[]
  const files = ((media ?? []) as ClientMedia[]).map((m) => ({ ...m, rating: m.rating == null ? null : Number(m.rating) }))
  return {
    reports: page.map((r) => ({
      id: r.id,
      date: r.report_date,
      phase_code: r.phase_code,
      works: bodies.filter((e) => e.report_id === r.id && e.body?.trim()).map((e) => (e.body as string).trim()),
      media: files.filter((m) => m.report_id === r.id),
    })),
    more,
  }
}
