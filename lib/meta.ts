import 'server-only'
import { siteUrl } from '@/lib/emails'
import { META_GRAPH, META_VIDEO_GRAPH, metaErrorText, oauthDialogUrl, openWith, scrubMeta, sealWith, type InstagramMedia, type MetaPage } from '@/lib/meta-core'
import { sb } from '@/lib/supabase'

/**
 * الربط مع Meta (فيسبوك + إنستغرام) — صاحب المشروع، 25/11/2026: «so we can post through the apps … on the facebook
 * and instagram directly … i want a full link».
 *
 * مسؤول النشر يربط مرّة: نافذة فيسبوك (config_id) ← رمز ← مفتاح طويل ← مفتاح الصفحة (ما يوفاش كي يجي من مفتاح طويل).
 * مفتاح الصفحة يتحفظ مشفّراً في meta_connection، وما يمشي للمتصفّح أبداً. المفاتيح تمشي في جسم الطلب (POST) ولّا
 * في عنوان الطلب للخادم متاع Meta برك، وكلّ غلطة تتمسح من أيّ مفتاح قبل ما تتسجّل.
 */

const appId = (): string => process.env.META_APP_ID ?? ''
const appSecret = (): string => process.env.META_APP_SECRET ?? ''

/** المفاتيح الزوز في الإعدادات (Vercel): بلاهم ما فمّاش زرّ ربط */
export const metaReady = (): boolean => Boolean(appId() && appSecret())
export const metaRedirectUri = (): string => `${siteUrl()}/api/meta/callback`
export const metaDialog = (state: string): string => oauthDialogUrl(appId(), metaRedirectUri(), state)

export const sealToken = (token: string): string => sealWith(appSecret(), token)
const openToken = (sealed: string): string | null => openWith(appSecret(), sealed)

type GraphResult<T> = { ok: true; data: T } | { ok: false; error: string }

/** نداء Graph: الجواب JSON؛ الغلطة نصّها متاع Meta، ممسوح من المفاتيح */
async function graph<T>(method: 'GET' | 'POST', url: string, params: Record<string, string>): Promise<GraphResult<T>> {
  const body = new URLSearchParams(params)
  try {
    const res =
      method === 'GET'
        ? await fetch(`${url}?${body.toString()}`, { cache: 'no-store', signal: AbortSignal.timeout(20000) })
        : await fetch(url, { method: 'POST', body, cache: 'no-store', signal: AbortSignal.timeout(45000) })
    const json = (await res.json().catch(() => null)) as (T & { error?: { message?: string; code?: number; error_subcode?: number } }) | null
    if (!res.ok || !json || json.error) return { ok: false, error: scrubMeta(metaErrorText(json?.error, res.status)) }
    return { ok: true, data: json }
  } catch (e) {
    return { ok: false, error: scrubMeta(e instanceof Error ? e.message : 'network') }
  }
}

// ── الربط ──

/** الرمز اللي رجّعو فيسبوك ← مفتاح قصير ← مفتاح طويل (قرابة شهرين) */
export async function exchangeCode(code: string): Promise<GraphResult<{ token: string; expiresAt: string | null }>> {
  const short = await graph<{ access_token: string }>('GET', `${META_GRAPH}/oauth/access_token`, {
    client_id: appId(),
    client_secret: appSecret(),
    redirect_uri: metaRedirectUri(),
    code,
  })
  if (!short.ok) return short
  const long = await graph<{ access_token: string; expires_in?: number }>('GET', `${META_GRAPH}/oauth/access_token`, {
    grant_type: 'fb_exchange_token',
    client_id: appId(),
    client_secret: appSecret(),
    fb_exchange_token: short.data.access_token,
  })
  if (!long.ok) return long
  const expiresAt = long.data.expires_in ? new Date(Date.now() + long.data.expires_in * 1000).toISOString() : null
  return { ok: true, data: { token: long.data.access_token, expiresAt } }
}

