import 'server-only'
import { getDict } from '@/lib/i18n'
import { galleryOrder } from '@/lib/models'
import { partnerSlug } from '@/lib/partners'
import { PAGE_SIZE, type Channel, type ManualReason, type PostStatus, type ResultStatus, type SocialSource } from '@/lib/social'
import { sb } from '@/lib/supabase'

/**
 * المنشورات (30/11/2026): كلّ منشور بمصدرو (قصّة نجاح ولّا نموذج مسكن)، تصاويرو (روابط عمومية للموقع)،
 * ونتيجة كلّ شبكة. للإدارة برك (media.publish) — القراءة بمفتاح الخدمة.
 */

export type SocialPhoto = { id: string; kind: 'site' | 'model' | 'partner' }
export type SocialResult = {
  channel: Channel
  status: ResultStatus
  manual_reason: ManualReason | null
  url: string | null
  error: string | null
  attempts: number
  done_at: string | null
  /** حاوية إنستغرام اللي مازالت تتحضّر (فيديو) */
  external_id: string | null
}
/** الفيديو النهائي متاع منشور «فيديو» (الملفّ في سلّة الفيديوهات، يتقرا برابط موقّع قصير) */
export type SocialVideo = { id: string; storage_path: string; mime: string | null; project_id: string }
export type SocialPost = {
  id: string
  ref: string
  status: PostStatus
  channels: Channel[]
  bodies: Record<Channel, string | null>
  scheduled_for: string | null
  decided_at: string | null
  decided_by: string | null
  refuse_reason: string | null
  edited_at: string | null
  created_at: string
  source: SocialSource | null
  photos: SocialPhoto[]
  video: SocialVideo | null
  results: SocialResult[]
}

const FIELDS =
  'id, ref, status, channels, body_facebook, body_instagram, body_tiktok, scheduled_for, decided_at, refuse_reason, edited_at, created_at, story_project_id, model_id, video_media_id, ' +
  'decider:users!social_posts_decided_by_fkey(full_name), ' +
  'success_stories(project_id, slug, title_ar, title_fr, summary_ar, summary_fr, cover_media_id), ' +
  'house_models(id, slug, title_ar, title_fr, summary_ar, summary_fr, area_m2, bedrooms, floors, house_model_images(id, kind, sort)), ' +
  'site_media(id, project_id, storage_path, mime, caption, projects(name)), ' +
  'suppliers(id, ref, company_name, trade, tagline, presentation, governorate_code), ' +
  'site_reports(id, ref, report_date, project_id, phase_code, projects(project_type_code, governorate_code)), ' +
  'social_post_results(channel, status, manual_reason, url, error, attempts, done_at, external_id)'

type Raw = {
  id: string
  ref: string
  status: PostStatus
  channels: Channel[]
  body_facebook: string | null
  body_instagram: string | null
  body_tiktok: string | null
  scheduled_for: string | null
  decided_at: string | null
  refuse_reason: string | null
  edited_at: string | null
  created_at: string
  story_project_id: string | null
  model_id: string | null
  decider: { full_name: string } | null
  success_stories: { project_id: string; slug: string; title_ar: string; title_fr: string; summary_ar: string | null; summary_fr: string | null; cover_media_id: string | null } | null
  house_models: {
    id: string
    slug: string
    title_ar: string
    title_fr: string
    summary_ar: string | null
    summary_fr: string | null
    area_m2: number | string
    bedrooms: number | null
    floors: number
    house_model_images: { id: string; kind: string; sort: number }[] | null
  } | null
  site_media: { id: string; project_id: string; storage_path: string | null; mime: string | null; caption: string | null; projects: { name: string } | null } | null
  suppliers: { id: string; ref: string; company_name: string; trade: string | null; tagline: string | null; presentation: string | null; governorate_code: string | null } | null
  site_reports: { id: string; ref: string; report_date: string; project_id: string; phase_code: string | null; projects: { project_type_code: string | null; governorate_code: string | null } | null } | null
  social_post_results: SocialResult[] | null
}

