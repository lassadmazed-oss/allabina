import 'server-only'
import { randomUUID } from 'node:crypto'
import { after } from 'next/server'
import { resizePhoto } from '@/lib/photo-resize'
import {
  LARGE_MAX_BYTES,
  UPLOAD_RULES,
  XLSX_MIME,
  checkUpload,
  extensionOf,
  isLargeKind,
  sniffMime,
  type FileMime,
  type LargeKind,
  type UploadError,
  type UploadKind,
} from '@/lib/files'
import { IMAGE_WIDTHS, type ImageWidth } from '@/lib/file-image'
import { cleanPhoto } from '@/lib/photo-clean'
import { photoMeta, type PhotoMeta } from '@/lib/photo-meta'
import { sb } from '@/lib/supabase'
import { isPlainXlsx } from '@/lib/xlsx-rows'

/**
 * التخزين — «Stockage : documents et images» (§10.1).
 *
 * سلّتان **خاصّتان**: لا رابط عمومي لأيّ ملفّ. المتصفّح يطلب الملفّ من
 * الموقع (app/api/files)، والموقع يفحص الجلسة ثمّ يقرأه بالمفتاح السرّي.
 * والسلّة نفسها تحمل حدّ الحجم وقائمة الأنواع — قفلٌ ثانٍ بعد فحص الشفرة.
 */

export const BUCKET: Record<UploadKind, string> = {
  photo: 'material-photos',
  document: 'material-docs',
  project: 'project-docs',
  citizen: 'citizen-docs',
  offer: 'offer-photos',
  model: 'model-photos',
  partner: 'partner-photos',
  site: 'site-photos',
  candidature: 'pro-candidatures',
  ad: 'ad-photos',
}

const ready = new Set<string>()

export async function ensureBucket(kind: UploadKind): Promise<void> {
  const id = BUCKET[kind]
  if (ready.has(id)) return
  // وثائق المطلب والمشروع: السلّة تقبل حتّى 50 ميغا (الملفّات الكبار تطلع لها مباشرة من المتصفّح)
  // سلال التصاور تقبل زادة نسخ AVIF اللي يصنعها الخادم (السرعة S2، 10/12/2026). الرفع نفسو يتفحص قبل بـUPLOAD_RULES (بلا AVIF)
  const accept: readonly string[] = RESIZED.includes(kind) ? [...UPLOAD_RULES[kind].accept, ...VARIANT_ONLY_MIMES] : UPLOAD_RULES[kind].accept
  const rule = { accept, maxBytes: isLargeKind(kind) ? LARGE_MAX_BYTES : UPLOAD_RULES[kind].maxBytes }
  const { error } = await sb().storage.createBucket(id, {
    public: false,
    fileSizeLimit: rule.maxBytes,
    allowedMimeTypes: [...rule.accept],
  })
  if (error && !/exist|duplicate/i.test(error.message)) throw new Error(`storage bucket ${id}: ${error.message}`)
  if (error) await widenBucket(id, rule)
  ready.add(id)
}

/**
 * سلّة قديمة أضيق من القاعدة (30/11/2026: Excel و3D، والملفّات الكبار في وثائق المطلب والمشروع): نزيدولها الأنواع
 * الناقصة، ونكبّرو حدّها كان أصغر. ما ننقصو شيء، وتقعد خاصّة.
 */
async function widenBucket(id: string, rule: { maxBytes: number; accept: readonly string[] }): Promise<void> {
  const { data: bucket, error } = await sb().storage.getBucket(id)
  if (error || !bucket) throw new Error(`storage bucket ${id}: ${error?.message ?? 'not found'}`)
  const allowed = (bucket.allowed_mime_types ?? null) as string[] | null
  // بلا قائمة = كلّ الأنواع مقبولة
  const open = allowed === null || allowed.length === 0
  const missing = open ? [] : rule.accept.filter((m) => !allowed.includes(m))
  const limit = bucket.file_size_limit ?? null
  const grow = limit !== null && limit < rule.maxBytes
  if (missing.length === 0 && !grow) return
  const { error: update } = await sb().storage.updateBucket(id, {
    public: bucket.public,
    fileSizeLimit: grow ? rule.maxBytes : (limit ?? undefined),
    allowedMimeTypes: open ? undefined : [...allowed, ...missing],
  })
  if (update) throw new Error(`storage bucket ${id}: ${update.message}`)
}

/** ملفّ من نموذج، أو null إن لم يُرفَق شيء */
export function fileOf(form: FormData, key: string): File | null {
  const v = form.get(key)
  if (!v || typeof v === 'string') return null
  return v.size > 0 ? v : null
}

