import 'server-only'
import { cache } from 'react'
import { WIN_ACTIONS, type ActivityRow, type PointRule } from '@/lib/fariq-team'
import { sb } from '@/lib/supabase'

/**
 * «الفريق» — قراءات النشاط والنقاط والأخبار (12/12/2026). الفريق صغير (عشرات) والسجلّ متاع شهر بالآلاف:
 * نقراو السطور ونحسبو في الذاكرة (lib/fariq-team.ts).
 */

export type TeamMember = { id: string; name: string; roles: { ar: string; fr: string }[] }

/** حسابات الفريق الماشية، بأدوارها */
export const getTeamMembers = cache(async (): Promise<TeamMember[]> => {
  const { data, error } = await sb()
    .from('users')
    .select('id, full_name, user_roles!user_roles_user_id_fkey(roles(name_ar, name_fr))')
    .eq('kind', 'staff')
    .eq('status', 'active')
    .limit(500)
  if (error) throw new Error(error.message)
  return (data ?? []).map((u) => {
    const roles = ((u.user_roles ?? []) as unknown as { roles: { name_ar: string; name_fr: string | null } | null }[])
      .map((r) => r.roles)
      .filter((r): r is { name_ar: string; name_fr: string | null } => !!r)
      .map((r) => ({ ar: r.name_ar, fr: r.name_fr || r.name_ar }))
    return { id: u.id as string, name: (u.full_name as string | null)?.trim() || '—', roles }
  })
})

export type ActivityEntry = ActivityRow & { id: string; entity: string | null; entity_id: string | null; note: string | null }

/** أفعال الفريق من وقت لتوّا، الأحدث قبل (حدّ 5000 — شهر خدمة بالبرشا) */
export async function getActivity(since: string, actorIds: readonly string[]): Promise<ActivityEntry[]> {
  if (actorIds.length === 0) return []
  const { data, error } = await sb()
    .from('audit_logs')
    .select('id, actor_id, action, entity, entity_id, note, created_at')
    .gte('created_at', since)
    .in('actor_id', actorIds as string[])
    .order('created_at', { ascending: false })
    .limit(5000)
  if (error) throw new Error(error.message)
  return (data ?? []) as ActivityEntry[]
}

export const getPointRules = cache(async (): Promise<PointRule[]> => {
  const { data, error } = await sb().from('team_point_rules').select('action, points').order('points', { ascending: false }).limit(500)
  if (error) throw new Error(error.message)
  return (data ?? []) as PointRule[]
})

export type NewsItem = { id: string; body: string; pinned: boolean; created_at: string; author: string | null }

export async function getTeamNews(): Promise<NewsItem[]> {
  const { data, error } = await sb()
    .from('team_news')
    .select('id, body, pinned, created_at, author:users!team_news_author_id_fkey(full_name)')
    .is('deleted_at', null)
    .order('pinned', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(60)
  if (error) throw new Error(error.message)
  return (data ?? []).map((n) => ({
    id: n.id as string,
    body: n.body as string,
    pinned: n.pinned as boolean,
    created_at: n.created_at as string,
    author: ((n.author as unknown as { full_name: string | null } | null)?.full_name ?? null) || null,
  }))
}

export type Win = { id: string; action: string; actor_id: string | null; actor_label: string | null; created_at: string; note: string | null }

/** الإنجازات (WIN_ACTIONS) من وقت لتوّا */
export async function getWins(since: string): Promise<Win[]> {
  const { data, error } = await sb()
    .from('audit_logs')
    .select('id, action, actor_id, actor_label, note, created_at')
    .in('action', WIN_ACTIONS as unknown as string[])
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(60)
  if (error) throw new Error(error.message)
  return (data ?? []) as Win[]
}
