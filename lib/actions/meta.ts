'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff, type Session } from '@/lib/auth'
import { isUuid, str, withFlash } from '@/lib/form'
import { toLocale, type Locale } from '@/lib/i18n'
import { createInstagramReel, getMetaConnection, instagramContainerStatus, postFacebookVideo, publishInstagramContainer } from '@/lib/meta'
import { containerState, facebookVideoUrl, instagramAccepts } from '@/lib/meta-core'
import { revalidatePath } from '@/lib/revalidate'
import { videoLinks } from '@/lib/site-video'
import { sb } from '@/lib/supabase'

/**
 * النشر المباشر على فيسبوك وإنستغرام (25/11/2026، «i want a full link»): لمسؤول النشر والمونتاج وحدو، لفيديو نهائي
 * متاع المشروع. Meta تجيب الفيديو من رابط موقّع قصير الأجل (الخادم برك يعرفو)، والرابط متاع المنشور يتسجّل وحدو في
 * media_posts. إنستغرام يحضّر الفيديو قبل ما ينشر: كان ما كمّلش في نصف دقيقة، يقعد «يتحضّر» و«كمّل النشر» يكمّلو.
 */

const montagePage = (locale: Locale, projectId: string): string => `/${locale}/admin/montage/${projectId}`

type Final = { id: string; storage_path: string; mime: string | null; caption: string | null }

/** الفيديو النهائي متاع هذا المشروع، ورابطو الموقّع (بعد فحص الهويّة في العملية) */
async function finalOf(form: FormData, locale: Locale): Promise<{ projectId: string; page: string; media: Final; link: string }> {
  const projectId = str(form, 'project_id')
  const id = str(form, 'media_id')
  if (!isUuid(projectId) || !isUuid(id)) redirect(withFlash(`/${locale}/admin/montage`, 'err', 'not_found'))
  const page = montagePage(locale, projectId)
  const { data } = await sb().from('site_media').select('id, storage_path, mime, caption').eq('id', id).eq('project_id', projectId).eq('is_final', true).maybeSingle()
  const media = data as Final | null
  if (!media?.storage_path) redirect(withFlash(page, 'err', 'not_found'))
  const link = (await videoLinks([media.storage_path])).get(media.storage_path)
  if (!link) redirect(withFlash(page, 'err', 'generic'))
  return { projectId, page, media, link }
}

async function alreadyPosted(mediaId: string, network: 'facebook' | 'instagram'): Promise<boolean> {
  const { data } = await sb().from('media_posts').select('media_id').eq('media_id', mediaId).eq('network', network).maybeSingle()
  return Boolean(data)
}

function touch(locale: Locale, projectId: string): void {
  revalidatePath(montagePage(locale, projectId))
  revalidatePath(`/${locale}/admin/montage`)
}

/** «انشر مباشرة» على صفحة فيسبوك */
export async function publishFacebookAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'media.publish')
  const { projectId, page, media, link } = await finalOf(form, locale)
  const back = `#m-${media.id}`
  if (!(await getMetaConnection())) redirect(`${withFlash(page, 'err', 'meta_not_connected')}${back}`)
  if (await alreadyPosted(media.id, 'facebook')) redirect(`${withFlash(page, 'err', 'meta_already')}${back}`)

  const posted = await postFacebookVideo(link, media.caption ?? '')
  if (!posted.ok) {
    console.error('meta facebook', posted.error)
    redirect(`${withFlash(page, 'err', 'meta_failed')}${back}`)
  }
  const { error } = await sb().from('media_posts').insert({
    media_id: media.id,
    network: 'facebook',
    url: facebookVideoUrl(posted.data.id),
    external_id: posted.data.id,
    via_api: true,
    status: 'done',
    posted_by: actor.userId,
  })
  if (error) console.error('meta facebook save', error.message)
  await audit(actor, 'media.post_api', 'site_media', media.id, { after: { network: 'facebook', id: posted.data.id } })
  touch(locale, projectId)
  redirect(`${withFlash(page, 'ok', 'meta_posted')}${back}`)
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** ينشر حاوية جاهزة ويسجّل الرابط (من «انشر» ولّا من «كمّل النشر») */
async function publishReady(actor: Session, mediaId: string, containerId: string): Promise<boolean> {
  const published = await publishInstagramContainer(containerId)
  if (!published.ok) {
    console.error('meta instagram publish', published.error)
    return false
  }
  const url = published.data.permalink ?? 'https://www.instagram.com/'
  const { error } = await sb()
    .from('media_posts')
    .upsert({ media_id: mediaId, network: 'instagram', url, external_id: published.data.id, via_api: true, status: 'done', posted_by: actor.userId, posted_at: new Date().toISOString() }, { onConflict: 'media_id,network' })
  if (error) console.error('meta instagram save', error.message)
  await audit(actor, 'media.post_api', 'site_media', mediaId, { after: { network: 'instagram', id: published.data.id } })
  return true
}