/** الصفحات اللي يسيّرها، بمفاتيحها وبحساب إنستغرام المربوط بكلّ وحدة */
export async function listPages(userToken: string): Promise<GraphResult<MetaPage[]>> {
  const res = await graph<{ data: MetaPage[] }>('GET', `${META_GRAPH}/me/accounts`, {
    fields: 'id,name,access_token,instagram_business_account{id,username}',
    limit: '50',
    access_token: userToken,
  })
  return res.ok ? { ok: true, data: res.data.data ?? [] } : res
}

export type MetaConnection = { pageId: string; pageName: string; igUserId: string | null; igUsername: string | null; connectedAt: string; connectedBy: string | null }

/** الربط كما يبان في الشاشة — بلا المفتاح */
export async function getMetaConnection(): Promise<MetaConnection | null> {
  const { data } = await sb()
    .from('meta_connection')
    .select('page_id, page_name, ig_user_id, ig_username, connected_at, users!meta_connection_connected_by_fkey(full_name)')
    .eq('id', 1)
    .maybeSingle()
  if (!data) return null
  const row = data as unknown as { page_id: string; page_name: string; ig_user_id: string | null; ig_username: string | null; connected_at: string; users: { full_name: string } | null }
  return { pageId: row.page_id, pageName: row.page_name, igUserId: row.ig_user_id, igUsername: row.ig_username, connectedAt: row.connected_at, connectedBy: row.users?.full_name ?? null }
}

/** مفتاح الصفحة مفتوح — للخادم برك، وقت النشر */
async function pageToken(): Promise<{ pageId: string; igUserId: string | null; token: string } | null> {
  const { data } = await sb().from('meta_connection').select('page_id, ig_user_id, page_token_enc').eq('id', 1).maybeSingle()
  if (!data) return null
  const token = openToken(data.page_token_enc as string)
  return token ? { pageId: data.page_id as string, igUserId: (data.ig_user_id as string | null) ?? null, token } : null
}

// ── النشر ──

/** فيديو على صفحة فيسبوك: Meta تجيبو من الرابط (موقّع، قصير الأجل) */
export async function postFacebookVideo(fileUrl: string, description: string): Promise<GraphResult<{ id: string }>> {
  const page = await pageToken()
  if (!page) return { ok: false, error: 'not connected' }
  return graph<{ id: string }>('POST', `${META_VIDEO_GRAPH}/${page.pageId}/videos`, { file_url: fileUrl, description, access_token: page.token })
}

/**
 * فيسبوك، منشور بالصور (المنشورات، 30/11/2026): كلّ صورة تتحمّل «مخبّية» من رابطها العمومي، ثمّ منشور واحد على
 * الصفحة يجمعهم بالنصّ. بلا صور: منشور بالنصّ برك. يرجّع رابط المنشور.
 */
export async function postFacebookPhotos(imageUrls: readonly string[], message: string): Promise<GraphResult<{ id: string; url: string }>> {
  const page = await pageToken()
  if (!page) return { ok: false, error: 'not connected' }
  const params: Record<string, string> = { message, access_token: page.token }
  for (const [i, url] of imageUrls.entries()) {
    const up = await graph<{ id: string }>('POST', `${META_GRAPH}/${page.pageId}/photos`, { url, published: 'false', access_token: page.token })
    if (!up.ok) return up
    params[`attached_media[${i}]`] = JSON.stringify({ media_fbid: up.data.id })
  }
  const post = await graph<{ id: string }>('POST', `${META_GRAPH}/${page.pageId}/feed`, params)
  if (!post.ok) return post
  const link = await graph<{ permalink_url?: string }>('GET', `${META_GRAPH}/${post.data.id}`, { fields: 'permalink_url', access_token: page.token })
  const url = link.ok && link.data.permalink_url ? link.data.permalink_url : `https://www.facebook.com/${encodeURIComponent(post.data.id)}`
  return { ok: true, data: { id: post.data.id, url } }
}

