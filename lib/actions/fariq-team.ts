'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { cleanNews, isActionCode, newsExcerpt, parsePoints } from '@/lib/fariq-team'
import { isUuid, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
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