/** `meta`: صور الحضائر برك — المقاس والمغبّشة من البايتات المخزّنة (lib/photo-meta.ts، السرعة U1) */
export type Stored = { path: string; mime: FileMime; size: number; meta?: PhotoMeta | null }
export type StoreResult = { ok: true; file: Stored } | { ok: false; error: UploadError | 'generic' }

/** النوع من البايتات، مسموح في هالنوع من الوثائق، وExcel بلا ماكرو */
export function verifyBytes(kind: UploadKind, bytes: Uint8Array): FileMime | null {
  const mime = sniffMime(bytes)
  if (!mime || !UPLOAD_RULES[kind].accept.includes(mime)) return null
  if (mime === XLSX_MIME && !isPlainXlsx(Buffer.from(bytes))) return null
  return mime
}

/** يفحص الملفّ ثمّ يخزّنه باسم مولَّد. لا يُخزَّن ما لم يمرّ الفحص. */
export async function storeUpload(
  kind: UploadKind,
  file: File | null
): Promise<{ ok: true; file: Stored } | { ok: false; error: UploadError | 'generic' }> {
  if (!file) return { ok: false, error: 'file_missing' }
  // الحجم أوّلاً: ملفّ أكبر من الحدّ لا يُقرأ في الذاكرة
  if (file.size > UPLOAD_RULES[kind].maxBytes) return { ok: false, error: 'file_too_big' }

  const bytes = new Uint8Array(await file.arrayBuffer())
  const checked = checkUpload(kind, bytes.length, bytes)
  if (!checked.ok) return checked
  // Excel: نفتحو فهرس الأرشيف — بلا ماكرو
  if (checked.mime === XLSX_MIME && !isPlainXlsx(Buffer.from(bytes))) return { ok: false, error: 'file_type' }
  // صور الحضائر: بلا GPS ولا EXIF، وفي 1600 بكسل على الأكثر (lib/photo-clean.ts، السرعة U2)
  const body = kind === 'site' ? await cleanPhoto(bytes, checked.mime) : bytes
  if (!body) return { ok: false, error: 'file_type' }

  try {
    await ensureBucket(kind)
  } catch (e) {
    console.error(e)
    return { ok: false, error: 'generic' }
  }

  const path = `${randomUUID()}.${checked.extension}`
  const { error } = await sb().storage.from(BUCKET[kind]).upload(path, body, {
    contentType: checked.mime,
    upsert: false,
  })
  if (error) {
    console.error('storage upload', kind, error.message)
    return { ok: false, error: 'generic' }
  }
  if (kind === 'site') {
    // U3 (السرعة، 11/12/2026): النسخ اللي تستعملها الصفحات (320/640/960، والمعرض 1280) بـWebP وAVIF تتصنع توّا بعد
    // ما يرجع الجواب (after)، فحتّى زائر ما يخلّص تصغيرة أوّل طلب. كان ما فماش سياق طلب ولّا فشل التصغير: ما يصير شيء —
    // /api/files يعاود يصغّر عند الطلب كيما قبل.
    pregenSiteVariants(path, Buffer.from(body))
    return { ok: true, file: { path, mime: checked.mime, size: body.length, meta: await photoMeta(body) } }
  }
  return { ok: true, file: { path, mime: checked.mime, size: bytes.length } }
}

/** نسخة ملفّ من سلّة لسلّة (بلانات المطلب ← وثائق المشروع)، بنفس الفحص، حتّى للملفّات الكبار */
export async function copyStored(from: UploadKind, path: string, to: LargeKind): Promise<StoreResult> {
  const blob = await readStored(from, path)
  if (!blob) return { ok: false, error: 'file_missing' }
  if (blob.size > LARGE_MAX_BYTES) return { ok: false, error: 'file_too_big' }
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const mime = verifyBytes(to, bytes)
  if (!mime) return { ok: false, error: 'file_type' }
  try {
    await ensureBucket(to)
  } catch (e) {
    console.error(e)
    return { ok: false, error: 'generic' }
  }
  const dest = `${randomUUID()}.${extensionOf(mime)}`
  const { error } = await sb().storage.from(BUCKET[to]).upload(dest, bytes, { contentType: mime, upsert: false })
  if (error) {
    console.error('storage copy', from, to, error.message)
    return { ok: false, error: 'generic' }
  }
  return { ok: true, file: { path: dest, mime, size: bytes.length } }
}

