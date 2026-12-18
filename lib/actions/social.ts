'use server'

import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { siteUrl } from '@/lib/emails'
import { isUuid, str, withFlash } from '@/lib/form'
import { toLocale, type Locale } from '@/lib/i18n'
import { revalidatePath } from '@/lib/revalidate'
import { recentInstagramMedia } from '@/lib/meta'
import { bodyOk, generateBody, isChannel, isTab, matchInstagramPost, parseSchedule, postUrlOk, statusFromResults, toPage, type Channel, type ResultStatus, type Tab } from '@/lib/social'
import { claimPost, publishClaimed } from '@/lib/social-publish'
import { getSocialPost } from '@/lib/social-queries'
import { sb } from '@/lib/supabase'

/**
 * المنشورات (30/11/2026، «وانا نبرو فيها ولا نصلح فيها ولا نزيدها ولا نمنجلها»): مسؤول النشر (media.publish)
 * يصلّح النصّ لكلّ شبكة، يختار الشبكات، يصادق وينشر توّا ولّا يبرمج، يرفض، يكمّل بيدو شبكة ناقصة (تيك توك)،
 * ولّا يعاود اللي فشلت.
 */

/** `n`: الصفحة اللي جات منها الاستمارة (10 في الصفحة، 03/12/2026) — كي نرجعو لنفس التبويب برك */
const page = (locale: Locale, tab: Tab, id?: string, n = 1): string => `/${locale}/admin/publications?tab=${tab}${n > 1 ? `&page=${n}` : ''}${id ? `#p-${id}` : ''}`
const pageNo = (form: FormData): number => toPage(str(form, 'page'))
const tabOf = (form: FormData, fallback: Tab): Tab => {
  const t = str(form, 'tab')
  return isTab(t) ? t : fallback
}

async function postOf(form: FormData, locale: Locale, tab: Tab) {
  const id = str(form, 'post_id')
  if (!isUuid(id)) redirect(withFlash(page(locale, tab, undefined, pageNo(form)), 'err', 'not_found'))
  const post = await getSocialPost(id)
  if (!post || !post.source) redirect(withFlash(page(locale, tab, undefined, pageNo(form)), 'err', 'not_found'))
  return post
}

function touch(locale: Locale): void {
  revalidatePath(`/${locale}/admin/publications`)
  revalidatePath(`/${locale}/admin`, 'layout')
}

/**
 * النشر ورا الجواب (السرعة 6، 03/12/2026 — «مازال رزين ياسر»): فيسبوك وإنستغرام يجيبو التصاور من الموقع،
 * وإنستغرام يحضّر الحاوية — حتّى دقيقة كاملة، والزرّ كان يستنّى (سجلّ Vercel: طلب وقف بعد 60 ثانية). توّا
 * الزرّ يرجع في الحين على «الطابور» بـ«يتنشر…»، والنشر يكمّل وحدو؛ الصفحة تتجدّد وحدها حتّى تطلع النتيجة.
 */
function publishLater(postId: string, actorId: string): void {
  after(() => publishClaimed(postId, actorId).catch((e) => console.error('social publish', postId, e)))
}

/** «سجّل النصّ» لشبكة وحدة. نفس النصّ المولَّد ← يرجع «مولَّد» (يتبدّل وحدو كي تتبدّل القصّة) */
export async function saveSocialTextAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'media.publish')
  const tab = tabOf(form, 'review')
  const n = pageNo(form)
  const post = await postOf(form, locale, tab)
  const channel = str(form, 'channel')
  if (!isChannel(channel)) redirect(withFlash(page(locale, tab, post.id, n), 'err', 'generic'))
  if (!['pending', 'scheduled', 'partial'].includes(post.status)) redirect(withFlash(page(locale, tab, post.id, n), 'err', 'social_locked'))
  const text = String(form.get('body') ?? '').replace(/\r\n/g, '\n').trim()
  if (!bodyOk(text)) redirect(withFlash(page(locale, tab, post.id, n), 'err', 'social_text'))
  const generated = generateBody(post.source!, channel, post.ref, siteUrl())
  const { error } = await sb()
    .from('social_posts')
    .update({ [`body_${channel}`]: text === generated ? null : text, edited_by: actor.userId, edited_at: new Date().toISOString() })
    .eq('id', post.id)
  if (error) redirect(withFlash(page(locale, tab, post.id, n), 'err', 'generic'))
  await audit(actor, 'social.edit', 'social_posts', post.id, { after: { channel } })
  touch(locale)
  redirect(withFlash(page(locale, tab, post.id, n), 'ok', 'social_text_saved'))
}

