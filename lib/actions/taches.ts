'use server'

import { randomBytes } from 'node:crypto'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { normalizePhone } from '@/lib/citizens'
import { parseDecimal } from '@/lib/format'
import { isUuid, opt, str, withFlash } from '@/lib/form'
import { toLocale, type Locale } from '@/lib/i18n'
import { equipeDict } from '@/lib/i18n/esp-equipe'
import { METRE_LIMITS, parsePastedMetre, parseQuantity } from '@/lib/metres'
import { notifyStaffExcept, notifyStoryMedia, notifyUser } from '@/lib/notify-user'
import { PIPELINE, findDuplicates } from '@/lib/prospects'
import { getDuplicateCandidates } from '@/lib/prospect-queries'
import { getGovernorates } from '@/lib/queries'
import { revalidatePath, revalidatePublic } from '@/lib/revalidate'
import { getSiteOrder, getWorker, getWorkerLedgers } from '@/lib/site-day-queries'
import { getLaborChoices, getPhaseRows, getPhases } from '@/lib/site-queries'
import { checkUploadedVideo, prepareVideoUpload, removeVideo } from '@/lib/site-video'
import {
  ADVANCE_REQUEST_MAX,
  ADVANCE_REQUEST_REASON_MAX,
  ATTENDANCE_MAX,
  PHOTOS_PER_UPLOAD,
  currentPhase,
  defaultVat,
  isAwaiting,
  isIsoDate,
  payableOf,
  storyReady,
  storySlug,
  tunisToday,
  weekEndOf,
  workerWeek,
} from '@/lib/sites'
import { recordSitePhoto } from '@/lib/photo-meta'
import { removeStored, storeUpload } from '@/lib/storage'
import { VIDEO_MAX_BYTES, isVideoPath, videoMime } from '@/lib/story-media'
import { sb } from '@/lib/supabase'
import {
  NEED_QUANTITY_MAX,
  TACHE_KEYS,
  VISIT_STAGE,
  WEEKLY_MEDIA_MAX,
  WEEKLY_SUMMARY_MAX,
  WEEKLY_SUMMARY_MIN,
  forwardStage,
  fridayOf,
  grantsDiff,
  hasTeamRights,
  isQuickMaterial,
  isVisitResult,
  normalizeGrants,
  quickMaterial,
  unitAllowed,
  type TacheKey,
  type TaskGrant,
} from '@/lib/tache'
import { requireRapport, requireTask, taskSite, validatesSite, type TaskSite } from '@/lib/tache-access'

/**
 * عمليات المهام بالكعبة (T0 … T8، 07/12/2026). كلّ عملية تبدا بـ `requireTask(locale, '<مهمّة>')` (ولّا
 * `requireStaff(…, 'users.manage')` للمدير في T0): الجلسة، المهمّة مخزّنة للشخص، والورشة في نطاقها. المهمّة تفتح
 * عملياتها هي برك — ما تفتح حتّى باب آخر. الحسابات (الخلاص، الديفي) ما تتبدّلش: نفس القواعد ونفس الجداول.
 */

type Result = { ok: boolean; error?: string }

const page = (locale: Locale, key: TacheKey, query: Record<string, string | null | undefined> = {}): string => {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(query)) if (v) q.set(k, v)
  const s = q.toString()
  return `/${locale}/tache/${key}${s ? `?${s}` : ''}`
}

function fail(path: string, code: string): never {
  redirect(withFlash(path, 'err', code))
}
function done(path: string, code: string, hash = ''): never {
  redirect(`${withFlash(path, 'ok', code)}${hash}`)
}

const money = (raw: string, max = 1_000_000): number | null => {
  const n = parseDecimal(raw)
  return n === null || n <= 0 || n > max ? null : Math.round(n * 1000) / 1000
}

const touchTache = (locale: Locale, key: TacheKey) => revalidatePath(`/${locale}/tache/${key}`)

// ═════════════════════════════════════════════════ T0: المدير يعطي المهام

/**
 * المهام المعلّمة لشخص: كلّ مهمّة (task=…)، ولكلّ مهمّة تتعطى بالورشة: «الورشات الكلّ» (site_<مهمّة>=*) ولّا ورشات
 * بعينها. يتخزّن الفرق برك (اللي تزاد واللي تنحّى)، ويتسجّل في سجلّ التدقيق، والشخص يتنبّه.
 */
export async function saveUserTasksAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'users.manage')
  const userId = str(form, 'user_id')
  const back = `/${locale}/admin/utilisateurs/${isUuid(userId) ? userId : ''}`
  if (!isUuid(userId)) fail(`/${locale}/admin/utilisateurs`, 'not_found')
  const anchor = (path: string) => `${path}#taches`
  if (userId === actor.userId) redirect(anchor(withFlash(back, 'err', 'tasks_self')))

  const [{ data: user }, { data: perms }, { data: before }, { data: sites }] = await Promise.all([
    sb().from('users').select('id, kind, status').eq('id', userId).maybeSingle(),
    sb().from('user_effective_permissions').select('permission_code').eq('user_id', userId),
    sb().from('user_tasks').select('task, project_id').eq('user_id', userId),
    sb().from('projects').select('id').neq('status', 'archived').is('deleted_at', null).limit(500),
  ])
  if (!user) fail(`/${locale}/admin/utilisateurs`, 'not_found')
  const permissions = new Set(((perms ?? []) as { permission_code: string }[]).map((p) => p.permission_code))
  if (user!.kind === 'staff' && permissions.has('users.manage')) redirect(anchor(withFlash(back, 'err', 'tasks_director')))

  const raw: { task: string; projectId: string | null }[] = []
  for (const key of TACHE_KEYS) {
    if (!form.getAll('task').includes(key)) continue
    const picked = form.getAll(`site_${key}`).map(String)
    if (picked.includes('*')) raw.push({ task: key, projectId: null })
    else if (picked.length === 0) raw.push({ task: key, projectId: null })
    else for (const p of picked) raw.push({ task: key, projectId: p })
  }
  const open = new Set(((sites ?? []) as { id: string }[]).map((s) => s.id))
  const after = normalizeGrants(raw, open)
  const old: TaskGrant[] = ((before ?? []) as { task: TacheKey; project_id: string | null }[]).map((r) => ({ task: r.task, projectId: r.project_id }))
  const { added, removed } = grantsDiff(old, after)

  for (const g of removed) {
    let q = sb().from('user_tasks').delete().eq('user_id', userId).eq('task', g.task)
    q = g.projectId ? q.eq('project_id', g.projectId) : q.is('project_id', null)
    const { error } = await q
    if (error) redirect(anchor(withFlash(back, 'err', 'generic')))
  }
  if (added.length > 0) {
    const { error } = await sb()
      .from('user_tasks')
      .insert(added.map((g) => ({ user_id: userId, task: g.task, project_id: g.projectId, granted_by: actor.userId })))
    if (error) redirect(anchor(withFlash(back, 'err', 'generic')))
  }

  if (added.length + removed.length > 0) {
    await audit(actor, 'tache.assign', 'user', userId, { before: old, after })
    // الشخص يعرف: حساب مهام برك ← شاشات مهامو؛ عضو فريق ← الإدارة (فيها باب «مهامي» وفي فضاءاتو)
    const admin = hasTeamRights({ kind: user!.kind as string, permissions })
    // تنحّاو المهام الكلّ لحساب عادي: ما عادش «مهامي»، الإشعار بلا رابط
    await notifyUser(userId, 'account_rights_changed', { tasks: after.map((g) => g.task) }, admin ? '/admin' : after.length > 0 ? '/tache' : null)
  }
  revalidatePath(back)
  redirect(anchor(withFlash(back, 'ok', after.length > 0 ? 'tasks_saved' : 'tasks_cleared')))
}

// ═════════════════════════════════════════════════ T1: التصوير الميداني

/** المرحلة: وحدة من مراحل الورشة (من القاعدة، بلا عدد مكتوب)، ولّا بلا مرحلة */
async function phaseOf(form: FormData): Promise<string | null | false> {
  const code = str(form, 'phase')
  if (!code) return null
  const phases = await getPhases()
  return phases.some((p) => p.code === code) ? code : false
}