type Label = { name_ar: string; name_fr: string }

/** أسماء الولايات وأنواع الأشغال والمراحل (جداول صغيرة): رمز ← اسم بالعربي والفرنسي */
async function labels(): Promise<{ places: Map<string, Label>; types: Map<string, Label>; phases: Map<string, Label> }> {
  const [g, t, p] = await Promise.all([
    sb().from('governorates').select('code, name_ar, name_fr'),
    sb().from('project_types').select('code, name_ar, name_fr'),
    sb().from('project_phases').select('code, name_ar, name_fr'),
  ])
  const map = (rows: unknown) => new Map(((rows ?? []) as (Label & { code: string })[]).map((r) => [r.code, { name_ar: r.name_ar, name_fr: r.name_fr }]))
  return { places: map(g.data), types: map(t.data), phases: map(p.data) }
}

/** الشركاء: ظاهرين في الموقع (فعّال + باك يخدم)؟ ولوغو كلّ واحد، ثمّ تصاوير أعمالو */
async function partnerFacts(ids: string[]): Promise<{ visible: Set<string>; photos: Map<string, string[]> }> {
  const visible = new Set<string>()
  const photos = new Map<string, string[]>()
  if (ids.length === 0) return { visible, photos }
  const [{ data: dir }, { data: media }] = await Promise.all([
    sb().from('partner_directory').select('supplier_id, logo_media_id').in('supplier_id', ids),
    sb().from('partner_media').select('id, supplier_id, is_logo').in('supplier_id', ids).is('article_id', null).order('sort').order('created_at'),
  ])
  for (const row of (dir ?? []) as { supplier_id: string; logo_media_id: string | null }[]) visible.add(row.supplier_id)
  const rows = (media ?? []) as { id: string; supplier_id: string; is_logo: boolean }[]
  for (const id of ids) {
    const mine = rows.filter((r) => r.supplier_id === id)
    photos.set(id, [...mine.filter((r) => r.is_logo), ...mine.filter((r) => !r.is_logo)].map((r) => r.id))
  }
  return { visible, photos }
}

/** تصاوير التقارير: المتاع التقرير، موش المنحّاة، بالترتيب */
async function reportPhotos(reportIds: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>()
  if (reportIds.length === 0) return out
  const { data } = await sb().from('site_media').select('id, report_id').in('report_id', reportIds).eq('kind', 'photo').is('discarded_at', null).order('created_at')
  for (const row of (data ?? []) as { id: string; report_id: string }[]) out.set(row.report_id, [...(out.get(row.report_id) ?? []), row.id])
  return out
}

type StoryText = { slug: string; title_ar: string; title_fr: string; summary_ar: string | null; summary_fr: string | null }

/** قصص النجاح المنشورة لمشاريع الفيديوات: عنوانها وملخّصها ورابطها */
async function publishedStories(projectIds: string[]): Promise<Map<string, StoryText>> {
  const out = new Map<string, StoryText>()
  if (projectIds.length === 0) return out
  const { data } = await sb().from('success_stories').select('project_id, slug, title_ar, title_fr, summary_ar, summary_fr').in('project_id', projectIds).eq('status', 'published')
  for (const row of (data ?? []) as (StoryText & { project_id: string })[]) out.set(row.project_id, row)
  return out
}

