import 'server-only'
import { after } from 'next/server'
import type { Dict, Locale } from '@/lib/i18n'
import { notificationLine, type NotificationLine, type NotificationRow } from '@/lib/notifications'
import { flushNotificationEmails } from '@/lib/notify-emails'
import { sb } from '@/lib/supabase'

export type BellData = { unread: number; items: NotificationLine[] }

/**
 * جرس صاحب الحساب: آخر إشعاراته وكم منها لم يُقرأ. يُقرأ بمعرّف الجلسة وحده.
 * وبعد الصفحة يُبعث ما ينتظر في طابور الإيميلات (`after`): لا يُبطئ الصفحة.
 */
export async function getBell(userId: string, t: Dict, locale: Locale, limit = 8): Promise<BellData> {
  const [{ data }, { count }] = await Promise.all([
    sb().from('notifications').select('id, kind, request_id, payload, link, read_at, seen_at, created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(limit),
    sb().from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', userId).is('read_at', null),
  ])
  after(() => flushNotificationEmails())
  return { unread: count ?? 0, items: ((data ?? []) as NotificationRow[]).map((n) => notificationLine(n, t, locale)) }
}

export async function getMyNotifications(userId: string, t: Dict, locale: Locale, limit = 60): Promise<NotificationLine[]> {
  const { data } = await sb().from('notifications').select('id, kind, request_id, payload, link, read_at, seen_at, created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(limit)
  return ((data ?? []) as NotificationRow[]).map((n) => notificationLine(n, t, locale))
}
