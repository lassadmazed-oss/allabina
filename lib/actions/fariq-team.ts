'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import {
  cleanNews,
  cleanPrize,
  freezeBoard,
  isActionCode,
  isFinishedMonth,
  isMonthKey,
  monthStart,
  newsExcerpt,
  parsePoints,
  ranking,
  shiftMonth,
  starNewsText,
  starsOf,
  summarize,
} from '@/lib/fariq-team'
import { getActivity, getPointRules, getTeamMembers } from '@/lib/fariq-team-queries'
import { isUuid, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { fariqTeamDict } from '@/lib/i18n/fariq-team'
import { revalidatePath } from '@/lib/revalidate'
import { sb } from '@/lib/supabase'

/**
 * «الفريق» (12/12/2026): قواعد النقاط والأخبار — للّي عندو `staff.manage` برك (المدير). القراية للفريق الكلّ.
 */

const POINTS = (locale: string) => `/${locale}/admin/equipe/points`
const NEWS = (locale: string) => `/${locale}/admin/equipe/akhbar`
const ACTIVITY = (locale: string) => `/${locale}/admin/equipe/activite`

/** فعل ← نقاط: يتزاد ولّا يتبدّل */
export async function savePointRuleAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'staff.manage')
  const action = String(form.get('action') ?? '').trim()
  const points = parsePoints(form.get('points'))
  if (!isActionCode(action) || points === null) redirect(withFlash(POINTS(locale), 'err', 'rule_invalid'))
  const { data: before } = await sb().from('team_point_rules').select('points').eq('action', action).maybeSingle()
  const { error } = await sb()
    .from('team_point_rules')
    .upsert({ action, points, updated_by: session.userId }, { onConflict: 'action' })
  if (error) redirect(withFlash(POINTS(locale), 'err', 'failed'))
  await audit(session, 'staff.points_rule', 'team_point_rule', null, { before: before ?? null, after: { action, points } })
  revalidatePath(POINTS(locale))
  revalidatePath(ACTIVITY(locale))
  redirect(withFlash(POINTS(locale), 'ok', 'rule_saved'))
}

export async function removePointRuleAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'staff.manage')
  const action = String(form.get('action') ?? '').trim()
  if (!isActionCode(action)) redirect(withFlash(POINTS(locale), 'err', 'rule_invalid'))
  const { data: before } = await sb().from('team_point_rules').select('points').eq('action', action).maybeSingle()
  const { error } = await sb().from('team_point_rules').delete().eq('action', action)
  if (error) redirect(withFlash(POINTS(locale), 'err', 'failed'))
  await audit(session, 'staff.points_rule_remove', 'team_point_rule', null, { before: before ? { action, ...before } : null })
  revalidatePath(POINTS(locale))
  revalidatePath(ACTIVITY(locale))
  redirect(withFlash(POINTS(locale), 'ok', 'rule_removed'))
}

/**
 * الجرس (Saif، 12/12/2026: «build it»): خبر جديد ← إشعار لكلّ حساب فريق ماشي، بلا اللي كتبو. الضغط يحلّ الخبر بعينو.
 * الإشعار ما يكسرش النشر.
 */
async function notifyTeam(newsId: string, body: string, author: string): Promise<void> {
  try {
    const { data } = await sb().from('users').select('id').eq('kind', 'staff').eq('status', 'active').neq('id', author).limit(1000)
    const rows = (data ?? []).map((u) => ({
      user_id: u.id as string,
      kind: 'team_news',
      payload: { excerpt: newsExcerpt(body), news: newsId },
      link: `/admin/equipe/akhbar#news-${newsId}`,
    }))
    if (rows.length) await sb().from('notifications').insert(rows)
  } catch {
    // الإشعار ما يكسرش النشر
  }
}

/** خبر للفريق */
export async function postTeamNewsAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'staff.manage')
  const body = cleanNews(form.get('body'))
  if (!body) redirect(withFlash(NEWS(locale), 'err', 'news_invalid'))
  const { data, error } = await sb().from('team_news').insert({ author_id: session.userId, body }).select('id').single()
  if (error || !data) redirect(withFlash(NEWS(locale), 'err', 'failed'))
  await audit(session, 'staff.news', 'team_news', data.id as string, { after: { length: body.length } })
  await notifyTeam(data.id as string, body, session.userId)
  revalidatePath(NEWS(locale))
  redirect(withFlash(NEWS(locale), 'ok', 'news_posted'))
}

