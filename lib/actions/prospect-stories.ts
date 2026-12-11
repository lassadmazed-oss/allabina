'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff, type Session } from '@/lib/auth'
import { isUuid, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { notifyStaffExcept, notifyUser } from '@/lib/notify-user'
import {
  STORY_BODY_MAX,
  STORY_NOTE_MAX,
  STORY_PHOTOS_MAX,
  STORY_VIDEOS_MAX,
  accountOpened,
  cleanStoryText,
  storyAuthorOf,
  storyEditable,
  storyMissing,
} from '@/lib/prospect-stories'
import { getProspectForStory, getStoryOfProspect, type Story } from '@/lib/prospect-stories-queries'
import { revalidatePath } from '@/lib/revalidate'
import { checkUploadedVideo, prepareVideoUpload, removeVideo } from '@/lib/site-video'
import { removeStored, storeUpload } from '@/lib/storage'
import { VIDEO_MAX_BYTES, isVideoPath, videoMime } from '@/lib/story-media'
import { sb } from '@/lib/supabase'

/**
 * «قصّة النجاح متاع العون» (Saif 11/12/2026: «يبعث قصة النجاح نتاعو هو … يوثقها بصور ولا بفيديوهات»، ثمّ «قصّة النجاح
 * داخلية، والمدير يقبلها قبل النشر»). العون (صاحب البطاقة) يكتب سطرين، يهبّط تصاور وفيديو، ويبعثها؛ اللي يتابع الشركاء
 * يقبلها ولّا يرجّعها بسبب. الجرس برك: لا SMS ولا إيميل. داخلية: حتّى صفحة عمومية ما تقراها.
 */

type Result = { ok: boolean; error?: string }

const LIST = (locale: string) => `/${locale}/admin/prospection/histoires`
const PAGE = (locale: string, id: string) => `/${locale}/admin/prospection/histoires/${id}`

const STORY = 'id, prospect_id, agent_id, body, status, review_note, reviewed_by, reviewed_at, sent_at, created_at, updated_at'

async function storyById(id: string): Promise<Story | null> {
  if (!isUuid(id)) return null
  const { data } = await sb().from('partner_prospect_stories').select(STORY).eq('id', id).maybeSingle()
  return (data as Story | null) ?? null
}

/** الباب متاع العون: القصّة متاعو، ومازالت عندو (مسودّة ولّا رجعتلو) */
async function authorGate(session: Session, id: string): Promise<{ story: Story } | { error: string }> {
  const story = await storyById(id)
  if (!story) return { error: 'not_found' }
  if (story.agent_id !== session.userId) return { error: 'forbidden' }
  if (!storyEditable(story.status)) return { error: 'story_locked' }
  return { story }
}

const touch = (locale: string, id: string) => {
  revalidatePath(PAGE(locale, id))
  revalidatePath(LIST(locale))
}

/**
 * «وثّق قصّة النجاح» — أوّل شاشة: السطرين. القصّة تتحلّ كمسودّة (وحدة لكلّ شركة)، وإلّا يتبدّل كلامها كي مازالت عندو.
 * ما تتحلّش كان الشركة حلّت حسابها وهو صاحب البطاقة.
 */
export async function saveStoryTextAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'suppliers.read')
  const prospectId = str(form, 'prospect')
  const back = `${LIST(locale)}/ecrire?p=${prospectId}`
  if (!isUuid(prospectId)) redirect(withFlash(LIST(locale), 'err', 'not_found'))
  const company = await getProspectForStory(prospectId)
  if (!company) redirect(withFlash(LIST(locale), 'err', 'not_found'))
  if (storyAuthorOf(company) !== session.userId) redirect(withFlash(back, 'err', 'story_not_yours'))
  if (!accountOpened(company)) redirect(withFlash(back, 'err', 'story_no_account'))
  const body = cleanStoryText(form.get('body'), STORY_BODY_MAX)

  const existing = await getStoryOfProspect(prospectId)
  if (existing) {
    if (existing.agent_id !== session.userId) redirect(withFlash(back, 'err', 'story_not_yours'))
    if (!storyEditable(existing.status)) redirect(withFlash(PAGE(locale, existing.id), 'err', 'story_locked'))
    await sb().from('partner_prospect_stories').update({ body, updated_at: new Date().toISOString() }).eq('id', existing.id)
    touch(locale, existing.id)
    redirect(withFlash(PAGE(locale, existing.id), 'ok', 'story_saved'))
  }
  const { data: row, error } = await sb().from('partner_prospect_stories').insert({ prospect_id: prospectId, agent_id: session.userId, body }).select('id').single()
  if (error || !row) redirect(withFlash(back, 'err', 'generic'))
  await audit(session, 'prospect.story', 'partner_prospect', prospectId, { after: { ref: company.ref, story: row.id } })
  touch(locale, row.id as string)
  redirect(withFlash(PAGE(locale, row.id as string), 'ok', 'story_saved'))
}