/** «انشر مباشرة» على إنستغرام (Reel): حاوية، نستنّاو تتحضّر شويّة، ثمّ ننشرو — ولّا تقعد «تتحضّر» */
export async function publishInstagramAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'media.publish')
  const { projectId, page, media, link } = await finalOf(form, locale)
  const back = `#m-${media.id}`
  const connection = await getMetaConnection()
  if (!connection?.igUserId) redirect(`${withFlash(page, 'err', 'meta_not_connected')}${back}`)
  if (!instagramAccepts(media.mime)) redirect(`${withFlash(page, 'err', 'meta_ig_format')}${back}`)
  if (await alreadyPosted(media.id, 'instagram')) redirect(`${withFlash(page, 'err', 'meta_already')}${back}`)

  const container = await createInstagramReel(link, media.caption ?? '')
  if (!container.ok) {
    console.error('meta instagram container', container.error)
    redirect(`${withFlash(page, 'err', 'meta_failed')}${back}`)
  }
  const containerId = container.data.id
  // إنستغرام يحضّر الفيديو: نستنّاو حتّى 30 ثانية
  for (let i = 0; i < 6; i++) {
    await wait(5000)
    const status = await instagramContainerStatus(containerId)
    const state = status.ok ? containerState(status.data.status_code) : 'waiting'
    if (state === 'failed') redirect(`${withFlash(page, 'err', 'meta_failed')}${back}`)
    if (state === 'ready') {
      const done = await publishReady(actor, media.id, containerId)
      touch(locale, projectId)
      redirect(`${withFlash(page, done ? 'ok' : 'err', done ? 'meta_posted' : 'meta_failed')}${back}`)
    }
  }
  // ما كمّلش: يقعد «يتحضّر»، و«كمّل النشر» يكمّلو من بعد
  const { error } = await sb()
    .from('media_posts')
    .insert({ media_id: media.id, network: 'instagram', url: null, external_id: containerId, via_api: true, status: 'pending', posted_by: actor.userId })
  if (error) console.error('meta instagram pending', error.message)
  touch(locale, projectId)
  redirect(`${withFlash(page, 'ok', 'meta_ig_processing')}${back}`)
}

/** «كمّل النشر»: حاوية إنستغرام تحضّرت؟ تتنشر. فشلت؟ تتنحّى ونقولو */
export async function finishInstagramAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'media.publish')
  const projectId = str(form, 'project_id')
  const id = str(form, 'media_id')
  if (!isUuid(projectId) || !isUuid(id)) redirect(withFlash(`/${locale}/admin/montage`, 'err', 'not_found'))
  const page = montagePage(locale, projectId)
  const back = `#m-${id}`

  const { data: media } = await sb().from('site_media').select('id').eq('id', id).eq('project_id', projectId).eq('is_final', true).maybeSingle()
  const { data: pending } = await sb().from('media_posts').select('external_id').eq('media_id', id).eq('network', 'instagram').eq('status', 'pending').maybeSingle()
  if (!media || !pending?.external_id) redirect(withFlash(page, 'err', 'not_found'))

  const status = await instagramContainerStatus(pending.external_id as string)
  const state = status.ok ? containerState(status.data.status_code) : 'waiting'
  if (state === 'waiting') redirect(`${withFlash(page, 'ok', 'meta_ig_processing')}${back}`)
  if (state === 'failed') {
    await sb().from('media_posts').delete().eq('media_id', id).eq('network', 'instagram').eq('status', 'pending')
    touch(locale, projectId)
    redirect(`${withFlash(page, 'err', 'meta_failed')}${back}`)
  }
  const done = await publishReady(actor, id, pending.external_id as string)
  touch(locale, projectId)
  redirect(`${withFlash(page, done ? 'ok' : 'err', done ? 'meta_posted' : 'meta_failed')}${back}`)
}

/** «فكّ الربط»: المفتاح يتفسخ من المنصّة. (التطبيق يتنحّى من فيسبوك نفسو من إعدادات الحساب.) */
export async function disconnectMetaAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'media.publish')
  const { error } = await sb().from('meta_connection').delete().eq('id', 1)
  if (error) redirect(withFlash(`/${locale}/admin/montage`, 'err', 'generic'))
  await audit(actor, 'meta.disconnect', 'meta_connection', '1')
  revalidatePath(`/${locale}/admin/montage`, 'layout')
  redirect(withFlash(`/${locale}/admin/montage`, 'ok', 'meta_disconnected'))
}