/** «صادق وانشر»: الشبكات المختارة، وتوّا ولّا في الوقت المبرمج */
export async function approveSocialAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'media.publish')
  const post = await postOf(form, locale, 'review')
  const n = pageNo(form)
  if (post.status !== 'pending') redirect(withFlash(page(locale, 'review', post.id, n), 'err', 'social_locked'))
  // شريك جديد: لازم يكون ظاهر في الموقع (فعّال وعندو باك يخدم)، وإلّا الرابط والتصاور ما يتحلّوش للناس
  if (post.source?.kind === 'partner' && !post.source.visible) redirect(withFlash(page(locale, 'review', post.id, n), 'err', 'social_partner_hidden'))
  const channels = [...new Set(form.getAll('channels').map(String))].filter(isChannel)
  if (channels.length === 0) redirect(withFlash(page(locale, 'review', post.id, n), 'err', 'social_channels'))
  const when = parseSchedule(str(form, 'scheduled_for'))
  if (!when.ok) redirect(withFlash(page(locale, 'review', post.id, n), 'err', 'social_schedule'))
  const at = when.at
  const now = new Date().toISOString()
  const { data: updated, error } = await sb()
    .from('social_posts')
    .update({ status: 'scheduled', channels, scheduled_for: at ? at.toISOString() : now, decided_by: actor.userId, decided_at: now, refuse_reason: null })
    .eq('id', post.id)
    .eq('status', 'pending')
    .select('id')
    .maybeSingle()
  if (error || !updated) redirect(withFlash(page(locale, 'review', post.id, n), 'err', 'social_locked'))
  await audit(actor, 'social.approve', 'social_posts', post.id, { after: { channels, scheduled_for: at?.toISOString() ?? null } })
  if (at) {
    touch(locale)
    redirect(withFlash(page(locale, 'queue', post.id), 'ok', 'social_scheduled'))
  }
  // الكرون ينجّم يكون خذاه في نفس اللحظة (وقتو جا): هو اللي ينشر، والنتيجة وحدة
  if (await claimPost(post.id)) publishLater(post.id, actor.userId)
  touch(locale)
  redirect(withFlash(page(locale, 'queue', post.id), 'ok', 'social_publishing'))
}

/** «ارفض» (بسبب اختياري) */
export async function refuseSocialAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'media.publish')
  const post = await postOf(form, locale, 'review')
  const n = pageNo(form)
  const reason = str(form, 'reason').slice(0, 300) || null
  const { data: updated } = await sb()
    .from('social_posts')
    .update({ status: 'refused', refuse_reason: reason, decided_by: actor.userId, decided_at: new Date().toISOString(), scheduled_for: null })
    .eq('id', post.id)
    .in('status', ['pending', 'scheduled'])
    .select('id')
    .maybeSingle()
  if (!updated) redirect(withFlash(page(locale, 'review', post.id, n), 'err', 'social_locked'))
  await audit(actor, 'social.refuse', 'social_posts', post.id, { after: { reason } })
  touch(locale)
  redirect(withFlash(page(locale, 'review', undefined, n), 'ok', 'social_refused'))
}

/** «رجّعها للمصادقة»: من المرفوضة، ولّا مبرمج نحبّو نبدّلو قبل وقتو */
export async function reopenSocialAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'media.publish')
  const tab = tabOf(form, 'refused')
  const post = await postOf(form, locale, tab)
  const { data: updated } = await sb()
    .from('social_posts')
    .update({ status: 'pending', scheduled_for: null, refuse_reason: null, decided_by: null, decided_at: null })
    .eq('id', post.id)
    .in('status', ['refused', 'scheduled'])
    .select('id')
    .maybeSingle()
  if (!updated) redirect(withFlash(page(locale, tab, post.id, pageNo(form)), 'err', 'social_locked'))
  await audit(actor, 'social.reopen', 'social_posts', post.id)
  touch(locale)
  redirect(withFlash(page(locale, 'review', post.id), 'ok', 'social_reopened'))
}

/** «عاود»: الشبكات اللي فشلت (ولّا اللي تستنّى الربط بعد ما تربط) */
export async function retrySocialAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'media.publish')
  const post = await postOf(form, locale, 'queue')
  const n = pageNo(form)
  if (post.status !== 'partial') redirect(withFlash(page(locale, 'queue', post.id, n), 'err', 'social_locked'))
  if (!(await claimPost(post.id))) redirect(withFlash(page(locale, 'queue', post.id, n), 'err', 'social_locked'))
  await audit(actor, 'social.retry', 'social_posts', post.id, { after: { status: 'publishing' } })
  publishLater(post.id, actor.userId)
  touch(locale)
  redirect(withFlash(page(locale, 'queue', post.id, n), 'ok', 'social_publishing'))
}