const touchMontage = (locale: Locale, projectId: string) => {
  revalidatePublic(`/${locale}/admin/montage`, 'layout')
  revalidatePublic(`/${locale}/admin/chantiers/${projectId}/histoire`)
  touchTache(locale, 'photo')
  touchTache(locale, 'histoires')
  touchTache(locale, 'rapport')
}

/**
 * تصاور من الكاميرا ولّا من التليفون، مصغّرة في المتصفّح ورفعة رفعة (سقف الاستضافة)؛ الخادم يفحص كلّ وحدة كأيّ ملفّ.
 * «بضغطة وحدة توصل … لفريق المونتاج وقصص النجاح وتقرير الجمعة»: الخام (in_story = false) هو اللي يقراوه الثلاثة.
 */
export async function tachePhotoUploadAction(form: FormData): Promise<Result> {
  const locale = toLocale(form.get('locale'))
  const { session, scope } = await requireTask(locale, 'photo')
  const site = await taskSite(scope, str(form, 'project_id'))
  if (!site) return { ok: false, error: 'site_out' }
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
      project_id: site.id,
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
  await notifyStoryMedia(site.id, session.userId)
  touchMontage(locale, site.id)
  return { ok: true }
}

/** الفيديو، المرحلة 1: عنوان رفع موقّع — الفيديو يطلع مباشرة للتخزين (الاستثناء الموجود: الاستضافة ما تهزّش فيديو) */
export async function tacheVideoPrepareAction(form: FormData): Promise<Result & { url?: string; path?: string; apikey?: string }> {
  const locale = toLocale(form.get('locale'))
  const { scope } = await requireTask(locale, 'photo')
  if (!(await taskSite(scope, str(form, 'project_id')))) return { ok: false, error: 'site_out' }
  const mime = videoMime(str(form, 'mime'))
  if (!mime) return { ok: false, error: 'video_type' }
  const size = Number(str(form, 'size'))
  if (!(size > 0)) return { ok: false, error: 'file_missing' }
  if (size > VIDEO_MAX_BYTES) return { ok: false, error: 'video_too_big' }
  const prepared = await prepareVideoUpload(mime)
  if (!prepared) return { ok: false, error: 'generic' }
  // المفتاح العمومي (publishable، معمول للمتصفّح): خدمة التخزين تطلبو مع العنوان الموقّع
  return { ok: true, url: prepared.url, path: prepared.path, apikey: process.env.SUPABASE_PUBLISHABLE_KEY ?? undefined }
}

/** الفيديو، المرحلة 2: الملفّ يتفحص (موجود، حجمو، فيديو من بايتاتو) ثمّ يتسجّل في الخام. أيّ غلطة: يتفسخ */
export async function tacheVideoSaveAction(form: FormData): Promise<Result> {
  const locale = toLocale(form.get('locale'))
  const { session, scope } = await requireTask(locale, 'photo')
  const path = str(form, 'path')
  if (!isVideoPath(path)) return { ok: false, error: 'not_found' }
  const site = await taskSite(scope, str(form, 'project_id'))
  const phase = await phaseOf(form)
  if (!site || phase === false) {
    await removeVideo(path)
    return { ok: false, error: site ? 'not_found' : 'site_out' }
  }
  const file = await checkUploadedVideo(path)
  if (!file.ok) return { ok: false, error: 'video_type' }
  const { data: row, error } = await sb()
    .from('site_media')
    .insert({
      project_id: site.id,
      phase_code: phase,
      kind: 'video',
      storage_path: path,
      mime: file.mime,
      size_bytes: file.size,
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
  await audit(session, 'tache.video', 'site_media', row.id as string, { after: { project_id: site.id, phase, size: file.size } })
  await notifyStoryMedia(site.id, session.userId)
  touchMontage(locale, site.id)
  return { ok: true }
}

// ═════════════════════════════════════════════════ T2: قصص النجاح والمونتاج

async function storySite(locale: Locale, form: FormData): Promise<{ session: Awaited<ReturnType<typeof requireTask>>['session']; site: TaskSite; back: string }> {
  const { session, scope } = await requireTask(locale, 'histoires')
  const site = await taskSite(scope, str(form, 'project_id'))
  if (!site) fail(page(locale, 'histoires'), 'site_out')
  return { session, site: site as TaskSite, back: page(locale, 'histoires', { chantier: (site as TaskSite).id }) }
}

const touchStory = async (locale: Locale, projectId: string) => {
  touchMontage(locale, projectId)
  const { data } = await sb().from('success_stories').select('slug, status').eq('project_id', projectId).maybeSingle()
  if (data?.status === 'published') for (const l of ['ar', 'fr']) revalidatePublic(`/${l}/realisations/${data.slug}`)
}

/** صورة ولّا فيديو يدخل القصّة ولّا يخرج منها (المنحّاة ما تدخلش) */
export async function tacheStoryMediaAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireTask(locale, 'histoires')
  const { session, site, back } = await storySite(locale, form)
  const id = str(form, 'media_id')
  const on = str(form, 'on') === '1'
  if (!isUuid(id)) fail(back, 'not_found')
  let update = sb().from('site_media').update({ in_story: on }).eq('id', id).eq('project_id', site.id)
  if (on) update = update.is('discarded_at', null)
  const { data: changed, error } = await update.select('id')
  if (error || !changed || changed.length === 0) fail(back, error ? 'generic' : 'not_found')
  // الغلاف اللي خرج من القصّة ما يقعدش غلاف
  if (!on) await sb().from('success_stories').update({ cover_media_id: null }).eq('project_id', site.id).eq('cover_media_id', id)
  await audit(session, on ? 'tache.story_media_add' : 'tache.story_media_remove', 'site_media', id, { after: { project_id: site.id } })
  await touchStory(locale, site.id)
  done(back, 'story_media', `#m-${id}`)
}

/** العنوان والتقديم باللغتين والغلاف (اسم المشروع الداخلي ما يتعرضش للعموم: العنوان يتكتب هنا) */
export async function tacheStorySaveAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireTask(locale, 'histoires')
  const { session, site, back } = await storySite(locale, form)
  const titleAr = str(form, 'title_ar')
  const titleFr = str(form, 'title_fr')
  if (titleAr.length < 2 || titleFr.length < 2) fail(back, 'name_required')

  const cover = str(form, 'cover_media_id')
  let coverId: string | null = null
  if (cover) {
    const { data: media } = isUuid(cover)
      ? await sb().from('site_media').select('id').eq('id', cover).eq('project_id', site.id).eq('kind', 'photo').eq('in_story', true).maybeSingle()
      : { data: null }
    if (!media) fail(back, 'not_found')
    coverId = cover
  }
  const { data: existing } = await sb().from('success_stories').select('slug, status').eq('project_id', site.id).maybeSingle()
  const payload = {
    project_id: site.id,
    // الرابط العمومي ما يتبدّلش بعد أوّل حفظ
    slug: (existing?.slug as string | undefined) ?? storySlug(titleFr, site.id),
    title_ar: titleAr.slice(0, 120),
    title_fr: titleFr.slice(0, 120),
    summary_ar: opt(form, 'summary_ar')?.slice(0, 1500) ?? null,
    summary_fr: opt(form, 'summary_fr')?.slice(0, 1500) ?? null,
    cover_media_id: coverId,
    ...(existing ? {} : { created_by: session.userId }),
  }
  const { error } = await sb().from('success_stories').upsert(payload, { onConflict: 'project_id' })
  if (error) fail(back, 'generic')
  await audit(session, 'tache.story_save', 'success_story', site.id, { after: { slug: payload.slug, title_fr: payload.title_fr } })
  await touchStory(locale, site.id)
  done(back, 'story_saved', '#qissa')
}

