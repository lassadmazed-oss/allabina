import 'server-only'
import { galleryOrder } from '@/lib/models'
import type { Channel, ManualReason, PostStatus, ResultStatus, SocialSource } from '@/lib/social'
import { sb } from '@/lib/supabase'

/**
 * المنشورات (30/11/2026): كلّ منشور بمصدرو (قصّة نجاح ولّا نموذج مسكن)، تصاويرو (روابط عمومية للموقع)،
 * ونتيجة كلّ شبكة. للإدارة برك (media.publish) — القراءة بمفتاح الخدمة.
 */

export type SocialPhoto = { id: string; kind: 'site' | 'model' }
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
  social_post_results: SocialResult[] | null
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
  const [photos, videoStories] = await Promise.all([
    storyPhotos(rows.flatMap((r) => (r.success_stories ? [r.success_stories] : []))),
    publishedStories([...new Set(rows.flatMap((r) => (r.site_media ? [r.site_media.project_id] : [])))]),
  ])
  return rows.map((r) => {
    const story = r.success_stories
    const model = r.house_models
    const media = r.site_media
    const videoStory = media ? videoStories.get(media.project_id) : undefined
    const projectName = media?.projects?.name ?? ''
    const source: SocialSource | null = story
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
    const list: SocialPhoto[] = story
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

/** منشورات بحالات معيّنة: للمصادقة الأقدم في الأوّل (بالدور)، والباقي الأحدث في الأوّل */
export async function getSocialPosts(statuses: PostStatus[], oldestFirst = false): Promise<SocialPost[]> {
  const { data, error } = await sb().from('social_posts').select(FIELDS).in('status', statuses).order('created_at', { ascending: oldestFirst }).limit(60)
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
