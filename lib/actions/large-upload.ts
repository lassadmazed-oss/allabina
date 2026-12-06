'use server'

import { requireSession } from '@/lib/auth'
import { declaredMime, isLargeKind, type FileMime } from '@/lib/files'
import { keyHash, takeFormSlot } from '@/lib/form-limits'
import { toLocale } from '@/lib/i18n'
import { prepareLargeUpload } from '@/lib/large-files'

/**
 * الملفّات الكبار (30/11/2026، سيف: «كمّل الملفّات الكبار»): عنوان رفع موقّع لوثيقة فوق 4 ميغا.
 * - وثائق المطلب: الحريف صاحب الملفّ، ولّا عضو فريق.
 * - وثائق المشروع: عضو فريق، ولّا شريك (المعماري يبعث خدمتو).
 * الملفّ يطلع لـ«pending/» وما يتحسبش: العملية اللي تسجّلو (وثيقة المطلب، وثيقة المشروع، البلان، خدمة المعماري)
 * تفحص الصلاحية على المطلب ولّا المشروع بعينو، والملفّ من بايتاتو، قبل ما ينتقل لاسمو (lib/storage.ts).
 */
export async function prepareLargeUploadAction(
  form: FormData
): Promise<{ ok: true; url: string; path: string; apikey?: string } | { ok: false; error: string }> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSession(locale)
  const kind = String(form.get('kind') ?? '')
  if (!isLargeKind(kind)) return { ok: false, error: 'file_type' }
  const allowed = kind === 'citizen' ? Boolean(session.citizenId) || session.kind === 'staff' : session.kind === 'staff' || Boolean(session.supplierId)
  if (!allowed) return { ok: false, error: 'forbidden' }
  const slot = await takeFormSlot('large_upload', keyHash(`upload:${session.userId}`))
  if (slot !== 'ok') return { ok: false, error: slot === 'busy' ? 'form_busy' : 'form_too_many' }

  const mime: FileMime | null = declaredMime(kind, String(form.get('name') ?? ''), String(form.get('mime') ?? ''))
  if (!mime) return { ok: false, error: 'file_type' }
  const size = Number(form.get('size'))

  const prepared = await prepareLargeUpload(kind, mime, size)
  if ('error' in prepared) return { ok: false, error: prepared.error }
  // المفتاح العمومي (publishable، معمول باش يتعطى للمتصفّح): خدمة التخزين تطلبو مع العنوان الموقّع
  return { ok: true, url: prepared.url, path: prepared.path, apikey: process.env.SUPABASE_PUBLISHABLE_KEY ?? undefined }
}
