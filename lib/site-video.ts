import 'server-only'
import { randomUUID } from 'node:crypto'
import { VIDEO_MAX_BYTES, VIDEO_MIMES, isVideoPath, sniffVideo, videoExtension, type VideoMime } from '@/lib/story-media'
import { sb } from '@/lib/supabase'

/**
 * فيديوهات قصّة النجاح في التخزين (24/11/2026). السلّة **خاصّة**: لا رابط عمومي دائم.
 * - الرفع: الخادم يعطي عنوان رفع موقّع لملفّ واحد باسم عشوائي، والمتصفّح يبعث الفيديو مباشرة للتخزين —
 *   سقف الطلب على الاستضافة (4,5 ميغا) ما يهزّش فيديو.
 * - قبل ما يتسجّل في القاعدة: الملفّ موجود، حجمو تحت السقف، ونوعو فيديو **من بايتاتو** (موش من اسمو).
 * - العرض: روابط موقّعة قصيرة الأجل تتولّد وقت الصفحة (الاستضافة ما تعدّيش فيديو بحجمو).
 */

export const VIDEO_BUCKET = 'site-videos'
/** أجل رابط المشاهدة: ثلاث سوايع (صفحة محلولة تبقى تخدم) */
export const VIDEO_URL_SECONDS = 3 * 60 * 60

let ready = false

async function ensureVideoBucket(): Promise<void> {
  if (ready) return
  const { error } = await sb().storage.createBucket(VIDEO_BUCKET, { public: false, fileSizeLimit: VIDEO_MAX_BYTES, allowedMimeTypes: [...VIDEO_MIMES] })
  if (error && !/exist|duplicate/i.test(error.message)) throw new Error(`storage bucket ${VIDEO_BUCKET}: ${error.message}`)
  ready = true
}

/** عنوان رفع موقّع لملفّ واحد جديد (اسم عشوائي، بلا استبدال) */
export async function prepareVideoUpload(mime: VideoMime): Promise<{ path: string; url: string } | null> {
  try {
    await ensureVideoBucket()
  } catch (e) {
    console.error(e)
    return null
  }
  const path = `${randomUUID()}.${videoExtension(mime)}`
  const { data, error } = await sb().storage.from(VIDEO_BUCKET).createSignedUploadUrl(path)
  if (error || !data) {
    console.error('video upload url', error?.message)
    return null
  }
  return { path, url: data.signedUrl }
}

/** أوّل بايتات الملفّ، بلا ما يتقرا الكلّ */
async function headBytes(url: string, count: number): Promise<Uint8Array> {
  // طلب «Range» صغير (التخزين يجاوب 206 بالبايتات المطلوبة وحدها). بلا كاش، وبلا قراية بالقطعة ولا قطع للتيّار:
  // داخل عمليات Next، قطع تيّار fetch كان يعلّق العملية (جُرّب محلّياً، 24/11/2026)
  const res = await fetch(url, { headers: { Range: `bytes=0-${count - 1}` }, cache: 'no-store' })
  if (!res.ok) return new Uint8Array()
  return new Uint8Array(await res.arrayBuffer()).subarray(0, count)
}

/** الملفّ اللي رفعو المتصفّح: موجود؟ حجمو؟ فيديو حقيقي؟ — وإلّا يتفسخ */
export async function checkUploadedVideo(path: string): Promise<{ ok: true; size: number; mime: VideoMime } | { ok: false }> {
  if (!isVideoPath(path)) return { ok: false }
  const store = sb().storage.from(VIDEO_BUCKET)
  const { data: info } = await store.info(path)
  const size = Number((info as { size?: number } | null)?.size ?? 0)
  if (!info || !(size > 0) || size > VIDEO_MAX_BYTES) {
    if (info) await removeVideo(path)
    return { ok: false }
  }
  const { data: signed } = await store.createSignedUrl(path, 60)
  const mime = signed ? sniffVideo(await headBytes(signed.signedUrl, 16)) : null
  if (!mime) {
    await removeVideo(path)
    return { ok: false }
  }
  return { ok: true, size, mime }
}

export async function removeVideo(path: string): Promise<void> {
  if (!isVideoPath(path)) return
  await sb().storage.from(VIDEO_BUCKET).remove([path])
}

/** روابط مشاهدة قصيرة الأجل لعدّة فيديوهات: مسار ← رابط */
export async function videoLinks(paths: string[]): Promise<Map<string, string>> {
  const list = [...new Set(paths.filter(isVideoPath))]
  if (list.length === 0) return new Map()
  const { data } = await sb().storage.from(VIDEO_BUCKET).createSignedUrls(list, VIDEO_URL_SECONDS)
  const out = new Map<string, string>()
  for (const row of (data ?? []) as { path: string | null; signedUrl: string | null }[]) if (row.path && row.signedUrl) out.set(row.path, row.signedUrl)
  return out
}

/**
 * روابط تهبيط للمونتاج (25/11/2026): نفس الروابط الموقّعة القصيرة، أمّا الملفّ يتهبّط بدل ما يتفتح — مسؤول النشر
 * يهبّط الخام باش يركّب الفيديو في برنامجو.
 */
export async function videoDownloadLinks(paths: string[]): Promise<Map<string, string>> {
  const list = [...new Set(paths.filter(isVideoPath))]
  if (list.length === 0) return new Map()
  const { data } = await sb().storage.from(VIDEO_BUCKET).createSignedUrls(list, VIDEO_URL_SECONDS, { download: true })
  const out = new Map<string, string>()
  for (const row of (data ?? []) as { path: string | null; signedUrl: string | null }[]) if (row.path && row.signedUrl) out.set(row.path, row.signedUrl)
  return out
}
