import 'server-only'
import { randomUUID } from 'node:crypto'
import { LARGE_KINDS, LARGE_MAX_BYTES, UPLOAD_RULES, extensionOf, isLargeKind, mimeOfPendingPath, stalePendingNames, titleFromFilename, type FileMime, type LargeKind, type UploadError, type UploadKind } from '@/lib/files'
import { BUCKET, ensureBucket, fileOf, storeUpload, verifyBytes, type StoreResult, type Stored } from '@/lib/storage'
import { sb } from '@/lib/supabase'

/**
 * الوثائق الكبار (30/11/2026، سيف: «كمّل الملفّات الكبار»): بلان 3D، ميتري Excel، PDF مسكاني — فوق حدّ الطلب على
 * الاستضافة (حوالي 4,5 ميغا في الطلب وفي الجواب). كيما فيديو القصّة (lib/site-video.ts)، الاستثناء الثاني للروابط
 * الموقّعة، وهنا وحدو:
 * - الرفع: عنوان رفع موقّع لملفّ واحد جديد تحت «pending/» باسم عشوائي؛ ما يتحسبش حتّى العملية تفحصو وتنقلو.
 * - التحميل: بعد نفس فحص الجلسة في app/api/files، رابط موقّع قصير (خمس دقايق) للملفّ فوق 4 ميغا برك.
 */

/**
 * الملفّات الكبار، المرحلة 1 (30/11/2026): عنوان رفع موقّع لملفّ واحد تحت «pending/» باسم عشوائي. المتصفّح يبعث الملفّ
 * مباشرة للتخزين (الاستضافة ما تهزّش أكثر من 4,5 ميغا في الطلب)، والملفّ ما يتحسبش حتّى يتسجّل (المرحلة 2).
 */
export async function prepareLargeUpload(kind: LargeKind, mime: FileMime, size: number): Promise<{ path: string; url: string } | { error: UploadError | 'generic' }> {
  if (!UPLOAD_RULES[kind].accept.includes(mime)) return { error: 'file_type' }
  if (!(size > 0)) return { error: 'file_missing' }
  if (size > LARGE_MAX_BYTES) return { error: 'file_too_big' }
  try {
    await ensureBucket(kind)
  } catch (e) {
    console.error(e)
    return { error: 'generic' }
  }
  const path = `pending/${randomUUID()}.${extensionOf(mime)}`
  const { data, error } = await sb().storage.from(BUCKET[kind]).createSignedUploadUrl(path)
  if (error || !data) {
    console.error('large upload url', kind, error?.message)
    return { error: 'generic' }
  }
  return { path, url: data.signedUrl }
}

/** أوّل بايتات ملفّ في التخزين، بلا ما يتقرا الكلّ (طلب «Range» على رابط موقّع قصير) */
async function headOf(kind: UploadKind, path: string, count: number): Promise<Uint8Array> {
  const { data } = await sb().storage.from(BUCKET[kind]).createSignedUrl(path, 60)
  if (!data) return new Uint8Array()
  const res = await fetch(data.signedUrl, { headers: { Range: `bytes=0-${count - 1}` }, cache: 'no-store' })
  if (!res.ok) return new Uint8Array()
  return new Uint8Array(await res.arrayBuffer()).subarray(0, count)
}

/**
 * الملفّات الكبار، المرحلة 2: الملفّ اللي طلع موجود؟ حجمو تحت 50 ميغا؟ نوعو من بايتاتو هو اللي تعلن (وExcel بلا
 * ماكرو: الأرشيف الكامل يتقرا)؟ ثمّ يتنقل من «pending/» لاسمو — مرّة وحدة. أيّ غلطة: يتفسخ.
 */
