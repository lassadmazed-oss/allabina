import 'server-only'
import { siteUrl } from '@/lib/emails'
import { createInstagramPhotos, createInstagramReel, getMetaConnection, instagramContainerStatus, postFacebookPhotos, postFacebookVideo, publishInstagramContainer, recentInstagramMedia } from '@/lib/meta'
import { containerState, facebookVideoUrl, instagramAccepts } from '@/lib/meta-core'
import { videoLinks } from '@/lib/site-video'
import { MAX_PHOTOS, generateBody, instagramSlotFree, matchInstagramPost, statusFromResults, type Channel, type ManualReason, type ResultStatus } from '@/lib/social'
import { getSocialPost, type SocialPost } from '@/lib/social-queries'
import { sb } from '@/lib/supabase'

/**
 * النشر الحقيقي (30/11/2026): لكلّ شبكة مختارة ومازالت ما تنشرتش — فيسبوك وإنستغرام بالربط مع Meta (صفحة اللَّبنة
 * وحسابها)، تيك توك بيد (ما فمّاش تطبيق تيك توك مربوط: «انسخ النصّ، نزّل التصاور، حطّ الرابط»).
 * المنشور «يتنشر» (publishing) قبل ما نبداو: كان زوز عمليات جاو مع بعضهم، وحدة برك تنشر.
 */

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** رابط عمومي JPEG لصورة المنشور (إنستغرام يقبل JPEG برك) */
export const photoUrl = (photo: { id: string; kind: 'site' | 'model' | 'partner' }): string => `${siteUrl()}/api/files/${photo.kind}/${photo.id}?w=1280&f=jpg`

type Outcome = { status: ResultStatus; manual_reason?: ManualReason; url?: string; external_id?: string; error?: string }
type Connected = Awaited<ReturnType<typeof getMetaConnection>>

/** حاوية إنستغرام: نستنّاو تتحضّر (حتّى `tries` × `ms`)، ثمّ ننشرو. مازالت تتحضّر ← «يستنّى» بالحاوية */
async function finishInstagram(containerId: string, tries: number, ms: number): Promise<Outcome> {
  for (let i = 0; i < tries; i++) {
    const status = await instagramContainerStatus(containerId)
    const state = status.ok ? containerState(status.data.status_code) : 'waiting'
    if (state === 'failed') return { status: 'failed', error: 'instagram container error' }
    if (state === 'ready') {
      const done = await publishInstagramContainer(containerId)
      if (!done.ok) return { status: 'failed', error: done.error }
      return { status: 'done', url: done.data.permalink ?? 'https://www.instagram.com/', external_id: done.data.id }
    }
    if (i < tries - 1) await wait(ms)
  }
  return { status: 'pending', external_id: containerId }
}

/** نتيجة تستنّى دورها في إنستغرام (نصف ساعة بين منشور والآخر): «يستنّى»، بلا حاوية */
export const IG_WAIT = 'instagram_wait'

/**
 * آخر نشاط على إنستغرام: آخر منشور طلع (وقت نشرو)، ولّا آخر محاولة فشلت ولّا حاوية تتحضّر. اللي يستنّى دورو
 * (بلا حاوية) ما يتحسبش. نقراو آخر عشرة برك.
 */
async function lastInstagramActivity(): Promise<string | null> {
  const { data } = await sb()
    .from('social_post_results')
    .select('status, external_id, attempts, done_at, updated_at')
    .eq('channel', 'instagram')
    .in('status', ['done', 'failed', 'pending'])
    .order('updated_at', { ascending: false })
    .limit(10)
  let last: string | null = null
  for (const r of (data ?? []) as { status: ResultStatus; external_id: string | null; attempts: number; done_at: string | null; updated_at: string }[]) {
    const at = r.status === 'done' ? r.done_at : r.status === 'failed' ? (r.attempts > 0 ? r.updated_at : null) : r.external_id ? r.updated_at : null
    if (at && Number.isFinite(Date.parse(at)) && (!last || Date.parse(at) > Date.parse(last))) last = at
  }
  return last
}

export async function instagramFree(now: Date = new Date()): Promise<boolean> {
  return instagramSlotFree(await lastInstagramActivity(), now)
}

/**
 * إنستغرام رجّع غلطة بعد ما الحاوية تحضّرت (وقت النشر)، والمنشور ساعات يطلع رغمها (18/12/2026): نفتّشو في آخر
 * منشورات الحساب بالنصّ. لقيناه ← «تنشر» برابطو؛ ما لقيناهش ← الغلطة كيما هي.
 */