/** تصاور القصّة: مصغّرة في المتصفّح وتتبعث رفعة رفعة، والخادم يفحص كلّ وحدة (بلا GPS ولا EXIF، سلّة صور الحضائر) */
export async function uploadAgentStoryPhotosAction(form: FormData): Promise<Result> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'suppliers.read')
  const gate = await authorGate(session, str(form, 'story'))
  if ('error' in gate) return { ok: false, error: gate.error }
  const files = form.getAll('photos').filter((v): v is File => typeof v !== 'string' && v.size > 0)
  if (files.length === 0) return { ok: false, error: 'file_missing' }
  const { count } = await sb().from('partner_prospect_story_media').select('id', { count: 'exact', head: true }).eq('story_id', gate.story.id).eq('kind', 'photo')
  if ((count ?? 0) + files.length > STORY_PHOTOS_MAX) return { ok: false, error: 'story_photos_max' }
  for (const file of files) {
    const stored = await storeUpload('site', file)
    if (!stored.ok) return { ok: false, error: stored.error }
    const { error } = await sb()
      .from('partner_prospect_story_media')
      .insert({ story_id: gate.story.id, kind: 'photo', storage_path: stored.file.path, mime: stored.file.mime, size_bytes: stored.file.size, created_by: session.userId })
    if (error) {
      await removeStored('site', stored.file.path)
      return { ok: false, error: 'generic' }
    }
  }
  touch(locale, gate.story.id)
  return { ok: true }
}

/** الفيديو، المرحلة 1: عنوان رفع موقّع لملفّ واحد — المتصفّح يبعث الفيديو مباشرة للتخزين (سقف الاستضافة 4,5 ميغا) */
export async function prepareAgentStoryVideoAction(form: FormData): Promise<Result & { url?: string; path?: string; apikey?: string }> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'suppliers.read')
  const gate = await authorGate(session, str(form, 'story'))
  if ('error' in gate) return { ok: false, error: gate.error }
  const { count } = await sb().from('partner_prospect_story_media').select('id', { count: 'exact', head: true }).eq('story_id', gate.story.id).eq('kind', 'video')
  if ((count ?? 0) >= STORY_VIDEOS_MAX) return { ok: false, error: 'story_video_max' }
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

/** الفيديو، المرحلة 2: الملفّ يتفحص (موجود، حجمو، فيديو من بايتاتو) ثمّ يتسجّل — أيّ غلطة: يتفسخ */
export async function saveAgentStoryVideoAction(form: FormData): Promise<Result> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'suppliers.read')
  const path = str(form, 'path')
  if (!isVideoPath(path)) return { ok: false, error: 'not_found' }
  const gate = await authorGate(session, str(form, 'story'))
  if ('error' in gate) {
    await removeVideo(path)
    return { ok: false, error: gate.error }
  }
  const file = await checkUploadedVideo(path)
  if (!file.ok) return { ok: false, error: 'video_type' }
  const { error } = await sb()
    .from('partner_prospect_story_media')
    .insert({ story_id: gate.story.id, kind: 'video', storage_path: path, mime: file.mime, size_bytes: file.size, created_by: session.userId })
  if (error) {
    await removeVideo(path)
    return { ok: false, error: 'generic' }
  }
  touch(locale, gate.story.id)
  return { ok: true }
}