export async function claimLargeUpload(kind: LargeKind, path: string): Promise<StoreResult> {
  const declared = mimeOfPendingPath(path)
  if (!declared) return { ok: false, error: 'file_missing' }
  const store = sb().storage.from(BUCKET[kind])
  const drop = async () => {
    await store.remove([path])
  }
  const { data: info } = await store.info(path)
  const size = Number((info as { size?: number } | null)?.size ?? 0)
  if (!info || !(size > 0)) {
    if (info) await drop()
    return { ok: false, error: 'file_missing' }
  }
  if (size > LARGE_MAX_BYTES) {
    await drop()
    return { ok: false, error: 'file_too_big' }
  }
  let bytes = await headOf(kind, path, 16)
  // أرشيف (Excel): فهرسو في آخر الملفّ — يتقرا كامل
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const { data: blob } = await store.download(path)
    bytes = blob ? new Uint8Array(await blob.arrayBuffer()) : new Uint8Array()
  }
  const mime = verifyBytes(kind, bytes)
  if (!mime || mime !== declared) {
    await drop()
    return { ok: false, error: 'file_type' }
  }
  const final = `${randomUUID()}.${extensionOf(mime)}`
  const { error } = await store.move(path, final)
  if (error) {
    console.error('large upload move', kind, error.message)
    await drop()
    return { ok: false, error: 'generic' }
  }
  return { ok: true, file: { path: final, mime, size } }
}

/**
 * تنظيف «pending/» (أوديت 06/12/2026): الملفّ اللي طلع بالرابط الموقّع وما تسجّلش (الفورم ما تبعثتش، الحريف سكّر
 * الصفحة…) يقعد في التخزين للأبد، وSupabase يتخلّص عليه. الـcron اليومي (app/api/cron/emails) يفسخ اللي فات عليه
 * نهار. 1000 في السلّة في المرّة، 100 في كلّ طلب فسخ.
 */
export async function sweepPendingUploads(now = new Date()): Promise<{ removed: number }> {
  let removed = 0
  for (const kind of LARGE_KINDS) {
    const store = sb().storage.from(BUCKET[kind])
    const { data, error } = await store.list('pending', { limit: 1000, sortBy: { column: 'created_at', order: 'asc' } })
    if (error || !data) {
      if (error && !/not found/i.test(error.message)) console.error('pending sweep list', kind, error.message)
      continue
    }
    const stale = stalePendingNames(data, now).map((name) => `pending/${name}`)
    for (let i = 0; i < stale.length; i += 100) {
      const batch = stale.slice(i, i + 100)
      const { error: removeError } = await store.remove(batch)
      if (removeError) console.error('pending sweep remove', kind, removeError.message)
      else removed += batch.length
    }
  }
  return { removed }
}

/**
 * الملفّ من النموذج: صغير ← يتفحص ويتخزّن هنا (storeUpload)؛ كبير ← طلع قبل مباشرة للتخزين، والنموذج يجيب
 * «large_path» و«large_name» (components/LargeFileInput.tsx). يرجّع زادة اسم الملفّ للعنوان.
 */
export async function storeFormFile(
  kind: UploadKind,
  form: FormData,
  key: string
): Promise<{ ok: false; error: UploadError | 'generic' } | { ok: true; file: Stored; name: string }> {
  const large = form.get('large_path')
  if (typeof large === 'string' && large !== '' && isLargeKind(kind)) {
    const claimed = await claimLargeUpload(kind, large)
    if (!claimed.ok) return claimed
    const name = form.get('large_name')
    return { ok: true, file: claimed.file, name: titleFromFilename(typeof name === 'string' ? name : '') }
  }
  const file = fileOf(form, key)
  const stored = await storeUpload(kind, file)
  if (!stored.ok) return stored
  return { ok: true, file: stored.file, name: titleFromFilename(file?.name ?? '') }
}

/**
 * رابط موقّع قصير لملفّ كبير (الاستضافة ما تعدّيش جواب فوق 4,5 ميغا): بعد نفس فحص الجلسة في app/api/files.
 * Excel و3D يتهبّطو باسمهم؛ الـPDF والصورة يتحلّو.
 */
export async function signedFileUrl(kind: UploadKind, path: string, download: string | null): Promise<string | null> {
  const { data } = await sb()
    .storage.from(BUCKET[kind])
    .createSignedUrl(path, 300, download ? { download } : undefined)
  return data?.signedUrl ?? null
}