/** «ابعث للمدير للموافقة والنشر»: القصّة كاملة (عنوان باللغتين وتصويرة) تتعلّم مبعوثة، ومسؤول النشر يتنبّه */
export async function tacheStorySendAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireTask(locale, 'histoires')
  const { session, site, back } = await storySite(locale, form)
  const [{ data: story }, { count }] = await Promise.all([
    sb().from('success_stories').select('title_ar, title_fr, status').eq('project_id', site.id).maybeSingle(),
    sb().from('site_media').select('id', { count: 'exact', head: true }).eq('project_id', site.id).eq('in_story', true).eq('kind', 'photo'),
  ])
  if (!storyReady(story as { title_ar: string; title_fr: string } | null, count ?? 0)) fail(back, 'story_incomplete')
  const { error } = await sb().from('success_stories').update({ submitted_at: new Date().toISOString(), submitted_by: session.userId }).eq('project_id', site.id)
  if (error) fail(back, 'generic')
  await notifyStaffExcept('media.publish', 'staff.story_media', { project: site.id, site: site.name }, `/admin/montage/${site.id}`, session.userId)
  await audit(session, 'tache.story_send', 'success_story', site.id, {})
  await touchStory(locale, site.id)
  done(back, 'story_sent', '#qissa')
}

/** النشر قرار: لمسؤول النشر (ولّا المدير) برك — المهمّة تحضّر، ما تنشرش وحدها */
export async function tacheStoryPublishAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireTask(locale, 'histoires')
  const { session, site, back } = await storySite(locale, form)
  if (session.kind !== 'staff' || !(session.permissions.has('media.publish') || session.permissions.has('users.manage'))) fail(back, 'publish_forbidden')
  const [{ data: story }, { count }] = await Promise.all([
    sb().from('success_stories').select('slug, title_ar, title_fr').eq('project_id', site.id).maybeSingle(),
    sb().from('site_media').select('id', { count: 'exact', head: true }).eq('project_id', site.id).eq('in_story', true).eq('kind', 'photo'),
  ])
  if (!story || !storyReady(story as { title_ar: string; title_fr: string }, count ?? 0)) fail(back, 'story_incomplete')
  const { error } = await sb().from('success_stories').update({ status: 'published', published_at: new Date().toISOString() }).eq('project_id', site.id)
  if (error) fail(back, 'generic')
  await audit(session, 'story.publish', 'success_story', site.id, { after: { slug: story!.slug } })
  for (const l of ['ar', 'fr']) {
    revalidatePublic(`/${l}`)
    revalidatePublic(`/${l}/realisations`)
    revalidatePublic(`/${l}/realisations/${story!.slug}`)
  }
  await touchStory(locale, site.id)
  done(back, 'story_published', '#qissa')
}

/** شهادة حريف من «اقتراحي»: للمونتاج ولّا للأرشيف. ورشات بعينها: شهادات حرفاء مشاريعها برك */
export async function tacheFeedbackAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const { session, scope } = await requireTask(locale, 'histoires')
  const back = page(locale, 'histoires', { chantier: str(form, 'project_id') || null })
  const id = str(form, 'id')
  const status = str(form, 'status')
  if (!isUuid(id) || !['montage', 'archived'].includes(status)) fail(back, 'not_found')
  const { data: row } = await sb().from('citizen_feedback').select('id, citizen_id').eq('id', id).maybeSingle()
  if (!row) fail(back, 'not_found')
  if (scope !== 'all') {
    const { data: own } = await sb().from('housing_requests').select('id').eq('citizen_id', row!.citizen_id).in('project_id', [...scope]).limit(1)
    if (!own || own.length === 0) fail(back, 'site_out')
  }
  const { error } = await sb().from('citizen_feedback').update({ status }).eq('id', id)
  if (error) fail(back, 'generic')
  await audit(session, 'tache.feedback', 'citizen', row!.citizen_id as string, { after: { feedback: id, status } })
  revalidatePath(`/${locale}/admin/montage`)
  touchTache(locale, 'histoires')
  done(back, 'feedback_saved', `#f-${id}`)
}

// ═════════════════════════════════════════════════ T3: الكوميرسيال

/** «يكتب اسمها ورقمها في ثانيتين»: نفس النومرو ولّا نفس الاسم موجود ← نفس البطاقة، موش بطاقة ثانية */
export async function tacheProspectCreateAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const { session } = await requireTask(locale, 'commercial')
  const back = page(locale, 'commercial')
  const name = str(form, 'company_name').replace(/\s+/g, ' ')
  if (name.length < 2) fail(back, 'company_required')
  const phone = normalizePhone(str(form, 'phone'))
  if (!phone) fail(back, 'phone_invalid')
  const trade = str(form, 'trade') === 'architecte' ? 'architecte' : 'fournisseur'
  // الولاية اختيارية (لوحة «Prospection»، 10/12/2026): كود من القائمة برك، غيرو يتنسى
  const wanted = str(form, 'governorate_code')
  const governorate = wanted && (await getGovernorates()).some((g) => g.code === wanted) ? wanted : null

  const dup = findDuplicates({ name, phone, email: null }, await getDuplicateCandidates())
  const prospect = dup.find((d) => d.kind === 'prospect')
  if (prospect) done(page(locale, 'commercial', { p: prospect.id }), 'prospect_exists')
  if (dup.some((d) => d.kind === 'partner')) fail(back, 'already_partner')

  const { data: row, error } = await sb()
    .from('partner_prospects')
    .insert({
      company_name: name.slice(0, 160),
      trade,
      phone,
      governorate_code: governorate,
      source: equipeDict(locale).tasks.commercial.label.slice(0, 160),
      owner_id: session.userId,
      created_by: session.userId,
      updated_by: session.userId,
    })
    .select('id, ref')
    .single()
  if (error || !row) fail(back, 'generic')
  await audit(session, 'prospect.create', 'partner_prospect', row!.id as string, { after: { ref: row!.ref, company_name: name, trade, governorate, via: 'tache' } })
  revalidatePath(`/${locale}/admin/prospection`)
  done(page(locale, 'commercial', { p: row!.id as string }), 'prospect_created')
}

/** الباك المقترح على الشركة (offered_pack): يتسجّل، والواتساب يتكتب بيه */
export async function tachePackOfferAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const { session } = await requireTask(locale, 'commercial')
  const id = str(form, 'id')
  const code = str(form, 'pack')
  const back = page(locale, 'commercial', { p: isUuid(id) ? id : null })
  if (!isUuid(id)) fail(page(locale, 'commercial'), 'not_found')
  const [{ data: prospect }, { data: pack }] = await Promise.all([
    sb().from('partner_prospects').select('id, ref, invite_token, supplier_id').eq('id', id).maybeSingle(),
    sb().from('packs').select('code').eq('code', code).eq('is_active', true).eq('is_free', false).maybeSingle(),
  ])
  if (!prospect) fail(page(locale, 'commercial'), 'not_found')
  if (!pack) fail(back, 'pack_invalid')
  // رابط الدعوة في الواتساب (لوحة «Prospection»، 10/12/2026: «مش يعملوا هما الكونت»): الشركة تحلّ حسابها منّو والبطاقة
  // تتربط وحدها. نفس الرابط اللي يحضّرو «الدعوة للفضاء»، أمّا المرحلة ما تتبدّلش هنا: اختيار باك موش «إيه».
  const token = prospect!.supplier_id ? null : ((prospect!.invite_token as string | null) ?? randomBytes(18).toString('base64url'))
  const { error } = await sb()
    .from('partner_prospects')
    .update({ offered_pack: code, offered_at: new Date().toISOString(), offered_by: session.userId, updated_by: session.userId, ...(token && !prospect!.invite_token ? { invite_token: token } : {}) })
    .eq('id', id)
  if (error) fail(back, 'generic')
  await audit(session, 'prospect.pack_offer', 'partner_prospect', id, { after: { ref: prospect!.ref, pack: code } })
  done(page(locale, 'commercial', { p: id, pack: code }), 'pack_offered', '#whatsapp')
}

