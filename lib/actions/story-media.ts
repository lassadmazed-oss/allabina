'use server'

import { revalidatePublic } from '@/lib/revalidate'
import { audit } from '@/lib/audit'
import { requireStaff, type Session } from '@/lib/auth'
import { isUuid, opt, str } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { getPhases, getStoryAccess } from '@/lib/site-queries'
import { checkUploadedVideo, prepareVideoUpload, removeVideo } from '@/lib/site-video'
import { PHOTOS_PER_UPLOAD, tunisToday, type StoryAccess } from '@/lib/sites'
import { recordSitePhoto } from '@/lib/photo-meta'
import { removeStored, storeUpload } from '@/lib/storage'
import { VIDEO_MAX_BYTES, isSpeaker, isVideoPath, ratingOf, videoMime } from '@/lib/story-media'
import { sb } from '@/lib/supabase'
import { notifyStoryMedia } from '@/lib/notify-user'

/**
 * قصّة النجاح: تصاور بالكاميرا ولّا من التليفون، وفيديو لقاء — صاحب المشروع (24/11/2026): «صور القصّة … ما عندوش لا
 * تحمل صور ولا عنده الكاميرا … ينجّم يصوّر فيديو، في لقاء مع مول المحلّ ولّا في لقاء مع الحريف يحكي فيه القصّة متاعو
 * … في كلّ طور … والساتيسفاكسيون متاعو».
 *
 * المونتاج والنشر (25/11/2026، «ما هوش هو اللي يهبطها لريل … الإدارة هي اللي تنظمهم»): كلّ ما يتزاد من هنا يمشي
 * للخام (in_story = false)، بطورو. مسؤول النشر والمونتاج (media.publish) وحدو يختار للقصّة. اللي يصوّر يبعث في أيّ
 * وقت، حتّى بعد ما القصّة تتنشر — الخام ما يبدّل حتّى شيء في المنشور. العمليات ترجّع نتيجة (الواجهة تبعث رفعة رفعة،
 * والفيديو على مرحلتين) — ما تحوّلش.
 */

type Result = { ok: boolean; error?: string }

/**
 * المدخل: يصوّر لقصّة هذي الحضيرة — مكلَّف بيها، ولّا عندو «يحضّر قصّة النجاح» في حضيرة يدخلها، ولّا مسؤول النشر.
 * القصّة مهمّة وحدها (25/11/2026): التكليف هو الباب، موش فريق الأشغال.
 */
async function storyGate(session: Session, projectId: string): Promise<{ access: StoryAccess } | { error: string }> {
  if (!isUuid(projectId)) return { error: 'not_found' }
  const access = await getStoryAccess(session, projectId)
  if (!access?.prepare) return { error: 'forbidden' }
  return { access }
}

/** الطور: واحد من أطوار الحضيرة، ولّا بلا طور */
async function phaseOf(form: FormData): Promise<string | null | false> {
  const code = str(form, 'phase')
  if (!code) return null
  const phases = await getPhases()
  return phases.some((p) => p.code === code) ? code : false
}

const touch = (locale: string, projectId: string) => {
  revalidatePublic(`/${locale}/admin/chantiers/${projectId}/histoire`)
  revalidatePublic(`/${locale}/realisations`, 'layout')
  revalidatePublic(`/${locale}/admin/montage`, 'layout')
}

