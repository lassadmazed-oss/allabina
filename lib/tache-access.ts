import 'server-only'
import { redirect } from 'next/navigation'
import { getSession, type Session } from '@/lib/auth'
import type { Locale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'
import { inScope, myTaches, scopeOf, type TacheKey, type TaskScope } from '@/lib/tache'

/**
 * باب المهام بالكعبة في الخادم (07/12/2026). كلّ شاشة /tache/<مهمّة> وكلّ عملية متاعها تبدا بـ `requireTask`: الجلسة،
 * ثمّ المهمّة مخزّنة لهذا الشخص (ولّا هو المدير)، ثمّ الورشة في نطاقها. الصلاحيات العامّة ما تتبدّلش ولا تتقرا هنا:
 * المهمّة تفتح شاشتها برك — ما تفتح حتّى باب في الإدارة.
 */

/** فضاء المهام: أيّ صاحب حساب (المهام تتعطى حتّى لحساب عادي) — الكلمة المؤقّتة تتبدّل قبل كلّ شيء */
export async function requireTaskSpace(locale: Locale): Promise<Session> {
  const session = await getSession()
  if (!session) redirect(`/${locale}/connexion`)
  if (session.mustChangePassword && session.kind === 'staff') redirect(`/${locale}/admin/compte`)
  return session
}

/** هذي المهمّة لهذا الشخص، ووين يخدمها — غيرو يرجع لشاشات مهامو */
export async function requireTask(locale: Locale, key: TacheKey): Promise<{ session: Session; scope: TaskScope }> {
  const session = await requireTaskSpace(locale)
  const scope = scopeOf(session, key)
  if (!scope) redirect(`/${locale}/tache`)
  return { session, scope }
}

/**
 * T6 «تقرير الجمعة»: صاحب المهمّة يكتب؛ واللي يصادق على تقارير الورشات (صلاحيتو الموجودة «يصادق») يدخل للشاشة
 * يصادق ولّا يرجّع برك — كيما تقرير اليوم. بطاقة الورشة في الإدارة تحلّها بـ?chantier=…
 */
export async function requireRapport(locale: Locale): Promise<{ session: Session; scope: TaskScope; writes: boolean }> {
  const session = await requireTaskSpace(locale)
  const scope = scopeOf(session, 'rapport')
  if (scope) return { session, scope, writes: true }
  if (session.kind === 'staff' && session.permissions.has('sites.validate')) return { session, scope: 'all', writes: false }
  redirect(`/${locale}/tache`)
}

/** يصادق على تقارير هذي الورشة: عندو «يصادق» وموش في فريقها (نفس قاعدة lib/sites.ts · accessOf، 28/11/2026) */
export async function validatesSite(session: Session, projectId: string): Promise<boolean> {
  if (session.kind !== 'staff' || !session.permissions.has('sites.validate')) return false
  const { data } = await sb().from('project_members').select('user_id').eq('project_id', projectId).eq('user_id', session.userId).maybeSingle()
  return !data
}

/** الورشة في نطاق المهمّة؟ (المعرّف من النموذج ما يتصدّقش وحدو) */
export const siteInScope = (scope: TaskScope, projectId: string): boolean => inScope(scope, projectId)

export type TaskSite = { id: string; ref: string; name: string; status: string; address: string | null }

/** ورشات المهمّة: المفتوحة (موش مؤرشفة ولا في سلّة المحذوفات)، في نطاقها */
export async function taskSites(scope: TaskScope): Promise<TaskSite[]> {
  if (scope !== 'all' && scope.length === 0) return []
  let query = sb().from('projects').select('id, ref, name, status, address').neq('status', 'archived').is('deleted_at', null)
  if (scope !== 'all') query = query.in('id', [...scope])
  const { data } = await query.order('created_at', { ascending: false }).limit(200)
  return (data ?? []) as TaskSite[]
}

/** الورشة المختارة (?chantier=…): في النطاق ومفتوحة — ولّا الأولى، ولّا لا شيء */
export function pickSite(sites: readonly TaskSite[], wanted: string | undefined): TaskSite | null {
  return sites.find((s) => s.id === wanted) ?? sites[0] ?? null
}

/** ورشة واحدة لعملية: في النطاق ومفتوحة — ولّا null */
export async function taskSite(scope: TaskScope, projectId: string): Promise<TaskSite | null> {
  if (!/^[0-9a-f-]{36}$/i.test(projectId) || !inScope(scope, projectId)) return null
  const { data } = await sb().from('projects').select('id, ref, name, status, address').eq('id', projectId).neq('status', 'archived').is('deleted_at', null).maybeSingle()
  return (data as TaskSite | null) ?? null
}

/** عدد شاشات هذا الشخص (المدير الثمانية) — للرأس والمعاينة */
export const taskCount = (session: Session): number => myTaches(session).length
