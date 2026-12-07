import type { NotificationLine } from '@/lib/notifications'

export type NoticeGroup = NotificationLine & { count: number }

/**
 * The same news twice (same words, same reference, same link) is one line with ×N: never the same information twice
 * (owner, 07/12). Newest first, as read. The line stays «unread» while one of its copies is, and its link opens (and so
 * marks) an unread copy.
 */
export function groupNotices(lines: NotificationLine[]): NoticeGroup[] {
  const out: NoticeGroup[] = []
  const index = new Map<string, number>()
  for (const line of lines) {
    const key = [line.text, line.ref ?? '', line.href ?? ''].join('\u0000')
    const at = index.get(key)
    if (at === undefined) {
      index.set(key, out.length)
      out.push({ ...line, count: 1 })
      continue
    }
    const group = out[at]
    out[at] = { ...group, count: group.count + 1, ...(group.read && !line.read ? { id: line.id, read: false } : {}) }
  }
  return out
}