/** إنستغرام، المرحلة 1 للصور: حاوية صورة وحدة، ولّا «كاروسيل» (من 2 لـ10 صور) — JPEG من رابط عمومي */
export async function createInstagramPhotos(imageUrls: readonly string[], caption: string): Promise<GraphResult<{ id: string }>> {
  const page = await pageToken()
  if (!page?.igUserId) return { ok: false, error: 'instagram not linked' }
  const urls = imageUrls.slice(0, 10)
  if (urls.length === 0) return { ok: false, error: 'no photo' }
  if (urls.length === 1) return graph<{ id: string }>('POST', `${META_GRAPH}/${page.igUserId}/media`, { image_url: urls[0], caption, access_token: page.token })
  const children: string[] = []
  for (const url of urls) {
    const child = await graph<{ id: string }>('POST', `${META_GRAPH}/${page.igUserId}/media`, { image_url: url, is_carousel_item: 'true', access_token: page.token })
    if (!child.ok) return child
    children.push(child.data.id)
  }
  return graph<{ id: string }>('POST', `${META_GRAPH}/${page.igUserId}/media`, { media_type: 'CAROUSEL', children: children.join(','), caption, access_token: page.token })
}

/** إنستغرام، المرحلة 1: حاوية Reel — إنستغرام يجيب الفيديو ويحضّرو */
export async function createInstagramReel(videoUrl: string, caption: string): Promise<GraphResult<{ id: string }>> {
  const page = await pageToken()
  if (!page?.igUserId) return { ok: false, error: 'instagram not linked' }
  return graph<{ id: string }>('POST', `${META_GRAPH}/${page.igUserId}/media`, {
    media_type: 'REELS',
    video_url: videoUrl,
    caption,
    share_to_feed: 'true',
    access_token: page.token,
  })
}

/** إنستغرام: حالة الحاوية (IN_PROGRESS / FINISHED / ERROR) */
export async function instagramContainerStatus(containerId: string): Promise<GraphResult<{ status_code?: string }>> {
  const page = await pageToken()
  if (!page) return { ok: false, error: 'not connected' }
  return graph<{ status_code?: string }>('GET', `${META_GRAPH}/${containerId}`, { fields: 'status_code', access_token: page.token })
}

/**
 * آخر منشورات حساب إنستغرام (18/12/2026): إنستغرام ساعات يرجّع غلطة وقت النشر والمنشور طالع. نقراو آخر المنشورات
 * باش نلقاوه بنصّو ونسجّلوه «تنشر» برابطو، عوض «فشل» (و«عاود» كانت تنشرو مرّتين).
 */
export async function recentInstagramMedia(limit = 25): Promise<GraphResult<InstagramMedia[]>> {
  const page = await pageToken()
  if (!page?.igUserId) return { ok: false, error: 'instagram not linked' }
  const res = await graph<{ data: InstagramMedia[] }>('GET', `${META_GRAPH}/${page.igUserId}/media`, {
    fields: 'id,caption,permalink,timestamp',
    limit: String(Math.min(Math.max(limit, 1), 100)),
    access_token: page.token,
  })
  return res.ok ? { ok: true, data: res.data.data ?? [] } : res
}

/** إنستغرام، المرحلة 2: النشر، ثمّ رابط المنشور */
export async function publishInstagramContainer(containerId: string): Promise<GraphResult<{ id: string; permalink: string | null }>> {
  const page = await pageToken()
  if (!page?.igUserId) return { ok: false, error: 'instagram not linked' }
  const published = await graph<{ id: string }>('POST', `${META_GRAPH}/${page.igUserId}/media_publish`, { creation_id: containerId, access_token: page.token })
  if (!published.ok) return published
  const link = await graph<{ permalink?: string }>('GET', `${META_GRAPH}/${published.data.id}`, { fields: 'permalink', access_token: page.token })
  return { ok: true, data: { id: published.data.id, permalink: link.ok ? (link.data.permalink ?? null) : null } }
}
