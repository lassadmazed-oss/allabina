import 'server-only'
import { randomUUID } from 'node:crypto'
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
  const rule = { accept: UPLOAD_RULES[kind].accept, maxBytes: isLargeKind(kind) ? LARGE_MAX_BYTES : UPLOAD_RULES[kind].maxBytes }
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
async function widenBucket(id: string, rule: { maxBytes: number; accept: readonly FileMime[] }): Promise<void> {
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

export type Stored = { path: string; mime: FileMime; size: number }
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

  try {
    await ensureBucket(kind)
  } catch (e) {
    console.error(e)
    return { ok: false, error: 'generic' }
  }

  const path = `${randomUUID()}.${checked.extension}`
  const { error } = await sb().storage.from(BUCKET[kind]).upload(path, bytes, {
    contentType: checked.mime,
    upsert: false,
  })
  if (error) {
    console.error('storage upload', kind, error.message)
    return { ok: false, error: 'generic' }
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

export async function removeStored(kind: UploadKind, path: string): Promise<void> {
  const { error } = await sb().storage.from(BUCKET[kind]).remove([path])
  if (error) console.error('storage remove', kind, path, error.message)
}

export async function readStored(kind: UploadKind, path: string): Promise<Blob | null> {
  const { data, error } = await sb().storage.from(BUCKET[kind]).download(path)
  if (error || !data) return null
  return data
}