async function confirmInstagram(outcome: Outcome, body: string, since: Date): Promise<Outcome> {
  if (outcome.status !== 'failed' || outcome.error === 'instagram container error') return outcome
  const media = await recentInstagramMedia(10)
  if (!media.ok) return outcome
  const found = matchInstagramPost(body, media.data, { from: since, to: new Date(Date.now() + 5 * 60_000) })
  if (!found?.permalink) return outcome
  return { status: 'done', url: found.permalink, external_id: found.id }
}

/**
 * الفيديو النهائي (الدفعة الثانية، 30/11/2026): فيسبوك فيديو على الصفحة، إنستغرام Reel (MP4 ولّا MOV برك)؛ Meta تجيبو
 * من رابط موقّع قصير الأجل. اللي تنشر قبل من «المونتاج والنشر» يتشدّ في publishChannel (ناخذو رابطو، ما نعاودوش).
 */
async function publishVideoChannel(post: SocialPost, channel: 'facebook' | 'instagram', body: string, connected: NonNullable<Connected>, pending: { external_id: string | null } | undefined): Promise<Outcome> {
  const video = post.video
  if (!video) return { status: 'failed', error: 'video missing' }
  if (channel === 'instagram') {
    if (!connected.igUserId) return { status: 'manual', manual_reason: 'no_instagram' }
    if (!instagramAccepts(video.mime)) return { status: 'manual', manual_reason: 'video_format' }
    // حاوية من قبل مازالت تتحضّر: نكمّلوها
    if (pending?.external_id) return confirmInstagram(await finishInstagram(pending.external_id, 2, 4000), body, new Date(Date.now() - 6 * 3600_000))
    if (!(await instagramFree())) return { status: 'pending', error: IG_WAIT }
  }
  const link = (await videoLinks([video.storage_path])).get(video.storage_path)
  if (!link) return { status: 'failed', error: 'video link' }
  if (channel === 'facebook') {
    const res = await postFacebookVideo(link, body)
    return res.ok ? { status: 'done', url: facebookVideoUrl(res.data.id), external_id: res.data.id } : { status: 'failed', error: res.error }
  }
  const startedAt = new Date()
  const container = await createInstagramReel(link, body)
  if (!container.ok) return { status: 'failed', error: container.error }
  // الفيديو ياخو وقت: نستنّاو قرابة نصف دقيقة، والباقي «عاود» ولّا الدورة الجاية
  return confirmInstagram(await finishInstagram(container.data.id, 6, 5000), body, startedAt)
}

async function publishChannel(post: SocialPost, channel: Channel, connected: Connected, pending?: { external_id: string | null }): Promise<Outcome> {
  if (!post.source) return { status: 'failed', error: 'source missing' }
  // شريك موش ظاهر في الموقع (ما عندوش باك يخدم): صفحتو وتصاويرو ما يتحلّوش — ما ننشروش رابط فارغ
  if (post.source.kind === 'partner' && !post.source.visible) return { status: 'failed', error: 'partner not visible on the site' }
  const body = post.bodies[channel] ?? generateBody(post.source, channel, post.ref, siteUrl())
  // فيديو تنشر قبل من «المونتاج والنشر» على نفس الشبكة (حتّى تيك توك بيدو، ولّا بلا ربط Meta): ناخذو رابطو، ما نعاودوش
  if (post.source.kind === 'video' && post.video) {
    const { data: earlier } = await sb().from('media_posts').select('url, external_id').eq('media_id', post.video.id).eq('network', channel).eq('status', 'done').maybeSingle()
    if (earlier?.url) return { status: 'done', url: earlier.url as string, external_id: (earlier.external_id as string | null) ?? undefined }
  }
  if (channel === 'tiktok') return { status: 'manual', manual_reason: 'tiktok_manual' }
  if (!connected) return { status: 'manual', manual_reason: 'no_account' }
  if (post.source.kind === 'video') return publishVideoChannel(post, channel, body, connected, pending)
  const photos = post.photos.slice(0, MAX_PHOTOS[channel]).map(photoUrl)
  if (channel === 'facebook') {
    const res = await postFacebookPhotos(photos, body)
    return res.ok ? { status: 'done', url: res.data.url, external_id: res.data.id } : { status: 'failed', error: res.error }
  }
  // إنستغرام: لازم حساب مربوط بالصفحة، ولازم صورة على الأقلّ
  if (!connected.igUserId) return { status: 'manual', manual_reason: 'no_instagram' }
  if (photos.length === 0) return { status: 'manual', manual_reason: 'no_photo' }
  // نصف ساعة بين منشور إنستغرام والآخر: الباقي «يستنّى دورو» ويتنشر وحدو (runDueSocialPosts)
  if (!(await instagramFree())) return { status: 'pending', error: IG_WAIT }
  const startedAt = new Date()
  const container = await createInstagramPhotos(photos, body)
  if (!container.ok) return { status: 'failed', error: container.error }
  const outcome = await finishInstagram(container.data.id, 8, 3000)
  return outcome.status === 'pending' ? { status: 'failed', error: 'instagram still processing' } : confirmInstagram(outcome, body, startedAt)
}

