import 'server-only'
import { randomUUID } from 'node:crypto'
import { UPLOAD_RULES, checkUpload, type FileMime, type UploadError, type UploadKind } from '@/lib/files'
import { sb } from '@/lib/supabase'

/**
 * التخزين — «Stockage : documents et images» (§10.1).
 *
 * سلّتان **خاصّتان**: لا رابط عمومي لأيّ ملفّ. المتصفّح يطلب الملفّ من
 * الموقع (app/api/files)، والموقع يفحص الجلسة ثمّ يقرأه بالمفتاح السرّي.
 * والسلّة نفسها تحمل حدّ الحجم وقائمة الأنواع — قفلٌ ثانٍ بعد فحص الشفرة.
 */

const BUCKET: Record<UploadKind, string> = {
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

async function ensureBucket(kind: UploadKind): Promise<void> {
  const id = BUCKET[kind]
  if (ready.has(id)) return
  const rule = UPLOAD_RULES[kind]
  const { error } = await sb().storage.createBucket(id, {
    public: false,
    fileSizeLimit: rule.maxBytes,
    allowedMimeTypes: [...rule.accept],
  })
  if (error && !/exist|duplicate/i.test(error.message)) throw new Error(`storage bucket ${id}: ${error.message}`)
  ready.add(id)
}

/** ملفّ من نموذج، أو null إن لم يُرفَق شيء */
export function fileOf(form: FormData, key: string): File | null {
  const v = form.get(key)
  if (!v || typeof v === 'string') return null
  return v.size > 0 ? v : null
}

export type Stored = { path: string; mime: FileMime; size: number }

/** يفحص الملفّ ثمّ يخزّنه باسم مولَّد. لا يُخزَّن ما لم يمرّ الفحص. */
export async function storeUpload(
  kind: UploadKind,
  file: File | null
): Promise<{ ok: true; file: Stored } | { ok: false; error: UploadError | 'generic' }> {
  if (!file) return { ok: false, error: 'file_missing' }
  // الحجم أوّلاً: ملفّ أكبر من الحدّ لا يُقرأ في الذاكرة
  if (file.size > UPLOAD_RULES[kind].maxBytes) return { ok: false, error: 'file_too_big' }

  const bytes = new Uint8Array(await file.arrayBuffer())
  const checked = checkUpload(kind, bytes.length, bytes.subarray(0, 16))
  if (!checked.ok) return checked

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

export async function removeStored(kind: UploadKind, path: string): Promise<void> {
  const { error } = await sb().storage.from(BUCKET[kind]).remove([path])
  if (error) console.error('storage remove', kind, path, error.message)
}

export async function readStored(kind: UploadKind, path: string): Promise<Blob | null> {
  const { data, error } = await sb().storage.from(BUCKET[kind]).download(path)
  if (error || !data) return null
  return data
}