/** العون ينحّي تصويرة ولّا الفيديو (مادامت القصّة عندو): السطر والملفّ */
export async function removeStoryMediaAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'suppliers.read')
  const id = str(form, 'media')
  if (!isUuid(id)) redirect(withFlash(LIST(locale), 'err', 'not_found'))
  const { data: media } = await sb().from('partner_prospect_story_media').select('id, story_id, kind, storage_path').eq('id', id).maybeSingle()
  if (!media) redirect(withFlash(LIST(locale), 'err', 'not_found'))
  const gate = await authorGate(session, media.story_id as string)
  if ('error' in gate) redirect(withFlash(PAGE(locale, media.story_id as string), 'err', gate.error))
  await sb().from('partner_prospect_story_media').delete().eq('id', id)
  if (media.kind === 'video') await removeVideo(media.storage_path as string)
  else await removeStored('site', media.storage_path as string)
  touch(locale, gate.story.id)
  redirect(withFlash(PAGE(locale, gate.story.id), 'ok', 'story_media_removed'))
}

/** «ابعثها للإدارة»: سطرين وتصويرة ولّا فيديو على الأقلّ؛ اللي يتابعو الشركاء يوصلهم إشعار */
export async function sendStoryAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'suppliers.read')
  const id = str(form, 'story')
  const gate = await authorGate(session, id)
  if ('error' in gate) redirect(withFlash(isUuid(id) ? PAGE(locale, id) : LIST(locale), 'err', gate.error))
  const { count } = await sb().from('partner_prospect_story_media').select('id', { count: 'exact', head: true }).eq('story_id', id)
  const missing = storyMissing(gate.story.body, count ?? 0)
  if (missing) redirect(withFlash(PAGE(locale, id), 'err', missing))
  const now = new Date().toISOString()
  const { data: done } = await sb()
    .from('partner_prospect_stories')
    .update({ status: 'pending', sent_at: now, updated_at: now, review_note: null })
    .eq('id', id)
    .in('status', ['draft', 'returned'])
    .select('id')
    .maybeSingle()
  if (!done) redirect(withFlash(PAGE(locale, id), 'err', 'story_locked'))
  const company = await getProspectForStory(gate.story.prospect_id)
  await audit(session, 'prospect.story_send', 'partner_prospect', gate.story.prospect_id, { after: { story: id } })
  // الرابط «/admin…»: جرس فضاء الإدارة (20270318140000_notifs_espace.sql)
  await notifyStaffExcept('suppliers.followup', 'staff.prospect_story', { ref: company?.ref ?? null, name: company?.company_name ?? null, by: session.fullName }, `/admin/prospection/histoires/${id}`, session.userId)
  touch(locale, id)
  redirect(withFlash(PAGE(locale, id), 'ok', 'story_sent'))
}

/** المدير: «قبلها» (تبان للفريق) ولّا «رجّعها» بسبب (ترجع للعون يصلّح ويعاود يبعث) */
export async function reviewStoryAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'suppliers.followup')
  const id = str(form, 'story')
  const decision = str(form, 'decision')
  const story = await storyById(id)
  if (!story || (decision !== 'approved' && decision !== 'returned')) redirect(withFlash(LIST(locale), 'err', 'not_found'))
  const note = cleanStoryText(form.get('note'), STORY_NOTE_MAX)
  if (decision === 'returned' && !note) redirect(withFlash(`${PAGE(locale, id)}?open=return`, 'err', 'story_reason'))
  const now = new Date().toISOString()
  const { data: done } = await sb()
    .from('partner_prospect_stories')
    .update({ status: decision, review_note: decision === 'returned' ? note : null, reviewed_by: session.userId, reviewed_at: now, updated_at: now })
    .eq('id', id)
    .eq('status', 'pending')
    .select('id')
    .maybeSingle()
  if (!done) redirect(withFlash(PAGE(locale, id), 'err', 'story_changed'))
  const company = await getProspectForStory(story.prospect_id)
  await audit(session, decision === 'approved' ? 'prospect.story_approve' : 'prospect.story_return', 'partner_prospect', story.prospect_id, { after: { story: id, note: decision === 'returned' ? note : null } })
  await notifyUser(
    story.agent_id,
    'prospect_story_decided',
    { ref: company?.ref ?? null, name: company?.company_name ?? null, status: decision, note: decision === 'returned' ? note.slice(0, 160) : null },
    `/admin/prospection/histoires/${id}`,
  )
  touch(locale, id)
  redirect(withFlash(PAGE(locale, id), 'ok', decision === 'approved' ? 'story_approved' : 'story_returned'))
}
