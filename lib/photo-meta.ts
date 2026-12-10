import 'server-only'
import { sb } from '@/lib/supabase'

/**
 * مقاس صورة الحضيرة وصورتها المغبّشة (السرعة، صور «قصص النجاح»، المدير 10/12/2026، U1 — الأعمدة في
 * supabase/migrations/20270417100000_photos_tailles.sql). تتحسب من البايتات اللي تخزّنو (lib/storage.ts، storeUpload)،
 * وللصور القديمة من /api/cron/photo-sizes.
 *
 * التسجيل في site_media وحدو، بعد الإضافة، وبلا ما يطيّح شيء: كي تكون الأعمدة مازالت ما وصلتش للقاعدة (الكود نزل
 * قبل الهجرة) الصورة تترفع كيما قبل، والـcron يكمّلها من بعد.
 */

export type PhotoMeta = { width: number; height: number; blur: string }

/** الصورة المغبّشة: 12 بكسل في الجنب الطويل، WebP — قرابة 150 بايت، تتمدّ وتتغبّش بالـCSS */
export const BLUR_SIDE = 12

/** المقاس كيما تتشاف (بعد الدوران متاع EXIF) والمغبّشة؛ null كي الملفّ ما يتقراش كصورة */
export async function photoMeta(bytes: Uint8Array): Promise<PhotoMeta | null> {
  try {
    const { default: sharp } = await import('sharp')
    const meta = await sharp(bytes).metadata()
    if (!meta.width || !meta.height) return null
    // EXIF 5–8: الصورة مخزّنة مدوّرة بربع دورة، فالعرض والطول يتبادلو كي تتشاف
    const turned = (meta.orientation ?? 1) >= 5
    const tiny = await sharp(bytes).rotate().resize(BLUR_SIDE, BLUR_SIDE, { fit: 'inside' }).webp({ quality: 40 }).toBuffer()
    return {
      width: turned ? meta.height : meta.width,
      height: turned ? meta.width : meta.height,
      blur: `data:image/webp;base64,${tiny.toString('base64')}`,
    }
  } catch {
    return null
  }
}

/** يكتب المقاس في صفّ الصورة (بالمسار، فريد). غلطة = سطر في السجلّ برك: الرفع نجح، والـcron يعاود */
export async function recordSitePhoto(path: string, meta: PhotoMeta | null | undefined): Promise<void> {
  if (!meta) return
  const { error } = await sb().from('site_media').update(meta).eq('storage_path', path)
  if (error) console.error('site photo size', error.message)
}
