'use server'

import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { requireCitizen, requireStaff } from '@/lib/auth'
import { isUuid, str } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { checkUploadedVideo, prepareVideoUpload, removeVideo } from '@/lib/site-video'
import { VIDEO_MAX_BYTES, isVideoPath, videoMime } from '@/lib/story-media'
import { sb } from '@/lib/supabase'

/**
 * المرحلة 1 — رابط رفع موقّع لفيديو تجربة الحريف (يُصغَّر في المتصفّح قبل الرفع).
 */
export async function prepareIqtirahiVideoAction(form: FormData): Promise<{ ok: boolean; error?: string; url?: string; path?: string; apikey?: string }> {
  const locale = toLocale(form.get('locale'))
  await requireCitizen(locale)
  const mime = videoMime(str(form, 'mime'))
  if (!mime) return { ok: false, error: 'video_type' }
  const size = Number(str(form, 'size'))
  if (!(size > 0)) return { ok: false, error: 'file_missing' }
  if (size > VIDEO_MAX_BYTES) return { ok: false, error: 'video_too_big' }

  const prepared = await prepareVideoUpload(mime)
  if (!prepared) return { ok: false, error: 'generic' }
  return { ok: true, url: prepared.url, path: prepared.path, apikey: process.env.SUPABASE_PUBLISHABLE_KEY ?? undefined }
}

/**
 * حفظ تقييم الحريف («اقتراحي وتجربتي»): النجوم (1..5)، الملاحظة، وفيديو التجربة إن وُجد.
 */
export async function submitIqtirahiAction(form: FormData): Promise<{ ok: boolean; error?: string }> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  const rating = Math.round(Number(str(form, 'rating')))
  if (!(rating >= 1 && rating <= 5)) return { ok: false, error: 'invalid' }

  const message = str(form, 'message').slice(0, 1200)
  const allowSocial = str(form, 'allow_social') !== '0'
  const rawPath = str(form, 'video_path')

  let videoPath: string | null = null
  let videoMimeType: string | null = null
  let videoSize: number | null = null

  if (rawPath) {
    if (!isVideoPath(rawPath)) return { ok: false, error: 'video_type' }
    const checked = await checkUploadedVideo(rawPath)
    if (!checked.ok) return { ok: false, error: 'video_type' }
    videoPath = rawPath
    videoMimeType = checked.mime
    videoSize = checked.size
  }

  if (!message && !videoPath && rating < 1) return { ok: false, error: 'invalid' }

  const initialStatus = videoPath && allowSocial ? 'montage' : 'new'
  const { error } = await sb().from('citizen_feedback').insert({
    citizen_id: session.citizenId,
    rating,
    message,
    video_path: videoPath,
    video_mime: videoMimeType,
    video_size: videoSize,
    allow_social: allowSocial,
    status: initialStatus,
  })
  if (error) {
    if (videoPath) await removeVideo(videoPath)
    console.error('submitIqtirahiAction', error.message)
    return { ok: false, error: 'generic' }
  }

  revalidatePath(`/${locale}/citoyen`)
  revalidatePath(`/${locale}/admin/montage`)
  return { ok: true }
}

/**
 * تحديث حالة شهادة الحريف من شاشة المونتاج (للمونتاج · تمّ النشر · أرشفة).
 */
export async function updateIqtirahiStatusAction(form: FormData) {
  const locale = toLocale(form.get('locale'))
  await requireStaff(locale, 'media.publish')
  const id = str(form, 'id')
  const status = str(form, 'status')
  if (!isUuid(id) || !['new', 'montage', 'published', 'archived'].includes(status)) {
    redirect(`/${locale}/admin/montage?err=invalid`)
  }
  await sb().from('citizen_feedback').update({ status }).eq('id', id)
  revalidatePath(`/${locale}/admin/montage`)
  redirect(`/${locale}/admin/montage?ok=saved`)
}
