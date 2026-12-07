import { describe, expect, it } from 'vitest'
import { groupNotices } from '@/components/espaces/notices'
import type { NotificationLine } from '@/lib/notifications'

/** V4 agent 2: the partner's news on Today never says the same thing twice (owner, 07/12: «never the same information twice») */

const line = (id: number, over: Partial<NotificationLine> = {}): NotificationLine => ({
  id,
  text: 'منتوجك «جليز بورسلان 60×60» تنشر.',
  ref: null,
  href: '/ar/fournisseur/articles/1',
  read: true,
  seen: true,
  at: `2026-12-0${id}T10:00:00Z`,
  ...over,
})

describe('groupNotices', () => {
  it('the same words, reference and link are one line with their count, at the newest place', () => {
    const out = groupNotices([line(1), line(2, { text: 'طلب جديد' }), line(3)])
    expect(out.map((n) => [n.id, n.count])).toEqual([
      [1, 2],
      [2, 1],
    ])
  })

  it('another reference or another link is another line', () => {
    expect(groupNotices([line(1, { ref: 'A-1' }), line(2, { ref: 'A-2' })])).toHaveLength(2)
    expect(groupNotices([line(1), line(2, { href: '/ar/fournisseur/articles/2' })])).toHaveLength(2)
  })

  it('a group stays unread while one copy is, and its link marks that copy', () => {
    const out = groupNotices([line(1), line(2, { read: false })])
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ id: 2, read: false, count: 2 })
    // the newest unread copy wins
    expect(groupNotices([line(1, { read: false }), line(2, { read: false })])[0]).toMatchObject({ id: 1, read: false })
  })

  it('nothing to group: the lines come back as they were', () => {
    expect(groupNotices([])).toEqual([])
    expect(groupNotices([line(1)])).toEqual([{ ...line(1), count: 1 }])
  })
})