/** فيديو تنشر من «المنشورات»: يتسجّل زادة في «المونتاج والنشر» (media_posts)، باش ما يتعاودش من غادي */
async function syncMontage(post: SocialPost, channel: Channel, outcome: Outcome, actorId: string | null): Promise<void> {
  if (!post.video || channel === 'tiktok' || outcome.status !== 'done' || !outcome.url || outcome.url.length > 300) return
  const external = outcome.external_id && /^[0-9_]{3,60}$/.test(outcome.external_id) ? outcome.external_id : null
  const { error } = await sb()
    .from('media_posts')
    .upsert(
      { media_id: post.video.id, network: channel, url: outcome.url, external_id: external, via_api: Boolean(external), status: 'done', posted_by: actorId, posted_at: new Date().toISOString() },
      { onConflict: 'media_id,network' },
    )
  if (error) console.error('social montage sync', error.message)
}

/**
 * ينشر منشوراً صودق عليه (توّا ولّا وقت برمجتو). يرجّع الحالة اللي وصلها، ولّا null كان موش متاحاً (عملية أخرى
 * خذاتو، ولّا تبدّلت حالتو).
 */
export async function publishPost(postId: string, actorId: string | null): Promise<'published' | 'partial' | null> {
  if (!(await claimPost(postId))) return null
  return publishClaimed(postId, actorId)
}

/**
 * نحجزوه: من «مبرمج» ولّا «ناقص» (إعادة) ← «يتنشر». false: عملية أخرى خذاتو، ولّا تبدّلت حالتو.
 * الأزرار (السرعة 6، 03/12/2026) تحجز قبل ما ترجع، باش البطاقة تبان «يتنشر…» في الحين، والنشر يكمّل ورا الجواب.
 */
export async function claimPost(postId: string): Promise<boolean> {
  const { data: claimed } = await sb().from('social_posts').update({ status: 'publishing' }).eq('id', postId).in('status', ['scheduled', 'partial']).select('id').maybeSingle()
  return Boolean(claimed)
}

/** منشور محجوز («يتنشر»): ينشر كلّ شبكة مختارة مازالت ما تنشرتش، ويحطّ الحالة اللي وصلها */
export async function publishClaimed(postId: string, actorId: string | null): Promise<'published' | 'partial' | null> {
  const post = await getSocialPost(postId)
  if (!post) return null
  const connected = await getMetaConnection()
  const now = new Date().toISOString()
  for (const channel of post.channels) {
    const before = post.results.find((r) => r.channel === channel)
    if (before?.status === 'done') continue
    let outcome: Outcome
    try {
      outcome = await publishChannel(post, channel, connected, before?.status === 'pending' ? { external_id: before.external_id } : undefined)
      await syncMontage(post, channel, outcome, actorId)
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
          // «يستنّى دورو» موش محاولة: ما يتحسبش
          attempts: (before?.attempts ?? 0) + (outcome.status === 'manual' || outcome.error === IG_WAIT ? 0 : 1),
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
  // ورا: Reel إنستغرام اللي كان يتحضّر (فيديو) يتنشر كي يكمّل — من غير ما حدّ يضغط «عاود»
  const { data: waiting } = await sb().from('social_post_results').select('post_id').eq('channel', 'instagram').eq('status', 'pending').not('external_id', 'is', null).limit(2)
  // ورا: منشور إنستغرام يستنّى دورو (نصف ساعة بين منشور والآخر) — واحد في المرّة، كي يجي وقتو
  const { data: queued } = await sb().from('social_post_results').select('post_id').eq('channel', 'instagram').eq('status', 'pending').is('external_id', null).order('updated_at').limit(1)
  const next = ((queued ?? []) as { post_id: string }[]).length > 0 && (await instagramFree()) ? [(queued as { post_id: string }[])[0].post_id] : []
  const ids = [...new Set([...((data ?? []) as { id: string }[]).map((r) => r.id), ...((waiting ?? []) as { post_id: string }[]).map((r) => r.post_id), ...next])]
  let done = 0
  for (const id of ids) {
    if (await publishPost(id, null)) done++
  }
  return done
}