/** «نشرتها بيدي»: رابط المنشور على الشبكة (تيك توك، ولّا شبكة ما تربطتش) */
export async function markSocialDoneAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'media.publish')
  const post = await postOf(form, locale, 'queue')
  const n = pageNo(form)
  const channel = str(form, 'channel')
  const url = str(form, 'url')
  if (!isChannel(channel) || !post.channels.includes(channel)) redirect(withFlash(page(locale, 'queue', post.id, n), 'err', 'generic'))
  if (!postUrlOk(channel, url) || url.length > 500) redirect(withFlash(page(locale, 'queue', post.id, n), 'err', 'social_url'))
  if (!['partial', 'published'].includes(post.status)) redirect(withFlash(page(locale, 'queue', post.id, n), 'err', 'social_locked'))
  const { error } = await sb()
    .from('social_post_results')
    .upsert(
      { post_id: post.id, channel, status: 'done', manual_reason: null, url, error: null, done_by: actor.userId, done_at: new Date().toISOString() },
      { onConflict: 'post_id,channel' },
    )
  if (error) redirect(withFlash(page(locale, 'queue', post.id, n), 'err', 'generic'))
  // فيديو نهائي: الرابط يتسجّل زادة في «المونتاج والنشر» (media_posts، 300 حرف على الأكثر)
  if (post.video && url.length <= 300) {
    const { error: montage } = await sb()
      .from('media_posts')
      .upsert({ media_id: post.video.id, network: channel, url, via_api: false, external_id: null, status: 'done', posted_by: actor.userId, posted_at: new Date().toISOString() }, { onConflict: 'media_id,network' })
    if (montage) console.error('social montage link', montage.message)
  }
  const { data: rows } = await sb().from('social_post_results').select('channel, status').eq('post_id', post.id)
  const chosen = ((rows ?? []) as { channel: Channel; status: ResultStatus }[]).filter((r) => post.channels.includes(r.channel))
  const status = statusFromResults(chosen)
  await sb().from('social_posts').update({ status }).eq('id', post.id)
  await audit(actor, 'social.manual_done', 'social_posts', post.id, { after: { channel, url } })
  touch(locale)
  redirect(withFlash(status === 'published' ? page(locale, 'published', post.id) : page(locale, 'queue', post.id, n), 'ok', 'social_link_saved'))
}

/**
 * «ثبّت في إنستغرام» (18/12/2026): النتائج اللي فشلت في إنستغرام والمنشور طالع (إنستغرام رجّع غلطة وقت النشر).
 * نقراو آخر 100 منشور في الحساب، ونقارنو بالنصّ ووقت المحاولة (نصف ساعة قبل وبعد). اللي لقيناه ← «تنشر» برابطو
 * ووقت نشرو الحقيقي؛ الباقي يقعد «فشل». كلّ منشور إنستغرام يتحسب مرّة برك.
 */
export async function confirmInstagramAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'media.publish')
  const back = page(locale, 'queue', undefined, pageNo(form))
  const { data: failed } = await sb().from('social_post_results').select('post_id, updated_at').eq('channel', 'instagram').eq('status', 'failed').order('updated_at').limit(60)
  const rows = (failed ?? []) as { post_id: string; updated_at: string }[]
  if (rows.length === 0) redirect(withFlash(back, 'ok', 'ig_confirm_none'))
  const media = await recentInstagramMedia(100)
  if (!media.ok) redirect(withFlash(back, 'err', 'ig_confirm_failed'))
  const { data: linked } = await sb().from('social_post_results').select('external_id').eq('channel', 'instagram').eq('status', 'done').not('external_id', 'is', null)
  const taken = new Set(((linked ?? []) as { external_id: string }[]).map((r) => r.external_id))
  const fixed: string[] = []
  for (const row of rows) {
    const post = await getSocialPost(row.post_id)
    if (!post?.source || !['partial', 'published'].includes(post.status)) continue
    const body = post.bodies.instagram ?? generateBody(post.source, 'instagram', post.ref, siteUrl())
    const at = Date.parse(row.updated_at)
    const found = matchInstagramPost(body, media.data, { from: new Date(at - 30 * 60_000), to: new Date(at + 30 * 60_000) }, taken)
    if (!found?.permalink || found.permalink.length > 500) continue
    taken.add(found.id)
    const { error } = await sb()
      .from('social_post_results')
      .update({ status: 'done', url: found.permalink, external_id: found.id, error: null, done_by: actor.userId, done_at: found.timestamp && Number.isFinite(Date.parse(found.timestamp)) ? new Date(found.timestamp).toISOString() : row.updated_at })
      .eq('post_id', post.id)
      .eq('channel', 'instagram')
      .eq('status', 'failed')
    if (error) {
      console.error('social instagram confirm', post.ref, error.message)
      continue
    }
    const { data: results } = await sb().from('social_post_results').select('channel, status').eq('post_id', post.id)
    const chosen = ((results ?? []) as { channel: Channel; status: ResultStatus }[]).filter((r) => post.channels.includes(r.channel))
    await sb().from('social_posts').update({ status: statusFromResults(chosen) }).eq('id', post.id)
    fixed.push(post.ref)
  }
  await audit(actor, 'social.instagram_confirm', 'social_posts', null, { after: { checked: rows.length, fixed } })
  touch(locale)
  redirect(withFlash(back, 'ok', fixed.length > 0 ? 'ig_confirmed' : 'ig_confirm_none'))
}
