'use server'

import { revalidatePublic } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { isUuid, opt, str, withFlash } from '@/lib/form'
import { toLocale, type Locale } from '@/lib/i18n'
import { isNetwork, postUrlOk } from '@/lib/montage'
import { getStory } from '@/lib/site-queries'
import { checkUploadedVideo, prepareVideoUpload, removeVideo } from '@/lib/site-video'
import { tunisToday } from '@/lib/sites'
import { VIDEO_MAX_BYTES, isVideoPath, videoMime } from '@/lib/story-media'
import { sb } from '@/lib/supabase'

/**
 * المونتاج والنشر — صاحب المشروع (25/11/2026): «الإدارة مش تعين واحد دونك ينظم وتصور ويريقلهم والزايدة ينحيها …
 * ما فما حتى واحد ينشر … إلا اللي مش نعطيوه البوبليكاسيون يثبت فيها ويمنتجها ويخرجها فيديو واضح ومزيان».
 *
 * كلّ عملية هنا لمسؤول النشر والمونتاج (media.publish) وحدو، في الحضائر الكلّ: ينحّي ولّا يرجّع، يطلّع الفيديو
 * النهائي، ويسجّل روابط المنشورات. الاختيار للقصّة ونشرها في lib/actions/sites.ts (نفس العلامة).
 */

type Result = { ok: boolean; error?: string }

const montagePage = (locale: Locale, projectId: string): string => `/${locale}/admin/montage/${projectId}`

async function projectExists(projectId: string): Promise<boolean> {
  if (!isUuid(projectId)) return false
  const { data } = await sb().from('projects').select('id').eq('id', projectId).maybeSingle()
  return Boolean(data)
}

function touch(locale: Locale, projectId: string, slug?: string | null): void {
  revalidatePublic(`/${locale}/admin/montage`)
  revalidatePublic(montagePage(locale, projectId))
  revalidatePublic(`/${locale}/admin/chantiers/${projectId}/histoire`)
  if (slug) revalidatePublic(`/${locale}/realisations/${slug}`)
}

/** «والزايدة ينحيها»: تتخبّى من الخام وتخرج من القصّة، وما تتفسخش — وترجع بضغطة */
export async function discardMediaAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'media.publish')
  const projectId = str(form, 'project_id')
  if (!(await projectExists(projectId))) redirect(withFlash(`/${locale}/admin/montage`, 'err', 'not_found'))
  const page = montagePage(locale, projectId)
  const id = str(form, 'media_id')
  if (!isUuid(id)) redirect(withFlash(page, 'err', 'not_found'))
  const discard = str(form, 'to') !== 'restore'

  const { data: changed, error } = await sb()
    .from('site_media')
    .update(discard ? { discarded_at: new Date().toISOString(), discarded_by: actor.userId, in_story: false } : { discarded_at: null, discarded_by: null })
    .eq('id', id)
    .eq('project_id', projectId)
    .eq('is_final', false)
    .select('id')
  if (error) redirect(withFlash(page, 'err', 'generic'))
  if (!changed || changed.length === 0) redirect(withFlash(page, 'err', 'not_found'))

  await audit(actor, discard ? 'media.discard' : 'media.restore', 'site_media', id, { after: { project_id: projectId } })
  const story = await getStory(projectId)
  touch(locale, projectId, story?.status === 'published' ? story.slug : null)
  redirect(`${withFlash(page, 'ok', discard ? 'media_discarded' : 'media_restored')}#m-${id}`)
}

/** الفيديو النهائي، المرحلة 1: عنوان رفع موقّع لملفّ واحد — المتصفّح يبعثو مباشرة للتخزين (كيما فيديو القصّة) */
export async function prepareFinalVideoAction(form: FormData): Promise<Result & { url?: string; path?: string; apikey?: string }> {
  const locale = toLocale(form.get('locale'))
  await requireStaff(locale, 'media.publish')
  if (!(await projectExists(str(form, 'project_id')))) return { ok: false, error: 'not_found' }

  const mime = videoMime(str(form, 'mime'))
  if (!mime) return { ok: false, error: 'video_type' }
  const size = Number(str(form, 'size'))
  if (!(size > 0)) return { ok: false, error: 'file_missing' }
  if (size > VIDEO_MAX_BYTES) return { ok: false, error: 'video_too_big' }

  const prepared = await prepareVideoUpload(mime)
  if (!prepared) return { ok: false, error: 'generic' }
  return { ok: true, url: prepared.url, path: prepared.path, apikey: process.env.SUPABASE_PUBLISHABLE_KEY ?? undefined }
}