/** نتيجة الزيارة بضغطة: زيارة في السجلّ، والمرحلة تتقدّم برك (ما ترجعش للتالي) */
export async function tacheVisitResultAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const { session } = await requireTask(locale, 'commercial')
  const id = str(form, 'id')
  const result = str(form, 'result')
  if (!isUuid(id)) fail(page(locale, 'commercial'), 'not_found')
  const back = page(locale, 'commercial', { p: id, pack: str(form, 'pack') || null })
  if (!isVisitResult(result)) fail(back, 'visit_invalid')
  const meetingOn = str(form, 'next_step_on')
  if (meetingOn && (!isIsoDate(meetingOn) || meetingOn < tunisToday())) fail(back, 'date_bad')
  const { data: before } = await sb().from('partner_prospects').select('id, ref, status').eq('id', id).maybeSingle()
  if (!before) fail(page(locale, 'commercial'), 'not_found')

  const w = equipeDict(locale).t3
  const label = result === 'interested' ? w.interested : result === 'second_meeting' ? w.secondMeeting : w.signedUp
  const now = new Date().toISOString()
  const { error } = await sb().from('partner_prospect_contacts').insert({ prospect_id: id, kind: 'visit', outcome: 'reached', note: label.replace(/^[★✓]\s*/, ''), created_by: session.userId, created_at: now })
  if (error) fail(back, 'generic')

  const moved = forwardStage(PIPELINE, before!.status as string, VISIT_STAGE[result])
  await sb()
    .from('partner_prospects')
    .update({
      last_contact_at: now,
      ...(result === 'second_meeting' ? { next_step: w.secondMeeting, next_step_on: meetingOn || null } : {}),
      ...(moved ? { status: moved, stage_changed_at: now } : {}),
      updated_by: session.userId,
    })
    .eq('id', id)
  if (moved) await sb().from('partner_prospect_contacts').insert({ prospect_id: id, kind: 'stage', stage_from: before!.status, stage_to: moved, created_by: session.userId })
  await audit(session, 'prospect.contact', 'partner_prospect', id, { after: { ref: before!.ref, kind: 'visit', outcome: 'reached', result, status: moved ?? before!.status } })
  revalidatePath(`/${locale}/admin/prospection`)
  done(back, 'visit_saved', '#visite')
}

// ═════════════════════════════════════════════════ T4: حضور الفرقة وخلاص السبت

async function crewSite(locale: Locale, form: FormData) {
  const { session, scope } = await requireTask(locale, 'khlas')
  const site = await taskSite(scope, str(form, 'project_id'))
  if (!site) fail(page(locale, 'khlas'), 'site_out')
  return { session, site: site as TaskSite, back: page(locale, 'khlas', { chantier: (site as TaskSite).id }) }
}

/** تقرير اليوم مفتوح (مسودّة) — يتحلّ كان ما فمّاش، بمرحلة الورشة اللي توّا */
async function todayReport(projectId: string, userId: string): Promise<{ id: string; ref: string; status: string } | null> {
  const today = tunisToday()
  const find = async () => (await sb().from('site_reports').select('id, ref, status').eq('project_id', projectId).eq('report_date', today).maybeSingle()).data as { id: string; ref: string; status: string } | null
  const existing = await find()
  if (existing) return existing
  const [phases, rows] = await Promise.all([getPhases(), getPhaseRows(projectId)])
  const { data } = await sb()
    .from('site_reports')
    .insert({ project_id: projectId, report_date: today, phase_code: currentPhase(phases, rows)?.code ?? null, created_by: userId })
    .select('id, ref, status')
    .single()
  return (data as { id: string; ref: string; status: string } | null) ?? (await find())
}

/** «✓ حاضر اليوم» (نهار، نصّ نهار، ولّا غايب): سطر الخدّام في تقرير اليوم، بأجرة القائمة — نفس قاعدة «حضور اليوم» */
export async function tacheAttendanceAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireTask(locale, 'khlas')
  const { session, site, back } = await crewSite(locale, form)
  const workerId = str(form, 'worker_id')
  const quantity = parseDecimal(str(form, 'quantity'))
  if (!isUuid(workerId)) fail(back, 'not_found')
  if (quantity === null || quantity < 0 || quantity > ATTENDANCE_MAX) fail(back, 'quantity_invalid')
  const worker = await getWorker(site.id, workerId)
  if (!worker || !worker.active || worker.unit !== 'jour') fail(back, 'not_found')
  const report = await todayReport(site.id, session.userId)
  if (!report) fail(back, 'generic')
  if (report!.status !== 'draft') fail(back, 'report_locked')

  const { data: line } = await sb().from('site_report_costs').select('id, quantity').eq('report_id', report!.id).eq('kind', 'labor').eq('worker_id', workerId).maybeSingle()
  if (quantity === 0) {
    if (line) await sb().from('site_report_costs').delete().eq('id', line.id).eq('report_id', report!.id)
  } else if (line) {
    if (Number(line.quantity) !== quantity) await sb().from('site_report_costs').update({ quantity }).eq('id', line.id).eq('report_id', report!.id)
  } else {
    const trade = (await getLaborChoices()).find((c) => c.id === worker!.labor_category_id)
    if (!trade) fail(back, 'worker_trade')
    const { error } = await sb().from('site_report_costs').insert({
      report_id: report!.id,
      kind: 'labor',
      labor_category_id: trade!.id,
      label: locale === 'fr' ? trade!.name_fr : trade!.name_ar,
      payee: worker!.name,
      worker_id: worker!.id,
      unit: trade!.unit,
      quantity,
      unit_amount: worker!.day_rate > 0 ? worker!.day_rate : trade!.amount,
      vat_rate: defaultVat('labor'),
      created_by: session.userId,
    })
    if (error && error.code !== '23505') fail(back, 'generic')
  }
  await audit(session, 'site.attendance', 'site_report', report!.id, { after: { ref: report!.ref, worker: worker!.name, quantity, via: 'tache' } })
  revalidatePath(`/${locale}/admin/chantiers/${site.id}/khlas`)
  done(back, 'attendance_saved', `#w-${workerId}`)
}

/**
 * «ابعث حضور اليوم»: تقرير اليوم يتبعث للمصادقة (كيما «ابعث» في تقرير اليوم). سطر «حضور الفرقة» يتكتب وحدو كان
 * التقرير ما فيهش حتّى سطر. الأيّام تدخل في الخلاص بعد المصادقة («بالمصادقة»، 04/12/2026).
 */
export async function tacheAttendanceSendAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireTask(locale, 'khlas')
  const { session, site, back } = await crewSite(locale, form)
  const { data: report } = await sb().from('site_reports').select('id, ref, status').eq('project_id', site.id).eq('report_date', tunisToday()).maybeSingle()
  if (!report) fail(back, 'not_found')
  if (report!.status !== 'draft') fail(back, 'report_locked')
  const [{ data: lines }, { count }] = await Promise.all([
    sb().from('site_report_costs').select('payee').eq('report_id', report!.id).eq('kind', 'labor').not('worker_id', 'is', null),
    sb().from('site_report_entries').select('id', { count: 'exact', head: true }).eq('report_id', report!.id),
  ])
  const names = ((lines ?? []) as { payee: string | null }[]).map((l) => l.payee).filter((n): n is string => !!n)
  if (names.length === 0) fail(back, 'not_found')
  if ((count ?? 0) === 0) {
    const body = `${equipeDict(locale).t4.attendanceEntry}: ${names.join('، ')}`.slice(0, 2000)
    const { error } = await sb().from('site_report_entries').insert({ report_id: report!.id, author_id: session.userId, body })
    if (error) fail(back, 'generic')
  }
  const { error } = await sb()
    .from('site_reports')
    .update({ status: 'submitted', submitted_by: session.userId, submitted_at: new Date().toISOString(), return_note: null })
    .eq('id', report!.id)
    .eq('status', 'draft')
  if (error) fail(back, 'generic')
  await audit(session, 'report.submit', 'site_report', report!.id, { after: { ref: report!.ref, date: tunisToday(), via: 'tache' } })
  revalidatePath(`/${locale}/admin/chantiers/${site.id}`)
  done(back, 'attendance_sent')
}

