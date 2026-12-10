import 'server-only'
import type { FileMime } from '@/lib/files'

/**
 * صورة الحضيرة قبل ما تتخزّن (السرعة U2 وU4، المدير 10/12/2026: «الـGPS ما يتخزّن أبداً»).
 *
 * المتصفّح يصغّرها عادةً قبل ما يبعثها (lib/photo-shrink.ts: 1600 بكسل، JPEG 80، والـcanvas ما يخلّي حتّى EXIF). كي
 * ما ينجّمش (صورة ما يحلّهاش، ولّا عشرين ثانية فاتت)، الملفّ الخام يوصل كيما هو: فيه بلاصة التصويرة (GPS)، الماكينة،
 * الوقت… وقبل كان يتخزّن هكاكة. توّا الخادم يعاود يكتبها كي يكون فيها EXIF/XMP/IPTC ولّا دوران ولّا جنب أكبر من
 * 1600: تدور كيما تتشاف، تصغر لـ1600، وتخرج بلا حتّى معلومة. صورة نظيفة وصغيرة (أغلب الرفعات) تقعد كيما هي، بايت بايت.
 * صورة ما تتقراش ما تتخزّنش (ما نجّموش نتثبّتو اللي ما فيهاش GPS).
 */
export const MAX_SIDE = 1600

export async function cleanPhoto(bytes: Uint8Array, mime: FileMime): Promise<Uint8Array | null> {
  try {
    const { default: sharp } = await import('sharp')
    const meta = await sharp(bytes).metadata()
    if (!meta.width || !meta.height) return null
    const tagged = !!(meta.exif || meta.xmp || meta.iptc) || (meta.orientation ?? 1) > 1
    const big = Math.max(meta.width, meta.height) > MAX_SIDE
    if (!tagged && !big) return bytes
    // بلا withMetadata: sharp يخرّجها بلا EXIF ولا XMP ولا IPTC
    const img = sharp(bytes).rotate().resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true })
    const out = mime === 'image/png' ? img.png({ compressionLevel: 9 }) : mime === 'image/webp' ? img.webp({ quality: 80 }) : img.jpeg({ quality: 80, mozjpeg: true })
    return new Uint8Array(await out.toBuffer())
  } catch {
    return null
  }
}