/** الفيديو النهائي، المرحلة 2: يتفحص (موجود، حجمو، فيديو من بايتاتو) ثمّ يتسجّل. أيّ غلطة: الملفّ يتفسخ */
export async function saveFinalVideoAction(form: FormData): Promise<Result> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'media.publish')
  const projectId = str(form, 'project_id')
  const path = str(form, 'path')
  if (!isVideoPath(path)) return { ok: false, error: 'not_found' }
  if (!(await projectExists(projectId))) {
    await removeVideo(path)
    return { ok: false, error: 'not_found' }
  }

  const file = await checkUploadedVideo(path)
  if (!file.ok) return { ok: false, error: 'video_type' }

  const { data: row, error } = await sb()
    .from('site_media')
    .insert({
      project_id: projectId,
      kind: 'video',
      storage_path: path,
      mime: file.mime,
      size_bytes: file.size,
      caption: opt(form, 'caption')?.slice(0, 2000) ?? null,
      taken_on: tunisToday(),
      in_story: false,
      is_final: true,
      uploaded_by: actor.userId,
    })
    .select('id')
    .single()
  if (error || !row) {
    await removeVideo(path)
    return { ok: false, error: 'generic' }
  }

  await audit(actor, 'media.final', 'site_media', row.id as string, { after: { project_id: projectId, size: file.size } })
  touch(locale, projectId)
  return { ok: true }
}

/** «على الفيسبوك وعلى الانستغرام وعلى التيك توك»: رابط المنشور، شكون، ووقتاش — لفيديو نهائي متاع هذا المشروع */
export async function savePostAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'media.publish')
  const projectId = str(form, 'project_id')
  if (!(await projectExists(projectId))) redirect(withFlash(`/${locale}/admin/montage`, 'err', 'not_found'))
  const page = montagePage(locale, projectId)
  const id = str(form, 'media_id')
  const network = str(form, 'network')
  const url = str(form, 'url')
  if (!isUuid(id) || !isNetwork(network)) redirect(withFlash(page, 'err', 'not_found'))
  if (!postUrlOk(network, url)) redirect(`${withFlash(page, 'err', 'post_url')}#m-${id}`)

  const { data: media } = await sb().from('site_media').select('id').eq('id', id).eq('project_id', projectId).eq('is_final', true).maybeSingle()
  if (!media) redirect(withFlash(page, 'err', 'not_found'))
  const { error } = await sb()
    .from('media_posts')
    .upsert({ media_id: id, network, url, posted_by: actor.userId, posted_at: new Date().toISOString() }, { onConflict: 'media_id,network' })
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, 'media.post', 'site_media', id, { after: { network, url } })
  touch(locale, projectId)
  redirect(`${withFlash(page, 'ok', 'post_saved')}#m-${id}`)
}

/** رابط حُطّ غلط: ينحّى */
export async function removePostAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'media.publish')
  const projectId = str(form, 'project_id')
  if (!(await projectExists(projectId))) redirect(withFlash(`/${locale}/admin/montage`, 'err', 'not_found'))
  const page = montagePage(locale, projectId)
  const id = str(form, 'media_id')
  const network = str(form, 'network')
  if (!isUuid(id) || !isNetwork(network)) redirect(withFlash(page, 'err', 'not_found'))

  const { data: media } = await sb().from('site_media').select('id').eq('id', id).eq('project_id', projectId).eq('is_final', true).maybeSingle()
  if (!media) redirect(withFlash(page, 'err', 'not_found'))
  const { error } = await sb().from('media_posts').delete().eq('media_id', id).eq('network', network)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, 'media.unpost', 'site_media', id, { after: { network } })
  touch(locale, projectId)
  redirect(`${withFlash(page, 'ok', 'post_removed')}#m-${id}`)
}