/** «+ أكونت»: تسبقة من عهدة الشاف، تتنقص من خلاص السبت */
export async function tacheAdvanceAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireTask(locale, 'khlas')
  const { session, site, back } = await crewSite(locale, form)
  const workerId = str(form, 'worker_id')
  const screen = page(locale, 'khlas', { chantier: site.id, ouvrier: workerId, ecran: 'avance' })
  const amount = money(str(form, 'amount'))
  if (amount === null) fail(screen, 'amount_invalid')
  const worker = isUuid(workerId) ? await getWorker(site.id, workerId) : null
  if (!worker) fail(back, 'not_found')
  const today = tunisToday()
  const { data, error } = await sb()
    .from('site_worker_payments')
    .insert({ project_id: site.id, worker_id: workerId, kind: 'advance', amount, paid_on: today, week_end: weekEndOf(today), note: opt(form, 'note')?.slice(0, 300) ?? null, paid_by: session.userId })
    .select('ref')
    .single()
  if (error || !data) fail(screen, 'generic')
  await audit(session, 'site.worker_advance', 'project', site.id, { after: { ref: data!.ref, name: worker!.name, amount, via: 'tache' } })
  revalidatePath(`/${locale}/admin/chantiers/${site.id}/khlas`)
  done(back, 'advance_given', `#w-${workerId}`)
}

/** «خلّص الباقي»: الباقي ليه حتّى السبت (ولّا أقلّ)، خلاص واحد في الأسبوع — نفس حساب شاشة الخلاص */
export async function tachePayAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireTask(locale, 'khlas')
  const { session, site, back } = await crewSite(locale, form)
  const workerId = str(form, 'worker_id')
  const screen = page(locale, 'khlas', { chantier: site.id, ouvrier: workerId, ecran: 'payer' })
  const amount = money(str(form, 'amount'))
  if (amount === null) fail(screen, 'amount_invalid')
  if (!isUuid(workerId)) fail(back, 'not_found')
  const saturday = weekEndOf(tunisToday())
  const [worker, ledger] = await Promise.all([getWorker(site.id, workerId), getWorkerLedgers(site.id, workerId)])
  if (!worker) fail(back, 'not_found')
  const week = workerWeek(ledger.attendance, ledger.payments, saturday)
  if (week.paid > 0) fail(screen, 'worker_week_paid')
  if (amount! > payableOf(week)) fail(screen, 'worker_pay_over')
  const { data, error } = await sb()
    .from('site_worker_payments')
    .insert({ project_id: site.id, worker_id: workerId, kind: 'pay', amount, paid_on: tunisToday(), week_end: saturday, note: opt(form, 'note')?.slice(0, 300) ?? null, paid_by: session.userId })
    .select('ref')
    .single()
  if (error?.code === '23505') fail(screen, 'worker_week_paid')
  if (error || !data) fail(screen, 'generic')
  await audit(session, 'site.worker_pay', 'project', site.id, { after: { ref: data!.ref, name: worker!.name, amount, week_end: saturday, via: 'tache' } })
  revalidatePath(`/${locale}/admin/chantiers/${site.id}/khlas`)
  done(back, 'worker_paid', `#w-${workerId}`)
}

// ═════════════════════════════════════════════════ T5: طلب المادّة ← T7 ← الكميون

/** «في 15 ثانية»: مادّة من الأزرار، كمّية، وحدة، ونهار الحاجة — يوصل وحدو لشاشة المشتريات (T7) */
export async function tacheNeedAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const { session, scope } = await requireTask(locale, 'besoins')
  const site = await taskSite(scope, str(form, 'project_id'))
  if (!site) fail(page(locale, 'besoins'), 'site_out')
  const back = page(locale, 'besoins', { chantier: site!.id })
  const key = str(form, 'material_key')
  if (!isQuickMaterial(key)) fail(back, 'material_required')
  const unit = str(form, 'unit')
  if (!unitAllowed(key as Parameters<typeof unitAllowed>[0], unit)) fail(back, 'unit_invalid')
  const quantity = parseDecimal(str(form, 'quantity'))
  if (quantity === null || quantity <= 0 || quantity > NEED_QUANTITY_MAX) fail(back, 'quantity_invalid')
  const neededOn = str(form, 'needed_on')
  if (neededOn && (!isIsoDate(neededOn) || neededOn < tunisToday())) fail(back, 'date_bad')
  const w = equipeDict(locale).t5
  const other = str(form, 'other').replace(/\s+/g, ' ').slice(0, 120)
  if (key === 'autre' && other.length < 2) fail(back, 'material_text')
  const label = key === 'autre' ? other : w.materials[key as keyof typeof w.materials]
  const note = opt(form, 'note')?.slice(0, 400) ?? null
  const need = `${label} — ${quantity} ${unit}${note ? ` · ${note}` : ''}`.slice(0, 1000)

  const { data, error } = await sb()
    .from('site_needs')
    .insert({
      project_id: site!.id,
      need,
      needed_on: neededOn || null,
      delivery_address: site!.address?.slice(0, 300) ?? null,
      requested_by: session.userId,
      material_key: key,
      quantity: Math.round(quantity! * 1000) / 1000,
      unit,
    })
    .select('id, ref')
    .single()
  if (error || !data) fail(back, 'generic')
  await audit(session, 'site.need_send', 'project', site!.id, { after: { ref: data!.ref, material_key: key, quantity, unit, needed_on: neededOn || null, via: 'tache' } })
  touchTache(locale, 'achats')
  revalidatePath(`/${locale}/admin/achats`)
  done(back, 'need_sent', `#n-${data!.id}`)
}

/** «✓ وصلت للورشة»: الباقي من الطلبية يتسجّل استلام (نفس الاستلام متاع الورشة)، والطلب يولّي «وصلت» */
export async function tacheNeedArrivedAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const { session, scope } = await requireTask(locale, 'besoins')
  const site = await taskSite(scope, str(form, 'project_id'))
  if (!site) fail(page(locale, 'besoins'), 'site_out')
  const back = page(locale, 'besoins', { chantier: site!.id })
  const id = str(form, 'need_id')
  if (!isUuid(id)) fail(back, 'not_found')
  const { data: need } = await sb().from('site_needs').select('id, ref, order_id, arrived_at').eq('id', id).eq('project_id', site!.id).maybeSingle()
  if (!need) fail(back, 'not_found')
  if (!need!.order_id) fail(back, 'not_ordered')
  if (need!.arrived_at) done(back, 'need_arrived', `#n-${id}`)

  const order = await getSiteOrder(site!.id, need!.order_id as string)
  if (order && isAwaiting(order.status)) {
    const lines = order.lines.filter((l) => l.remaining > 0).map((l) => ({ item: l.id, quantity: l.remaining }))
    if (lines.length > 0) {
      const { error } = await sb().rpc('record_site_delivery', {
        p_project: site!.id,
        p_order: order.id,
        p_received_on: tunisToday(),
        p_note_no: null,
        p_note: need!.ref as string,
        p_lines: lines,
        p_actor: session.userId,
      })
      if (error) fail(back, 'generic')
    }
  }
  const { error } = await sb().from('site_needs').update({ arrived_at: new Date().toISOString(), arrived_by: session.userId }).eq('id', id).is('arrived_at', null)
  if (error) fail(back, 'generic')
  await audit(session, 'site.delivery', 'project', site!.id, { after: { ref: need!.ref, order_id: need!.order_id } })
  touchTache(locale, 'achats')
  done(back, 'need_arrived', `#n-${id}`)
}

// ═════════════════════════════════════════════════ T7: المشتريات

async function buyNeed(locale: Locale, form: FormData) {
  const { session, scope } = await requireTask(locale, 'achats')
  const id = str(form, 'need_id')
  const list = page(locale, 'achats')
  if (!isUuid(id)) fail(list, 'not_found')
  const { data: need } = await sb()
    .from('site_needs')
    .select('id, ref, project_id, need, status, quantity, unit, needed_on, material_key, order_id, transport_id, decided_at, delivery_address')
    .eq('id', id)
    .maybeSingle()
  if (!need) fail(list, 'not_found')
  const site = await taskSite(scope, need!.project_id as string)
  if (!site) fail(list, 'site_out')
  return { session, need: need as Record<string, unknown> & { id: string; ref: string; project_id: string; need: string; status: string }, site: site as TaskSite, list }
}

