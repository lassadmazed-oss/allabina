import 'server-only'
import { after } from 'next/server'
import type { Dict, Locale } from '@/lib/i18n'
import { needLink, notificationLine, requestRefOf, transportLink, type NotificationLine, type NotificationRow } from '@/lib/notifications'
import { flushNotificationEmails } from '@/lib/notify-emails'
import type { SpaceKey } from '@/lib/spaces'
import { sb } from '@/lib/supabase'

export type BellData = { unread: number; items: NotificationLine[] }

const COLUMNS = 'id, kind, request_id, payload, link, read_at, seen_at, created_at'

/**
 * الإشعار يهزّ للحاجة بعينها (03/12/2026): طلب سلعة ← شاشة الطلب، طلب نقلة ← شاشتو (lib/notifications.ts ·
 * requestRefOf). رحلة وحدة لكلّ جدول، وكان ما فمّاش حتّى إشعار من النوعين ما تصير حتّى رحلة. الطلب ما لقيناهوش
 * ← يقعد الرابط القديم.
 */
export async function withPreciseLinks<T extends Pick<NotificationRow, 'kind' | 'payload' | 'link'>>(rows: T[]): Promise<T[]> {
  const refs = { site_needs: new Set<string>(), site_transports: new Set<string>() }
  for (const row of rows) {
    const target = requestRefOf(row)
    if (target) refs[target.table].add(target.ref)
  }
  if (refs.site_needs.size === 0 && refs.site_transports.size === 0) return rows
  type Target = { id: string; ref: string; project_id: string }
  const read = (table: keyof typeof refs) =>
    refs[table].size === 0
      ? Promise.resolve([] as Target[])
      : sb()
          .from(table)
          .select('id, ref, project_id')
          .in('ref', [...refs[table]])
          .then((r) => (r.data ?? []) as Target[])
  const [needs, transports] = await Promise.all([read('site_needs'), read('site_transports')])
  const links = new Map<string, string>([...needs.map((x) => [`site_needs:${x.ref}`, needLink(x)] as const), ...transports.map((x) => [`site_transports:${x.ref}`, transportLink(x)] as const)])
  return rows.map((row) => {
    const target = requestRefOf(row)
    const link = target ? links.get(`${target.table}:${target.ref}`) : undefined
    // «امشي خوذ السلعة من …» (الشراءات، القطعة 3أ): نفس الشاشة، على بطاقة الشركة
    const pickup = row.kind === 'site_need_decided' && (row.payload?.status === 'pickup' || row.payload?.status === 'coming')
    return link ? { ...row, link: pickup ? `${link}#pickup` : link } : row
  })
}

/**
 * جرس صاحب الحساب في فضاء من فضاءاتو: آخر إشعاراتو في هالفضاء وكم منها لم يُقرأ. يُقرأ بمعرّف الجلسة وحده.
 * كلّ فضاء وحدو (صاحب المشروع، 04/12/2026: «الجرس كلّ فضاء وحدو»): الفضاء خانة تتحسب في القاعدة من نوع الإشعار
 * ورابطو (20270318140000_notifs_espace.sql). وبعد الصفحة يُبعث ما ينتظر في طابور الإيميلات (`after`): لا يُبطئ الصفحة.
 */
export async function getBell(userId: string, t: Dict, locale: Locale, space: SpaceKey, limit = 8): Promise<BellData> {
  const [{ data }, { count }] = await Promise.all([
    sb().from('notifications').select(COLUMNS).eq('user_id', userId).eq('space', space).order('created_at', { ascending: false }).limit(limit),
    sb().from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('space', space).is('read_at', null),
  ])
  after(() => flushNotificationEmails())
  const rows = await withPreciseLinks((data ?? []) as NotificationRow[])
  return { unread: count ?? 0, items: rows.map((n) => notificationLine(n, t, locale)) }
}

export async function getMyNotifications(userId: string, t: Dict, locale: Locale, space: SpaceKey, limit = 60): Promise<NotificationLine[]> {
  const { data } = await sb().from('notifications').select(COLUMNS).eq('user_id', userId).eq('space', space).order('created_at', { ascending: false }).limit(limit)
  const rows = await withPreciseLinks((data ?? []) as NotificationRow[])
  return rows.map((n) => notificationLine(n, t, locale))
}

/**
 * اللي ما تقراش في الفضاءات الأخرى متاع نفس الحساب: رقم صغير على بابها في «فضاءاتك»، باش الجرس اللي ولّى لكلّ فضاء
 * وحدو ما يخبّيش حاجة. فضاء وحيد ← حتّى رحلة.
 */
export async function getUnreadElsewhere(userId: string, current: SpaceKey, spaces: readonly SpaceKey[]): Promise<Partial<Record<SpaceKey, number>>> {
  return getUnreadBySpace(userId, spaces.filter((s) => s !== current))
}

/** «فضاءاتك» (09/12/2026): what is unread in each of these spaces — the chooser has no current space */
export async function getUnreadBySpace(userId: string, spaces: readonly SpaceKey[]): Promise<Partial<Record<SpaceKey, number>>> {
  if (spaces.length === 0) return {}
  const counts = await Promise.all(
    spaces.map((s) =>
      sb()
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('space', s)
        .is('read_at', null)
        .then((r) => [s, r.count ?? 0] as const)
    )
  )
  return Object.fromEntries(counts.filter(([, n]) => n > 0))
}

/** إشعار وحدو لصاحبو، برابطو الدقيق — ولّا null (إشعار غيرو كيما اللي ما يتلقاش) */
export async function getMyNotification(userId: string, id: number): Promise<NotificationRow | null> {
  const { data } = await sb().from('notifications').select(COLUMNS).eq('id', id).eq('user_id', userId).maybeSingle()
  if (!data) return null
  const [row] = await withPreciseLinks([data as NotificationRow])
  return row
}

/** النافذة طلعت وحدها بيه: ما تطلعش وحدها مرّة أخرى عليه (يقعد ما تقراش، والرقم على الجرس يقعد) */
export async function markMyNotificationSeen(userId: string, id: number): Promise<void> {
  await sb().from('notifications').update({ seen_at: new Date().toISOString() }).eq('id', id).eq('user_id', userId).is('seen_at', null)
}

/** يتعلّم مقروء (ويتحسب شافو): إشعار صاحب الجلسة وحدو، ومازال ما تقراش */
export async function markMyNotificationRead(userId: string, id: number): Promise<void> {
  const now = new Date().toISOString()
  await Promise.all([
    sb().from('notifications').update({ read_at: now }).eq('id', id).eq('user_id', userId).is('read_at', null),
    sb().from('notifications').update({ seen_at: now }).eq('id', id).eq('user_id', userId).is('seen_at', null),
  ])
}