/** تصاوير القصص: المختارة للقصّة (موش المنحّاة)، الغلاف في الأوّل */
async function storyPhotos(stories: { project_id: string; cover_media_id: string | null }[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>()
  if (stories.length === 0) return out
  const { data } = await sb()
    .from('site_media')
    .select('id, project_id, created_at')
    .in('project_id', stories.map((s) => s.project_id))
    .eq('kind', 'photo')
    .eq('in_story', true)
    .is('discarded_at', null)
    .order('taken_on')
    .order('created_at')
  for (const row of (data ?? []) as { id: string; project_id: string }[]) {
    const list = out.get(row.project_id) ?? []
    list.push(row.id)
    out.set(row.project_id, list)
  }
  for (const s of stories) {
    const list = out.get(s.project_id) ?? []
    if (s.cover_media_id && list.includes(s.cover_media_id)) out.set(s.project_id, [s.cover_media_id, ...list.filter((id) => id !== s.cover_media_id)])
  }
  return out
}

async function shape(rows: Raw[]): Promise<SocialPost[]> {
  const partnerIds = rows.flatMap((r) => (r.suppliers ? [r.suppliers.id] : []))
  const reports = rows.flatMap((r) => (r.site_reports ? [r.site_reports] : []))
  const needLabels = partnerIds.length > 0 || reports.length > 0
  const [photos, projectStories, partners, progressPhotos, names] = await Promise.all([
    storyPhotos(rows.flatMap((r) => (r.success_stories ? [r.success_stories] : []))),
    publishedStories([...new Set(rows.flatMap((r) => [...(r.site_media ? [r.site_media.project_id] : []), ...(r.site_reports ? [r.site_reports.project_id] : [])]))]),
    partnerFacts(partnerIds),
    reportPhotos(reports.map((x) => x.id)),
    needLabels ? labels() : Promise.resolve(null),
  ])
  const ar = getDict('ar')
  const fr = getDict('fr')
  return rows.map((r) => {
    const story = r.success_stories
    const model = r.house_models
    const media = r.site_media
    const partner = r.suppliers
    const report = r.site_reports
    const videoStory = media ? projectStories.get(media.project_id) : undefined
    const projectName = media?.projects?.name ?? ''
    const trade = partner?.trade ?? 'fournisseur'
    const place = (code: string | null | undefined) => (code ? names?.places.get(code) : undefined)
    const partnerPlace = place(partner?.governorate_code)
    const reportStory = report ? projectStories.get(report.project_id) : undefined
    const reportType = report?.projects?.project_type_code ? names?.types.get(report.projects.project_type_code) : undefined
    const reportPlace = place(report?.projects?.governorate_code)
    const reportPhase = report?.phase_code ? names?.phases.get(report.phase_code) : undefined
    const progressTitle = (lang: 'ar' | 'fr') => {
      const type = reportType?.[`name_${lang}`] ?? (lang === 'ar' ? 'مشروع' : 'Projet')
      const where = reportPlace?.[`name_${lang}`]
      return where ? `${type} ${lang === 'ar' ? 'في' : 'à'} ${where}` : type
    }
    const source: SocialSource | null = partner
      ? {
          kind: 'partner',
          slug: partnerSlug(partner.ref),
          trade,
          title_ar: partner.company_name,
          title_fr: partner.company_name,
          trade_ar: (ar.partners.trades as Record<string, string>)[trade] ?? ar.partners.trades.fournisseur,
          trade_fr: (fr.partners.trades as Record<string, string>)[trade] ?? fr.partners.trades.fournisseur,
          place_ar: partnerPlace?.name_ar ?? null,
          place_fr: partnerPlace?.name_fr ?? null,
          about: partner.tagline || partner.presentation,
          visible: partners.visible.has(partner.id),
        }
      : report
        ? {
            kind: 'progress',
            slug: reportStory?.slug ?? null,
            title_ar: progressTitle('ar'),
            title_fr: progressTitle('fr'),
            phase_ar: reportPhase?.name_ar ?? null,
            phase_fr: reportPhase?.name_fr ?? null,
            date: report.report_date,
          }
        : story
      ? { kind: 'story', slug: story.slug, title_ar: story.title_ar, title_fr: story.title_fr, summary_ar: story.summary_ar, summary_fr: story.summary_fr }
      : model
        ? {
            kind: 'model',
            slug: model.slug,
            title_ar: model.title_ar,
            title_fr: model.title_fr,
            summary_ar: model.summary_ar,
            summary_fr: model.summary_fr,
            area_m2: Number(model.area_m2),
            bedrooms: model.bedrooms,
            floors: model.floors,
          }
        : media
          ? {
              kind: 'video',
              slug: videoStory?.slug ?? null,
              title_ar: videoStory?.title_ar ?? projectName,
              title_fr: videoStory?.title_fr ?? projectName,
              summary_ar: videoStory?.summary_ar ?? null,
              summary_fr: videoStory?.summary_fr ?? null,
              caption: media.caption,
            }
          : null
    const video: SocialVideo | null = media?.storage_path ? { id: media.id, storage_path: media.storage_path, mime: media.mime, project_id: media.project_id } : null
    const list: SocialPhoto[] = partner
      ? (partners.photos.get(partner.id) ?? []).map((id) => ({ id, kind: 'partner' as const }))
      : report
        ? (progressPhotos.get(report.id) ?? []).map((id) => ({ id, kind: 'site' as const }))
        : story
          ? (photos.get(story.project_id) ?? []).map((id) => ({ id, kind: 'site' as const }))
          : model
            ? galleryOrder(model.house_model_images ?? []).map((i) => ({ id: i.id, kind: 'model' as const }))
            : []
    return {
      id: r.id,
      ref: r.ref,
      status: r.status,
      channels: r.channels,
      bodies: { facebook: r.body_facebook, instagram: r.body_instagram, tiktok: r.body_tiktok },
      scheduled_for: r.scheduled_for,
      decided_at: r.decided_at,
      decided_by: r.decider?.full_name ?? null,
      refuse_reason: r.refuse_reason,
      edited_at: r.edited_at,
      created_at: r.created_at,
      source,
      photos: list,
      video,
      results: r.social_post_results ?? [],
    }
  })
}

/**
 * منشورات بحالات معيّنة: للمصادقة الأقدم في الأوّل (بالدور)، والباقي الأحدث في الأوّل. صفحة وحدة (PAGE_SIZE،
 * 03/12/2026): الصور والقصص والشركاء تتقرى للصفحة هذي برك. الترتيب ثابت (المعرّف بعد التاريخ) باش ما يتعاودش
 * منشور في زوز صفحات.
 */
export async function getSocialPosts(statuses: PostStatus[], oldestFirst = false, page = 1): Promise<SocialPost[]> {
  const from = (page - 1) * PAGE_SIZE
  const { data, error } = await sb()
    .from('social_posts')
    .select(FIELDS)
    .in('status', statuses)
    .order('created_at', { ascending: oldestFirst })
    .order('id', { ascending: true })
    .range(from, from + PAGE_SIZE - 1)
  if (error) console.error('social posts', error.message)
  return shape((data ?? []) as unknown as Raw[])
}

export async function getSocialPost(id: string): Promise<SocialPost | null> {
  const { data } = await sb().from('social_posts').select(FIELDS).eq('id', id).maybeSingle()
  if (!data) return null
  return (await shape([data as unknown as Raw]))[0] ?? null
}

/** عدد كلّ تبويب */
export async function countSocialTabs(): Promise<Record<'review' | 'queue' | 'published' | 'refused', number>> {
  const count = async (statuses: PostStatus[]) => {
    const { count: n } = await sb().from('social_posts').select('id', { count: 'exact', head: true }).in('status', statuses)
    return n ?? 0
  }
  const [review, queue, published, refused] = await Promise.all([count(['pending']), count(['scheduled', 'publishing', 'partial']), count(['published']), count(['refused'])])
  return { review, queue, published, refused }
}

/** العلامة في القائمة: اللي يستنّى المصادقة + اللي يستنّى يد (شبكة ناقصة) */
export async function countSocialToDo(): Promise<number> {
  const [{ count: pending }, { count: partial }] = await Promise.all([
    sb().from('social_posts').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    sb().from('social_posts').select('id', { count: 'exact', head: true }).eq('status', 'partial'),
  ])
  return (pending ?? 0) + (partial ?? 0)
}