/**
 * «اختيار أحسن عرض بضغطة» ← بون كموند: سطر واحد (المادّة، الوحدة، الكمّية، السوم)، يتبعث للشريك (كيما «ابعث الطلبية»)،
 * والطلب يتقبل ويتربط بيه. السوم من سوم الشريك المصادق عليه في المنصّة (price_id)، ولّا مكتوب باليد لشريك مفعّل.
 */
export async function tacheOrderAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireTask(locale, 'achats')
  const { session, need, site, list } = await buyNeed(locale, form)
  const screen = page(locale, 'achats', { besoin: need.id })
  // «sent» من T5، ولّا «approved» من شاشة الإدارة القديمة وما تشراش بعد (بلا بون كموند)
  if ((need.status !== 'sent' && need.status !== 'approved') || need.order_id) fail(list, 'already_decided')
  // طلب قديم بلا كمّية ولا وحدة (نصّ حرّ): المشتريات تكمّلهم في نفس البون
  const given = need.quantity === null || !need.unit
  const quantity = given ? Number(str(form, 'quantity').replace(',', '.')) : Number(need.quantity)
  const unit = given ? str(form, 'unit') : String(need.unit ?? '')
  if (!(quantity > 0) || quantity > 1_000_000 || !unit) fail(screen, 'quantity_invalid')

  let supplierId = str(form, 'supplier_id')
  let materialId = str(form, 'material_id')
  let unitPrice: number | null
  let priceRef: string | null = null
  let taxMode = 'TTC'
  const priceId = str(form, 'price_id')
  if (priceId) {
    if (!isUuid(priceId)) fail(screen, 'not_found')
    const { data: price } = await sb()
      .from('material_prices')
      .select('id, material_id, supplier_id, unit_code, amount, tax_mode, status, price_type')
      .eq('id', priceId)
      .eq('status', 'validated')
      .eq('price_type', 'fournisseur')
      .maybeSingle()
    if (!price || price.unit_code !== unit) fail(screen, 'not_found')
    supplierId = price!.supplier_id as string
    materialId = price!.material_id as string
    unitPrice = Number(price!.amount)
    priceRef = price!.id as string
    taxMode = (price!.tax_mode as string) || 'TTC'
  } else {
    unitPrice = money(str(form, 'unit_price'), 10_000_000)
    if (unitPrice === null) fail(screen, 'price_invalid')
  }
  if (!isUuid(supplierId)) fail(screen, 'supplier_required')
  if (!isUuid(materialId)) fail(screen, 'material_required')
  const [{ data: supplier }, { data: material }, { data: unitRow }] = await Promise.all([
    sb().from('suppliers').select('id, status, company_name').eq('id', supplierId).maybeSingle(),
    sb().from('materials').select('id, status').eq('id', materialId).maybeSingle(),
    sb().from('material_units').select('code').eq('code', unit).maybeSingle(),
  ])
  if (!supplier || supplier.status !== 'active') fail(screen, 'supplier_inactive')
  if (!material || material.status !== 'validated') fail(screen, 'material_required')
  if (!unitRow) fail(screen, 'unit_invalid')

  const { data: order, error } = await sb()
    .from('purchase_orders')
    .insert({
      project_id: site.id,
      supplier_id: supplierId,
      tax_mode: taxMode,
      expected_date: (need.needed_on as string | null) ?? null,
      notes: `${need.ref} · ${need.need}`.slice(0, 1000),
      created_by: session.userId,
    })
    .select('id, ref')
    .single()
  if (error || !order) fail(screen, 'generic')
  const { error: itemError } = await sb()
    .from('purchase_order_items')
    .insert({ order_id: order!.id, material_id: materialId, unit_code: unit, quantity, unit_price: unitPrice, price_ref_id: priceRef })
  if (itemError) {
    await sb().from('purchase_orders').delete().eq('id', order!.id).eq('status', 'draft')
    fail(screen, 'generic')
  }
  // يتبعث للشريك (التزام على الميزانية) — كيما «ابعث» في شاشة الطلبية
  const { error: sendError } = await sb().from('purchase_orders').update({ status: 'sent', sent_by: session.userId, sent_at: new Date().toISOString() }).eq('id', order!.id).eq('status', 'draft')
  if (sendError) fail(screen, 'generic')
  const now = new Date().toISOString()
  const decided = need.status === 'sent' ? { status: 'approved', decided_by: session.userId, decided_at: now } : {}
  const { error: needError } = await sb()
    .from('site_needs')
    .update({ ...decided, ...(given ? { quantity, unit } : {}), order_id: order!.id, material_id: materialId, supplier_id: supplierId })
    .eq('id', need.id)
    .eq('status', need.status)
    .is('order_id', null)
  if (needError) fail(screen, 'generic')
  await audit(session, 'purchase.order_create', 'purchase_order', order!.id as string, { after: { ref: order!.ref, need: need.ref, supplier_id: supplierId, unit_price: unitPrice, quantity, via: 'tache' } })
  touchTache(locale, 'besoins')
  revalidatePath(`/${locale}/admin/achats`)
  done(page(locale, 'achats'), 'order_created', `#n-${need.id}`)
}

/** «تعيين الشاحنة»: نقلة مقرّرة (الناقل، النهار، السوم) مربوطة بالطلب — الشاف يشوف «الكميون في الطريق» */
export async function tacheTruckAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireTask(locale, 'achats')
  const { session, need, site, list } = await buyNeed(locale, form)
  const screen = page(locale, 'achats', { besoin: need.id, ecran: 'camion' })
  if (!need.order_id || need.transport_id) fail(list, 'already_decided')
  const carrier = str(form, 'carrier').replace(/\s+/g, ' ')
  if (carrier.length < 2 || carrier.length > 80) fail(screen, 'carrier_required')
  const date = str(form, 'needed_on')
  if (date && !isIsoDate(date)) fail(screen, 'date_bad')
  const priceRaw = str(form, 'price')
  const price = priceRaw ? money(priceRaw, 10_000_000) : null
  if (priceRaw && price === null) fail(screen, 'price_invalid')
  const { data: order } = await sb().from('purchase_orders').select('id, ref, suppliers(company_name)').eq('id', need.order_id as string).maybeSingle()
  const pickup = ((order?.suppliers as unknown as { company_name: string } | null)?.company_name ?? '—').padEnd(2, '—').slice(0, 300)
  const now = new Date().toISOString()
  const { data: transport, error } = await sb()
    .from('site_transports')
    .insert({
      project_id: site.id,
      load: `${need.ref} · ${need.need}`.slice(0, 600).padEnd(3, '.'),
      pickup,
      dropoff: (need.delivery_address as string | null) ?? site.address ?? null,
      needed_on: date || (need.needed_on as string | null) || null,
      carrier,
      price,
      status: 'approved',
      requested_by: session.userId,
      decided_by: session.userId,
      decided_at: now,
    })
    .select('id, ref')
    .single()
  if (error || !transport) fail(screen, 'generic')
  const { error: needError } = await sb().from('site_needs').update({ transport_id: transport!.id }).eq('id', need.id).is('transport_id', null)
  if (needError) fail(screen, 'generic')
  await audit(session, 'site.transport_approve', 'project', site.id, { after: { ref: transport!.ref, need: need.ref, order: order?.ref ?? null, carrier, via: 'tache' } })
  touchTache(locale, 'besoins')
  done(page(locale, 'achats'), 'truck_assigned', `#n-${need.id}`)
}

/** طلب ما يتشراش (مادّة موش متاعنا، طلب مكرّر…): يترفض بسبب يشوفو الشاف */
export async function tacheNeedRefuseAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireTask(locale, 'achats')
  const { session, need, list } = await buyNeed(locale, form)
  const screen = page(locale, 'achats', { besoin: need.id })
  if (need.status !== 'sent') fail(list, 'already_decided')
  const note = str(form, 'note')
  if (note.length < 3) fail(screen, 'reason_required')
  const { error } = await sb()
    .from('site_needs')
    .update({ status: 'refused', decided_by: session.userId, decided_at: new Date().toISOString(), decision_note: note.slice(0, 400) })
    .eq('id', need.id)
    .eq('status', 'sent')
  if (error) fail(screen, 'generic')
  await audit(session, 'site.need_refuse', 'project', need.project_id, { after: { ref: need.ref }, note })
  touchTache(locale, 'besoins')
  done(list, 'need_refused')
}