/** ثبّت / نحّي التثبيت / نحّي (الخبر يتخبّى، ما يتمسحش) */
export async function updateTeamNewsAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'staff.manage')
  const id = String(form.get('id') ?? '')
  const op = String(form.get('op') ?? '')
  if (!isUuid(id) || !['pin', 'unpin', 'remove'].includes(op)) redirect(withFlash(NEWS(locale), 'err', 'failed'))
  const patch = op === 'remove' ? { deleted_at: new Date().toISOString() } : { pinned: op === 'pin' }
  const { error } = await sb().from('team_news').update(patch).eq('id', id).is('deleted_at', null)
  if (error) redirect(withFlash(NEWS(locale), 'err', 'failed'))
  await audit(session, op === 'remove' ? 'staff.news_remove' : 'staff.news_pin', 'team_news', id, { after: patch })
  revalidatePath(NEWS(locale))
  redirect(withFlash(NEWS(locale), 'ok', op === 'remove' ? 'news_removed' : 'news_updated'))
}

/**
 * «سكّر الشهر» (Saif، 19/12/2026: «ابنيها بالنصيحتين» — المدير يسكّر بيدّو، الجائزة كلام برك): شهر وفى برك. الترتيب
 * يتحسب بالقواعد متاع توّا ويتسجّل كيما هو؛ الأوّل «نجم الشهر» يطلع في «أخبار الفريق» مع جرس للفريق الكلّ.
 */
export async function closeMonthAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'staff.manage')
  const ym = String(form.get('ym') ?? '')
  const prize = cleanPrize(form.get('prize'))
  if (!isFinishedMonth(ym) || prize === false) redirect(withFlash(POINTS(locale), 'err', 'month_invalid'))
  const { data: already } = await sb().from('team_months').select('ym').eq('ym', ym).maybeSingle()
  if (already) redirect(withFlash(POINTS(locale), 'err', 'month_closed'))

  const [members, rules] = await Promise.all([getTeamMembers(), getPointRules()])
  const rows = await getActivity(
    monthStart(ym),
    members.map((m) => m.id),
    monthStart(shiftMonth(ym, 1))
  )
  const board = freezeBoard(ranking(members, summarize(rows, rules)))
  const stars = starsOf(board)
  const { error } = await sb()
    .from('team_months')
    .insert({ ym, board, stars: stars.map((s) => s.id), prize, closed_by: session.userId })
  // زوز ضغطو في نفس الوقت: الثاني يلقى الشهر مسكّر
  if (error) redirect(withFlash(POINTS(locale), 'err', error.code === '23505' ? 'month_closed' : 'failed'))

  const body = starNewsText(fariqTeamDict(locale).stars, locale, ym, stars, prize)
  if (body) {
    const { data: news } = await sb().from('team_news').insert({ author_id: session.userId, body }).select('id').single()
    if (news) {
      await sb().from('team_months').update({ news_id: news.id }).eq('ym', ym)
      await notifyTeam(news.id as string, body, session.userId)
    }
  }
  await audit(session, 'staff.month_close', 'team_month', null, {
    after: { ym, stars: stars.map((s) => s.name), points: stars[0]?.points ?? 0, people: board.length, prize },
  })
  revalidatePath(POINTS(locale))
  revalidatePath(ACTIVITY(locale))
  revalidatePath(NEWS(locale))
  redirect(withFlash(`${POINTS(locale)}?m=${ym}`, 'ok', stars.length ? 'month_closed' : 'month_closed_nostar'))
}

/** «افتح الشهر من جديد»: آخر شهر مسكّر برك. الترتيب المسجّل يتنحّى، وخبر النجم يتخبّى (ما يتمسحش). */
export async function reopenMonthAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'staff.manage')
  const ym = String(form.get('ym') ?? '')
  if (!isMonthKey(ym)) redirect(withFlash(POINTS(locale), 'err', 'failed'))
  const { data: last } = await sb().from('team_months').select('ym, stars, prize, news_id').order('ym', { ascending: false }).limit(1).maybeSingle()
  if (!last || last.ym !== ym) redirect(withFlash(POINTS(locale), 'err', 'month_not_last'))
  const { error } = await sb().from('team_months').delete().eq('ym', ym)
  if (error) redirect(withFlash(POINTS(locale), 'err', 'failed'))
  if (last.news_id) await sb().from('team_news').update({ deleted_at: new Date().toISOString() }).eq('id', last.news_id).is('deleted_at', null)
  await audit(session, 'staff.month_reopen', 'team_month', null, {
    before: { ym, stars: ((last.stars as string[] | null) ?? []).length, prize: last.prize ?? null },
  })
  revalidatePath(POINTS(locale))
  revalidatePath(ACTIVITY(locale))
  revalidatePath(NEWS(locale))
  redirect(withFlash(`${POINTS(locale)}?m=${ym}`, 'ok', 'month_reopened'))
}