/**
 * النسخ الصغيرة (السرعة، 04/12/2026، «كمّل شوف شنوّة يثقّل»): الـCDN متاع Vercel يتفرّغ مع كلّ نشر، فكلّ صورة
 * بـ?w=… كانت تتعاود تتصغّر (الأصلية تتجاب وsharp يخدم، قرابة نصّ ثانية) — حتّى شعار 1 كيلو. توّا النسخة الصغيرة
 * تتحفظ مرّة في نفس السلّة، حذا الأصلية (`<المسار>.w640.webp`)، والنشر الجاي ياخوها كما هي.
 * الحماية ما تبدّلتش: /api/files يفحص الصفحة والجلسة قبل ما يقرا أيّ نسخة. وكي الصورة تتنحّى، نسخها تتنحّى معاها.
 */
const RESIZED: readonly UploadKind[] = ['photo', 'offer', 'model', 'partner', 'site', 'ad']
// AVIF (السرعة S2، 10/12/2026): قرابة 25–30% أخفّ من WebP لنفس الصورة، للمتصفّحات اللي تقبلو (<picture>)
export type VariantExt = 'webp' | 'jpg' | 'avif'
const VARIANT_EXTS: readonly VariantExt[] = ['webp', 'jpg', 'avif']
const VARIANT_ONLY_MIMES = ['image/avif'] as const
const VARIANT_MIME: Record<VariantExt, string> = { webp: 'image/webp', jpg: 'image/jpeg', avif: 'image/avif' }

export function variantPath(path: string, width: ImageWidth, ext: VariantExt): string {
  return `${path}.w${width}.${ext}`
}

/** العروض اللي تستعملها صفحات «قصص النجاح» (320/640/960) والمعرض (1280)، بـWebP وAVIF — تتصنع عند الرفع (U3) */
const PREGEN_WIDTHS: readonly ImageWidth[] = [320, 640, 960, 1280]
const PREGEN_EXTS: readonly VariantExt[] = ['webp', 'avif']

/**
 * U3 (السرعة، 11/12/2026): نسخ صورة الحضيرة الصغيرة تتصنع عند الرفع، بعد ما يرجع الجواب (after)، بنفس إعدادات
 * /api/files (lib/photo-resize.ts) وبنفس المسار (`<path>.wN.ext`, upsert). وحدة وحدة باش الذاكرة ما تطلعش. كلّ فشل
 * يتسجّل وما يكسّرش الرفع. بلا سياق طلب (كرون مثلاً): نتجاهلو — /api/files يصغّر عند أوّل طلب كيما قبل.
 */
function pregenSiteVariants(path: string, body: Buffer): void {
  try {
    after(async () => {
      for (const width of PREGEN_WIDTHS) {
        for (const ext of PREGEN_EXTS) {
          try {
            await storeVariant('site', path, width, ext, await resizePhoto(body, width, ext))
          } catch (e) {
            console.error('pregen variant', path, width, ext, e)
          }
        }
      }
    })
  } catch {
    // after() خارج سياق طلب: نخلّي التصغير للطلب الأوّل كيما قبل
  }
}

export async function readVariant(kind: UploadKind, path: string, width: ImageWidth, ext: VariantExt): Promise<Blob | null> {
  if (!RESIZED.includes(kind)) return null
  return readStored(kind, variantPath(path, width, ext))
}

export async function storeVariant(kind: UploadKind, path: string, width: ImageWidth, ext: VariantExt, bytes: Uint8Array): Promise<void> {
  if (!RESIZED.includes(kind)) return
  // سلّة قديمة ما تعرفش AVIF: تتوسّع مرّة (ensureBucket ← widenBucket)، وإلّا النسخة تتعاود تتصنع في كلّ طلب
  if (ext === 'avif') {
    try {
      await ensureBucket(kind)
    } catch (e) {
      console.error(e)
      return
    }
  }
  const { error } = await sb()
    .storage.from(BUCKET[kind])
    .upload(variantPath(path, width, ext), bytes, { contentType: VARIANT_MIME[ext], upsert: true })
  if (error) console.error('storage variant', kind, width, ext, error.message)
}

export async function removeStored(kind: UploadKind, path: string): Promise<void> {
  // الأصلية ونسخها الصغيرة الكلّ (اللي ما تصنعتش يتجاهلها التخزين)
  const paths = RESIZED.includes(kind) ? [path, ...IMAGE_WIDTHS.flatMap((w) => VARIANT_EXTS.map((e) => variantPath(path, w, e)))] : [path]
  const { error } = await sb().storage.from(BUCKET[kind]).remove(paths)
  if (error) console.error('storage remove', kind, path, error.message)
}

export async function readStored(kind: UploadKind, path: string): Promise<Blob | null> {
  const { data, error } = await sb().storage.from(BUCKET[kind]).download(path)
  if (error || !data) return null
  return data
}