// ═════════════════════════════════════════════════ T6: تقرير الجمعة

/** المرحلة المكمّلة (واللي قبلها) تولّي 100 %، بتاريخها — شريط المراحل متاع الحريف يقراها */
async function completeStage(projectId: string, phaseCode: string, day: string, actorId: string): Promise<void> {
  const [phases, rows] = await Promise.all([getPhases(), getPhaseRows(projectId)])
  const upto = phases.findIndex((p) => p.code === phaseCode)
  if (upto < 0) return
  const now = new Date().toISOString()
  const updates = phases
    .slice(0, upto + 1)
    .map((p) => ({ p, row: rows.find((r) => r.phase_code === p.code) }))
    .filter(({ row }) => !row || Number(row.progress) < 100)
    .map(({ p, row }) => ({ project_id: projectId, phase_code: p.code, progress: 100, actual_date: row?.actual_date ?? day, updated_by: actorId, updated_at: now }))
  if (updates.length > 0) await sb().from('project_phase_progress').upsert(updates, { onConflict: 'project_id,phase_code' })
}

/** «تقرير جديد في حضيرتك»: لصاحب المشروع (نفس إشعار تقرير اليوم المصادق عليه) */
async function notifyClient(projectId: string, weekEnd: string): Promise<void> {
  const { data } = await sb().from('housing_requests').select('id, ref, created_at, citizens(user_id, users(status))').eq('project_id', projectId).order('created_at', { ascending: false })
  type Row = { id: string; ref: string; citizens: { user_id: string; users: { status: string } | null } | null }
  const seen = new Set<string>()
  for (const r of (data ?? []) as unknown as Row[]) {
    const user = r.citizens?.user_id
    if (!user || r.citizens?.users?.status !== 'active' || seen.has(user)) continue
    seen.add(user)
    await notifyUser(user, 'client_site_report', { ref: r.ref, date: weekEnd }, `/citoyen/chantier#jma-${weekEnd}`)
  }
}

async function publishWeekly(locale: Locale, id: string, projectId: string, phaseCode: string | null, weekEnd: string, actorId: string): Promise<void> {
  if (phaseCode) await completeStage(projectId, phaseCode, weekEnd, actorId)
  await notifyClient(projectId, weekEnd)
  revalidatePath(`/${locale}/citoyen/chantier`)
  revalidatePath(`/${locale}/admin/chantiers/${projectId}`)
  void id
}

/**
 * «ابعث التقرير لفضاء الحريف»: المرحلة المكمّلة (من مراحل القاعدة)، تصاور من التصوير الميداني (بلا إعادة رفع)، وسطرين.
 * يبان للحريف تحت نفس قاعدة تقرير اليوم: كي يصادق عليه اللي يصادق (موش من فريق الورشة) — وكان الكاتب هو نفسو يصادق،
 * يبان في الحين. تقرير واحد لكلّ ورشة في كلّ جمعة؛ اللي رجع للتصحيح يتعاود يتبعث.
 */
export async function tacheWeeklySendAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const { session, scope } = await requireTask(locale, 'rapport')
  const site = await taskSite(scope, str(form, 'project_id'))
  if (!site) fail(page(locale, 'rapport'), 'site_out')
  const back = page(locale, 'rapport', { chantier: site!.id })
  const phases = await getPhases()
  const phase = str(form, 'phase_code')
  if (!phases.some((p) => p.code === phase)) fail(back, 'phase_required')
  const summary = str(form, 'summary').replace(/[ \t]+/g, ' ')
  if (summary.length < WEEKLY_SUMMARY_MIN) fail(back, 'summary_short')
  const ids = [...new Set(form.getAll('media').map(String))].filter(isUuid)
  if (ids.length > WEEKLY_MEDIA_MAX) fail(back, 'too_many_photos')
  if (ids.length > 0) {
    const { data: media } = await sb().from('site_media').select('id').in('id', ids).eq('project_id', site!.id).eq('kind', 'photo').is('discarded_at', null)
    if ((media ?? []).length !== ids.length) fail(back, 'not_found')
  }
  const weekEnd = fridayOf(tunisToday())
  const validator = await validatesSite(session, site!.id)
  const now = new Date().toISOString()
  const row = {
    phase_code: phase,
    summary: summary.slice(0, WEEKLY_SUMMARY_MAX),
    media_ids: ids,
    status: validator ? 'validated' : 'sent',
    sent_by: session.userId,
    sent_at: now,
    decided_by: validator ? session.userId : null,
    decided_at: validator ? now : null,
    return_note: null,
  }
  const { data: existing } = await sb().from('site_weekly_reports').select('id, status').eq('project_id', site!.id).eq('week_end', weekEnd).maybeSingle()
  let id: string
  if (existing) {
    if (existing.status !== 'returned') fail(back, 'weekly_exists')
    const { error } = await sb().from('site_weekly_reports').update(row).eq('id', existing.id).eq('status', 'returned')
    if (error) fail(back, 'generic')
    id = existing.id as string
  } else {
    const { data, error } = await sb()
      .from('site_weekly_reports')
      .insert({ project_id: site!.id, week_end: weekEnd, ...row })
      .select('id')
      .single()
    if (error || !data) fail(back, error?.code === '23505' ? 'weekly_exists' : 'generic')
    id = data!.id as string
  }
  await audit(session, 'tache.weekly_send', 'project', site!.id, { after: { id, week_end: weekEnd, phase, photos: ids.length, status: row.status } })
  if (validator) await publishWeekly(locale, id, site!.id, phase, weekEnd, session.userId)
  else await notifyStaffExcept('sites.validate', 'staff.report_submitted', { site: site!.name, date: weekEnd }, `/tache/rapport?chantier=${site!.id}`, session.userId)
  touchTache(locale, 'rapport')
  done(back, validator ? 'weekly_published' : 'weekly_sent')
}

/** اللي يصادق: يورّي التقرير للحريف، ولّا يرجّعو للتصحيح بسبب يشوفو اللي كتبو */
export async function tacheWeeklyDecideAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const { session, scope } = await requireRapport(locale)
  const id = str(form, 'id')
  const to = str(form, 'to')
  if (!isUuid(id) || !['validated', 'returned'].includes(to)) fail(page(locale, 'rapport'), 'not_found')
  const { data: report } = await sb().from('site_weekly_reports').select('id, project_id, phase_code, week_end, status, sent_by').eq('id', id).maybeSingle()
  if (!report || !(await taskSite(scope, report.project_id as string))) fail(page(locale, 'rapport'), 'not_found')
  const back = page(locale, 'rapport', { chantier: report!.project_id as string })
  if (report!.status !== 'sent') fail(back, 'already_decided')
  if (!(await validatesSite(session, report!.project_id as string))) fail(back, 'not_validator')
  const note = str(form, 'note')
  if (to === 'returned' && note.length < 3) fail(back, 'reason_required')
  const { error } = await sb()
    .from('site_weekly_reports')
    .update({ status: to, decided_by: session.userId, decided_at: new Date().toISOString(), return_note: to === 'returned' ? note.slice(0, 400) : null })
    .eq('id', id)
    .eq('status', 'sent')
  if (error) fail(back, 'generic')
  await audit(session, to === 'validated' ? 'tache.weekly_validate' : 'tache.weekly_return', 'project', report!.project_id as string, { after: { id, week_end: report!.week_end }, note: to === 'returned' ? note : null })
  if (to === 'validated') await publishWeekly(locale, id, report!.project_id as string, report!.phase_code as string | null, report!.week_end as string, session.userId)
  else if (report!.sent_by) await notifyUser(report!.sent_by as string, 'site_report_returned', { note: note.slice(0, 200) }, `/tache/rapport?chantier=${report!.project_id}`)
  touchTache(locale, 'rapport')
  done(back, to === 'validated' ? 'weekly_validated' : 'weekly_returned')
}

