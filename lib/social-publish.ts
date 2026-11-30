import 'server-only'
import { siteUrl } from '@/lib/emails'
import { createInstagramPhotos, getMetaConnection, instagramContainerStatus, postFacebookPhotos, publishInstagramContainer } from '@/lib/meta'
import { containerState } from '@/lib/meta-core'
import { MAX_PHOTOS, generateBody, statusFromResults, type Channel, type ManualReason, type ResultStatus } from '@/lib/social'
import { getSocialPost, type SocialPost } from '@/lib/social-queries'
import { sb } from '@/lib/supabase'

/**
 * النشر الحقيقي (30/11/2026): لكلّ شبكة مختارة ومازالت ما تنشرتش — فيسبوك وإنستغرام بالربط مع Meta (صفحة اللَّبنة
 * وحسابها)، تيك توك بيد (ما فمّاش تطبيق تيك توك مربوط: «انسخ النصّ، نزّل التصاور، حطّ الرابط»).
 * المنشور «يتنشر» (publishing) قبل ما نبداو: كان زوز عمليات جاو مع بعضهم، وحدة برك تنشر.
 */

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** رابط عمومي JPEG لصورة المنشور (إنستغرام يقبل JPEG برك) */
export const photoUrl = (photo: { id: string; kind: 'site' | 'model' }): string => `${siteUrl()}/api/files/${photo.kind}/${photo.id}?w=1280&f=jpg`

type Outcome = { status: ResultStatus; manual_reason?: ManualReason; url?: string; external_id?: string; error?: string }

async function publishChannel(post: SocialPost, channel: Channel, connected: Awaited<ReturnType<typeof getMetaConnection>>): Promise<Outcome> {
  if (!post.source) return { status: 'failed', error: 'source missing' }
  const body = post.bodies[channel] ?? generateBody(post.source, channel, post.ref, siteUrl())
  const photos = post.photos.slice(0, MAX_PHOTOS[channel]).map(photoUrl)
  if (channel === 'tiktok') return { status: 'manual', manual_reason: 'tiktok_manual' }
  if (!connected) return { status: 'manual', manual_reason: 'no_account' }
  if (channel === 'facebook') {
    const res = await postFacebookPhotos(photos, body)
    return res.ok ? { status: 'done', url: res.data.url, external_id: res.data.id } : { status: 'failed', error: res.error }
  }
  // إنستغرام: لازم حساب مربوط بالصفحة، ولازم صورة على الأقلّ
  if (!connected.igUserId) return { status: 'manual', manual_reason: 'no_instagram' }
  if (photos.length === 0) return { status: 'manual', manual_reason: 'no_photo' }
  const container = await createInstagramPhotos(photos, body)
  if (!container.ok) return { status: 'failed', error: container.error }
  for (let i = 0; i < 8; i++) {
    const status = await instagramContainerStatus(container.data.id)
    const state = status.ok ? containerState(status.data.status_code) : 'waiting'
    if (state === 'failed') return { status: 'failed', error: 'instagram container error' }
    if (state === 'ready') {
      const done = await publishInstagramContainer(container.data.id)
      if (!done.ok) return { status: 'failed', error: done.error }
      return { status: 'done', url: done.data.permalink ?? 'https://www.instagram.com/', external_id: done.data.id }
    }
    await wait(3000)
  }
  return { status: 'failed', error: 'instagram still processing' }
}

/**
 * ينشر منشوراً صودق عليه (توّا ولّا وقت برمجتو). يرجّع الحالة اللي وصلها، ولّا null كان موش متاحاً (عملية أخرى
 * خذاتو، ولّا تبدّلت حالتو).
 */
export async function publishPost(postId: string, actorId: string | null): Promise<'published' | 'partial' | null> {
  // نحجزوه: من «مبرمج» ولّا «ناقص» (إعادة) ← «يتنشر»
  const { data: claimed } = await sb().from('social_posts').update({ status: 'publishing' }).eq('id', postId).in('status', ['scheduled', 'partial']).select('id').maybeSingle()
  if (!claimed) return null
  const post = await getSocialPost(postId)
  if (!post) return null
  const connected = await getMetaConnection()
  const now = new Date().toISOString()
  for (const channel of post.channels) {
    const before = post.results.find((r) => r.channel === channel)
    if (before?.status === 'done') continue
    let outcome: Outcome
    try {
      outcome = await publishChannel(post, channel, connected)
    } catch (e) {
      outcome = { status: 'failed', error: e instanceof Error ? e.message.slice(0, 300) : 'error' }
    }
    const { error } = await sb()
      .from('social_post_results')
      .upsert(
        {
          post_id: post.id,
          channel,
          status: outcome.status,
          manual_reason: outcome.manual_reason ?? null,
          url: outcome.url ?? null,
          external_id: outcome.external_id ?? null,
          error: outcome.error?.slice(0, 300) ?? null,
          attempts: (before?.attempts ?? 0) + (outcome.status === 'manual' ? 0 : 1),
          done_by: outcome.status === 'done' ? actorId : null,
          done_at: outcome.status === 'done' ? now : null,
        },
        { onConflict: 'post_id,channel' },
      )
    if (error) console.error('social result', channel, error.message)
    if (outcome.status === 'failed') console.error('social publish', post.ref, channel, outcome.error)
  }
  // الحالة من نتائج الشبكات المختارة
  const { data: rows } = await sb().from('social_post_results').select('channel, status').eq('post_id', post.id)
  const chosen = ((rows ?? []) as { channel: Channel; status: ResultStatus }[]).filter((r) => post.channels.includes(r.channel))
  const status = statusFromResults(chosen)
  await sb().from('social_posts').update({ status }).eq('id', post.id)
  return status
}

/**
 * المبرمج اللي وقتو جا (وزيد اللي علق في «يتنشر» أكثر من عشر دقايق). يتنادى كي يحلّ واحد من الفريق الإدارة،
 * ومن الكرون متاع الصباح. ثلاثة في المرّة على الأكثر، باش الصفحة ما تتعطّلش.
 */
export async function runDueSocialPosts(limit = 3): Promise<number> {
  const now = new Date()
  const stuck = new Date(now.getTime() - 10 * 60_000).toISOString()
  await sb().from('social_posts').update({ status: 'scheduled' }).eq('status', 'publishing').lt('updated_at', stuck)
  const { data } = await sb().from('social_posts').select('id').eq('status', 'scheduled').lte('scheduled_for', now.toISOString()).order('scheduled_for').limit(limit)
  let done = 0
  for (const row of (data ?? []) as { id: string }[]) {
    if (await publishPost(row.id, null)) done++
  }
  return done
}