/** تصاور للقصّة (كاميرا ولّا من التليفون): مصغّرة في المتصفّح، والخادم يفحص كلّ وحدة كأيّ ملفّ */
export async function uploadStoryPhotosAction(form: FormData): Promise<Result> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.work')
  const projectId = str(form, 'project_id')
  const gate = await storyGate(session, projectId)
  if ('error' in gate) return { ok: false, error: gate.error }
  const phase = await phaseOf(form)
  if (phase === false) return { ok: false, error: 'not_found' }

  const files = form.getAll('photos').filter((v): v is File => typeof v !== 'string' && v.size > 0)
  if (files.length === 0) return { ok: false, error: 'file_missing' }
  if (files.length > PHOTOS_PER_UPLOAD) return { ok: false, error: 'too_many_files' }

  const caption = opt(form, 'caption')?.slice(0, 160) ?? null
  for (const file of files) {
    const stored = await storeUpload('site', file)
    if (!stored.ok) return { ok: false, error: stored.error }
    const { error } = await sb().from('site_media').insert({
      project_id: projectId,
      phase_code: phase,
      kind: 'photo',
      storage_path: stored.file.path,
      mime: stored.file.mime,
      size_bytes: stored.file.size,
      caption,
      taken_on: tunisToday(),
      in_story: false,
      uploaded_by: session.userId,
    })
    if (error) {
      await removeStored('site', stored.file.path)
      return { ok: false, error: 'generic' }
    }
    // مقاسها ومغبّشتها (السرعة U1، lib/photo-meta.ts): بعد الإضافة وبلا ما يطيّح الرفع
    await recordSitePhoto(stored.file.path, stored.file.meta)
  }
  // مسؤول المونتاج والنشر يعرف (إشعارات الدفعة الخامسة، 28/11/2026)
  await notifyStoryMedia(projectId, session.userId)
  touch(locale, projectId)
  return { ok: true }
}

/** الفيديو، المرحلة 1: عنوان رفع موقّع لملفّ واحد — المتصفّح يبعث الفيديو مباشرة للتخزين */
export async function prepareStoryVideoAction(form: FormData): Promise<Result & { url?: string; path?: string; apikey?: string }> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.work')
  const gate = await storyGate(session, str(form, 'project_id'))
  if ('error' in gate) return { ok: false, error: gate.error }

  const mime = videoMime(str(form, 'mime'))
  if (!mime) return { ok: false, error: 'video_type' }
  const size = Number(str(form, 'size'))
  if (!(size > 0)) return { ok: false, error: 'file_missing' }
  if (size > VIDEO_MAX_BYTES) return { ok: false, error: 'video_too_big' }

  const prepared = await prepareVideoUpload(mime)
  if (!prepared) return { ok: false, error: 'generic' }
  // المفتاح العمومي (publishable، معمول باش يتعطى للمتصفّح): خدمة التخزين تطلبو مع العنوان الموقّع
  return { ok: true, url: prepared.url, path: prepared.path, apikey: process.env.SUPABASE_PUBLISHABLE_KEY ?? undefined }
}

/**
 * الفيديو، المرحلة 2: بعد الرفع. الملفّ يتفحص (موجود، حجمو، فيديو من بايتاتو) ثمّ يتسجّل في القصّة بطورو، شكون
 * يحكي، ورضا الحريف. أيّ غلطة: الملفّ يتفسخ — لا ملفّ يتيم في التخزين.
 */
export async function saveStoryVideoAction(form: FormData): Promise<Result> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'sites.work')
  const projectId = str(form, 'project_id')
  const path = str(form, 'path')
  if (!isVideoPath(path)) return { ok: false, error: 'not_found' }

  const gate = await storyGate(session, projectId)
  if ('error' in gate) {
    await removeVideo(path)
    return { ok: false, error: gate.error }
  }
  const phase = await phaseOf(form)
  const speaker = str(form, 'speaker')
  if (phase === false || !isSpeaker(speaker)) {
    await removeVideo(path)
    return { ok: false, error: phase === false ? 'not_found' : 'speaker_required' }
  }

  const file = await checkUploadedVideo(path)
  if (!file.ok) return { ok: false, error: 'video_type' }

  const rating = ratingOf(speaker, str(form, 'rating'))
  const { data: row, error } = await sb()
    .from('site_media')
    .insert({
      project_id: projectId,
      phase_code: phase,
      kind: 'video',
      storage_path: path,
      mime: file.mime,
      size_bytes: file.size,
      speaker,
      rating,
      caption: opt(form, 'caption')?.slice(0, 160) ?? null,
      taken_on: tunisToday(),
      in_story: false,
      uploaded_by: session.userId,
    })
    .select('id')
    .single()
  if (error || !row) {
    await removeVideo(path)
    return { ok: false, error: 'generic' }
  }

  await audit(session, 'story.video', 'site_media', row.id as string, { after: { project_id: projectId, phase, speaker, rating, size: file.size } })
  await notifyStoryMedia(projectId, session.userId)
  touch(locale, projectId)
  return { ok: true }
}
