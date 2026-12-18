import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto'

/**
 * الربط مع Meta — الأجزاء الصافية (بلا شبكة ولا قاعدة)، باش تتحرس بالاختبارات (25/11/2026).
 *
 * التطبيق «Al Labina Publication» في Meta for Developers: الرقم والـconfig_id موش أسرار (يبانو في رابط الدخول متاع
 * فيسبوك). المفتاح السرّي (META_APP_SECRET) يحطّو صاحب المشروع في Vercel بيدو، وما يتطبع ولا يتسجّل في حتّى بلاصة.
 */

export const META_VERSION = 'v21.0'
export const META_GRAPH = `https://graph.facebook.com/${META_VERSION}`
export const META_VIDEO_GRAPH = `https://graph-video.facebook.com/${META_VERSION}`
/** إعداد الدخول «Publication Al Labina» (Facebook Login for Business): الصلاحيات الستّة متاع النشر */
export const META_CONFIG_ID = '2390986395065763'
/** صفحة «Al Labina» (Entreprise de construction): هي اللي تتختار كي يسيّر صاحب الحساب برشا صفحات */
export const AL_LABINA_PAGE_ID = '61596999448685'

/** رابط نافذة الدخول متاع فيسبوك: config_id في عوض scope (Facebook Login for Business) */
export function oauthDialogUrl(appId: string, redirectUri: string, state: string): string {
  const url = new URL(`https://www.facebook.com/${META_VERSION}/dialog/oauth`)
  url.searchParams.set('client_id', appId)
  url.searchParams.set('redirect_uri', redirectUri)
  url.searchParams.set('state', state)
  url.searchParams.set('config_id', META_CONFIG_ID)
  url.searchParams.set('response_type', 'code')
  return url.toString()
}

// ── مفتاح الصفحة مشفّر: AES-256-GCM، والمفتاح مشتقّ من سرّ التطبيق (HKDF) ──

const keyFrom = (secret: string): Buffer => Buffer.from(hkdfSync('sha256', secret, 'allabina-meta-token', 'page-token', 32))
const b64 = (b: Buffer): string => b.toString('base64url')

/** «v1.<iv>.<tag>.<نصّ مشفّر>» — بلا السرّ ما يتقراش، ولو تبدّل حرف واحد ما يتفتحش */
export function sealWith(secret: string, token: string): string {
  if (!secret) throw new Error('meta secret missing')
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', keyFrom(secret), iv)
  const body = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()])
  return `v1.${b64(iv)}.${b64(cipher.getAuthTag())}.${b64(body)}`
}

export function openWith(secret: string, sealed: string): string | null {
  const [v, iv, tag, body] = sealed.split('.')
  if (v !== 'v1' || !iv || !tag || !body || !secret) return null
  try {
    const decipher = createDecipheriv('aes-256-gcm', keyFrom(secret), Buffer.from(iv, 'base64url'))
    decipher.setAuthTag(Buffer.from(tag, 'base64url'))
    return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]).toString('utf8')
  } catch {
    return null
  }
}

// ── الصفحة وإنستغرام ──

export type MetaPage = { id: string; name: string; access_token: string; instagram_business_account?: { id: string; username?: string } | null }

/** الصفحة اللي تتربط: «Al Labina» كان موجودة، وإلّا أوّل صفحة يسيّرها */
export function pickPage(pages: readonly MetaPage[]): MetaPage | null {
  const usable = pages.filter((p) => /^[0-9]{5,30}$/.test(p.id) && p.access_token)
  return usable.find((p) => p.id === AL_LABINA_PAGE_ID) ?? usable[0] ?? null
}

/** رابط فيديو تنشر على الصفحة */
export const facebookVideoUrl = (videoId: string): string => `https://www.facebook.com/watch/?v=${encodeURIComponent(videoId)}`

/** إنستغرام يقبل MP4 / MOV برك للـReels — WebM لا */
export const instagramAccepts = (mime: string | null): boolean => mime === 'video/mp4' || mime === 'video/quicktime'

/** حالة الحاوية متاع إنستغرام: تستنّى، جاهزة، ولّا فشلت */
export function containerState(statusCode: string | undefined): 'ready' | 'waiting' | 'failed' {
  if (statusCode === 'FINISHED') return 'ready'
  if (statusCode === 'ERROR' || statusCode === 'EXPIRED') return 'failed'
  return 'waiting'
}

/** نصّ غلطة بلا أيّ مفتاح: كلّ سلسلة طويلة تشبه token تتمسح */
export const scrubMeta = (text: string): string => text.replace(/[A-Za-z0-9_-]{40,}/g, '[…]').slice(0, 300)

/**
 * نصّ غلطة Meta مع الكود والكود الفرعي (18/12/2026): «Application request limit reached» وحدها ما تقولش السبب؛
 * 4/2207051 معناها إنستغرام حسب النشر سبام، 9/2207042 الحدّ اليومي. يتحفظ في النتيجة: «4/2207051 · …».
 */
export function metaErrorText(error: { message?: string; code?: number; error_subcode?: number } | null | undefined, httpStatus: number): string {
  const message = error?.message ?? `HTTP ${httpStatus}`
  if (typeof error?.code !== 'number') return message
  return `${error.code}${typeof error.error_subcode === 'number' ? `/${error.error_subcode}` : ''} · ${message}`
}

/** منشور إنستغرام كيما يرجّعو /{ig-user}/media */
export type InstagramMedia = { id: string; caption?: string; permalink?: string; timestamp?: string }