// ═════════════════════════════════════════════════ T8: المتري والديفي

/** ملفّ يستنّى المتري: مسودّة، بلا ديفي ولا إصدار، ومشروعو مفتوح — غيرو ما يتبدّلش من هنا */
async function openMetre(locale: Locale, form: FormData) {
  const { session } = await requireTask(locale, 'devis')
  const id = str(form, 'metre_id')
  const list = page(locale, 'devis')
  if (!isUuid(id)) fail(list, 'not_found')
  const { data: metre } = await sb().from('metres').select('id, ref, project_id, status, estimate_id, version_id, projects(status, deleted_at)').eq('id', id).maybeSingle()
  const project = metre?.projects as unknown as { status: string; deleted_at: string | null } | null
  if (!metre || !project || project.status === 'archived' || project.deleted_at) fail(list, 'not_found')
  const back = page(locale, 'devis', { metre: id })
  // ميتري «خدمة» متاع إصدار ديفي (version_id) هو الديفي نفسو: ما يتبدّلش من هنا
  if (metre!.status !== 'draft' || metre!.estimate_id || metre!.version_id) fail(back, 'metre_frozen')
  return { session, metre: metre as { id: string; ref: string; project_id: string }, back }
}

/** الكمّيات الكلّ في ضغطة: q_<سطر> لسطور هذا المتري برك */
export async function tacheMetreQtyAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireTask(locale, 'devis')
  const { session, metre, back } = await openMetre(locale, form)
  const { data: lines } = await sb().from('metre_lines').select('id, quantity').eq('metre_id', metre.id)
  let changed = 0
  for (const line of (lines ?? []) as { id: string; quantity: number | null }[]) {
    const raw = form.get(`q_${line.id}`)
    if (typeof raw !== 'string') continue
    const text = raw.trim()
    const quantity = text === '' ? null : parseQuantity(text)
    if (text !== '' && quantity === null) fail(`${back}#l-${line.id}`, 'quantity_invalid')
    const before = line.quantity === null ? null : Number(line.quantity)
    if (before === quantity) continue
    const { error } = await sb().from('metre_lines').update({ quantity }).eq('id', line.id).eq('metre_id', metre.id)
    if (error) fail(back, error.message.includes('frozen') ? 'metre_frozen' : 'generic')
    changed++
  }
  if (changed > 0) await audit(session, 'tache.metre_quantities', 'metre', metre.id, { after: { ref: metre.ref, changed } })
  revalidatePath(`/${locale}/admin/metres/${metre.id}`)
  done(back, 'metre_saved', '#metre')
}

const lineOf = (locale: Locale, w: { id: string; code: string; work_category_id: string; name_ar: string; name_fr: string; unit: string }) => ({
  work_item_id: w.id,
  work_category_id: w.work_category_id,
  code: w.code,
  designation: (locale === 'fr' ? w.name_fr : w.name_ar).slice(0, 200),
  unit: w.unit,
})

async function upsertLine(locale: Locale, metreId: string, code: string, quantity: number, detail: string | null, source: string): Promise<'ok' | 'unknown' | 'error'> {
  const { data: w } = await sb().from('work_items').select('id, code, work_category_id, name_ar, name_fr, unit').eq('code', code).eq('is_active', true).maybeSingle()
  if (!w) return 'unknown'
  const { data: existing } = await sb().from('metre_lines').select('id').eq('metre_id', metreId).eq('code', w.code).maybeSingle()
  if (existing) {
    const { error } = await sb().from('metre_lines').update({ quantity, detail, source }).eq('id', existing.id)
    return error ? 'error' : 'ok'
  }
  const { data: last } = await sb().from('metre_lines').select('sort').eq('metre_id', metreId).order('sort', { ascending: false }).limit(1).maybeSingle()
  const { error } = await sb()
    .from('metre_lines')
    .insert({ metre_id: metreId, ...lineOf(locale, w as Parameters<typeof lineOf>[1]), quantity, detail, source, sort: ((last?.sort as number | undefined) ?? 0) + 10 })
  return error ? 'error' : 'ok'
}

/** بند من المكتبة برمزو، بكمّيتو */
export async function tacheMetreAddAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireTask(locale, 'devis')
  const { session, metre, back } = await openMetre(locale, form)
  const code = str(form, 'code').toUpperCase().replace(/\s+/g, '')
  const quantity = parseQuantity(str(form, 'quantity'))
  if (quantity === null) fail(`${back}#ajout`, 'quantity_invalid')
  const result = await upsertLine(locale, metre.id, code, quantity!, null, 'estime')
  if (result !== 'ok') fail(`${back}#ajout`, result === 'unknown' ? 'code_unknown' : 'generic')
  await audit(session, 'tache.metre_line', 'metre', metre.id, { after: { ref: metre.ref, code, quantity } })
  done(back, 'metre_line_added', '#metre')
}

/** لصق من Excel: «الرمز ← الكمّية ← كيفاش تحسبت ← المصدر» — نفس قراءة شاشة المتري */
export async function tacheMetrePasteAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireTask(locale, 'devis')
  const { session, metre, back } = await openMetre(locale, form)
  const { lines } = parsePastedMetre(str(form, 'text').slice(0, 200_000))
  let added = 0
  for (const line of lines.slice(0, METRE_LIMITS.pasteLines)) {
    const r = await upsertLine(locale, metre.id, line.code, line.quantity, line.detail?.slice(0, METRE_LIMITS.detail) ?? null, line.source)
    if (r === 'ok') added++
  }
  if (added === 0) fail(`${back}#ajout`, 'code_unknown')
  await audit(session, 'tache.metre_paste', 'metre', metre.id, { after: { ref: metre.ref, added } })
  done(back, 'metre_pasted', '#metre')
}

/** «سلّم الديفي للمدير للموافقة»: الملفّ يتعلّم مبعوث، واللي يصادق على الديفيات يتنبّه — التسعير والديفي عندو */
export async function tacheMetreSendAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireTask(locale, 'devis')
  const { session, metre, back } = await openMetre(locale, form)
  const { count } = await sb().from('metre_lines').select('id', { count: 'exact', head: true }).eq('metre_id', metre.id).gt('quantity', 0)
  if ((count ?? 0) === 0) fail(back, 'metre_empty')
  const { error } = await sb().from('metres').update({ submitted_at: new Date().toISOString(), submitted_by: session.userId }).eq('id', metre.id).eq('status', 'draft')
  if (error) fail(back, 'generic')
  await notifyStaffExcept('estimates.validate', 'staff.estimate_submitted', { ref: metre.ref }, `/admin/metres/${metre.id}`, session.userId)
  await audit(session, 'tache.metre_send', 'metre', metre.id, { after: { ref: metre.ref } })
  touchTache(locale, 'devis')
  done(back, 'metre_sent')
}

/**
 * «اطلب عهدة»: العهدة ما تكفيش خلاص السبت — طلب للإدارة بالناقص (نفس «طلب عهدة» في الحضيرة: طلب واحد يستنّى).
 * الفلوس ما تتحرّكش هنا: الإدارة هي اللي تعطي.
 */
export async function tacheFloatRequestAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireTask(locale, 'khlas')
  const { session, site, back } = await crewSite(locale, form)
  const amount = money(str(form, 'amount'), ADVANCE_REQUEST_MAX)
  if (amount === null) fail(back, 'amount_invalid')
  const reason = (opt(form, 'reason') ?? equipeDict(locale).t4.saturday).replace(/\s+/g, ' ').slice(0, ADVANCE_REQUEST_REASON_MAX)
  const { data, error } = await sb().from('site_advance_requests').insert({ project_id: site.id, user_id: session.userId, amount, reason }).select('id, ref').single()
  if (error?.code === '23505') fail(back, 'advance_request_pending')
  if (error || !data) fail(back, 'generic')
  await audit(session, 'site.advance_request', 'project', site.id, { after: { ref: data!.ref, amount, via: 'tache' } })
  revalidatePath(`/${locale}/admin/projets/${site.id}/budget`)
  done(back, 'advance_requested')
}
