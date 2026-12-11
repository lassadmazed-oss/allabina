import 'server-only'
import type { ImageWidth } from '@/lib/file-image'
import type { VariantExt } from '@/lib/storage'

/**
 * تصغير صورة لعرض ونوع — المصدر الوحيد لإعدادات sharp (السرعة، 11/12/2026). كانت في /api/files برك، توّا يستعملوها
 * الخادم كي يصغّر عند الطلب (route.ts) والرفع كي يصنع النسخ من قبل (U3، lib/storage.ts) — بنفس الإعدادات بالضبط:
 * WebP q72، AVIF q50 (نفس العين قرابة WebP، 24–30% أخفّ)، JPEG q86 mozjpeg للمنشورات (إنستغرام). الصورة تتقلب
 * قايمة (rotate) وما تتكبّرش (withoutEnlargement).
 */
export async function resizePhoto(original: Buffer, width: ImageWidth, ext: VariantExt): Promise<Uint8Array<ArrayBuffer>> {
  const { default: sharp } = await import('sharp')
  const resized = sharp(original).rotate().resize({ width, withoutEnlargement: true })
  const out =
    ext === 'jpg'
      ? await resized.flatten({ background: '#ffffff' }).jpeg({ quality: 86, mozjpeg: true }).toBuffer()
      : ext === 'avif'
        ? await resized.avif({ quality: 50, effort: 4 }).toBuffer()
        : await resized.webp({ quality: 72, effort: 5, smartSubsample: true }).toBuffer()
  return new Uint8Array(out)
}
