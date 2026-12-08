import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { STAFF_NOTIFICATION_KINDS } from '@/lib/notifications'
import { isSpaceKey, spaceLinks } from '@/lib/spaces'
import type { Session } from '@/lib/auth'

/**
 * كلّ إشعار في فضاءو (04/12/2026). صاحب المشروع على إشعارات الإدارة اللي طلعت في «ملفّي»: «هذه الإشعارات تظهر لأي
 * حريف وتظهر لأي شريك وتظهر للإدارة؟» ثمّ «اعملها، والجرس كلّ فضاء وحدو».
 */
const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20270318140000_notifs_espace.sql')

describe('الفضاء يتحسب في القاعدة', () => {
  it('خانة محسوبة: الإدارة، ثمّ الشركة، والباقي الحريف', () => {
    expect(SQL).toContain('add column if not exists space text generated always as (')
    expect(SQL).toContain("when kind like 'staff.%' or link like '/admin%' then 'admin'")
    expect(SQL).toContain("when link like '/fournisseur%' or kind like 'partner.%' or kind in ('rfq', 'quote_accepted', 'quote_declined', 'order_sent') then 'company'")
    expect(SQL).toContain("else 'client'")
    expect(SQL).toContain('create index if not exists notifications_user_space_idx on notifications (user_id, space, created_at desc);')
    // إشعارات الفريق الكلّ «staff.…»: تمشي للإدارة حتّى بلا رابط
    for (const kind of STAFF_NOTIFICATION_KINDS) expect(kind.startsWith('staff.'), kind).toBe(true)
  })

  it('الإشعارات القديمة بلا رابط تمشي لنفس الفضاء اللي يحلّها فيه الجرس', () => {
    const lines = read('lib/notifications.ts')
    // طلب السوم والطلبية ← /fournisseur في notificationLine، والقاعدة تحطّهم في الشركة
    expect(lines).toContain("link ??= n.kind === 'order_sent' ? (order ? `/fournisseur/commandes/${order}` : '/fournisseur/commandes')")
    for (const kind of ['rfq', 'quote_accepted', 'quote_declined', 'order_sent']) expect(lines, kind).toContain(`case '${kind}':`)
    // مطالب الحريف ← /citoyen: ما فمّاش قاعدة ليهم، يطيحو في «الحريف»
    expect(lines).toContain('link ??= n.request_id ? `/citoyen/demandes/${n.request_id}` : null')
  })
})

describe('الجرس كلّ فضاء وحدو', () => {
  it('الاستعلامات تقرا فضاء واحد', () => {
    const q = read('lib/notification-queries.ts')
    expect(q).toContain('export async function getBell(userId: string, t: Dict, locale: Locale, space: SpaceKey, limit = 8)')
    expect(q).toContain('export async function getMyNotifications(userId: string, t: Dict, locale: Locale, space: SpaceKey, limit = 60)')
    expect(q.split(".eq('space', space)").length - 1).toBe(3)
  })

  it('كلّ فضاء يطلب جرسو، وعلى باب الأخرين اللي ما تقراش', () => {
    const cases = [
      ['app/[locale]/admin/layout.tsx', 'admin'],
      ['app/[locale]/citoyen/(espace)/layout.tsx', 'client'],
      ['app/[locale]/fournisseur/(portal)/layout.tsx', 'company'],
    ] as const
    for (const [file, space] of cases) {
      const src = read(file)
      expect(src, file).toContain(`getBell(session.userId, t, locale, '${space}')`)
      expect(src, file).toContain(`getUnreadElsewhere(session.userId, '${space}', spacesOf(session))`)
      expect(src, file).toContain(`spaceLinks(session, locale, t.spaces, '${space}', elsewhere)`)
      // V4 (07/12/2026): the admin's frame is components/admin/AdminShell.tsx
      if (space === 'admin') expect(read('components/admin/AdminShell.tsx')).toContain('space="admin"')
      else expect(src, file).toContain(`space: '${space}'`)
    }
    expect(read('app/[locale]/admin/notifications/page.tsx')).toContain("getMyNotifications(session.userId, t, locale, 'admin')")
    // the partner's home (V4, kept over live P1 in the merge of 08/12/2026): the news sheet reads the last ten
    expect(read('app/[locale]/fournisseur/(portal)/page.tsx')).toContain("getMyNotifications(session.userId, t, locale, 'company', 10)")
    expect(read('components/client/RequestsBlock.tsx')).toContain(".eq('user_id', userId).eq('space', 'client')")
  })

  it('«علّمهم مقروءين» يمسّ الفضاء اللي جا منو برك', () => {
    const all = read('lib/actions/notifications.ts')
    expect(all).toContain('if (!isSpaceKey(space)) redirect(`/${locale}`)')
    expect(all).toContain(".eq('user_id', session.userId).eq('space', space).is('read_at', null)")
    expect(read('lib/actions/citizen-portal.ts')).toContain(".eq('user_id', session.userId).eq('space', 'client').is('read_at', null)")
    expect(read('lib/actions/portal.ts')).toContain(".eq('user_id', session.userId).eq('space', 'company').is('read_at', null)")
    expect(read('components/NotificationCenter.tsx')).toContain('<input type="hidden" name="space" value={space} />')
    expect(read('app/[locale]/admin/notifications/page.tsx')).toContain('<input type="hidden" name="space" value="admin" />')
    // order F (07/12): the news sheet of the homes carries the space it was opened from
    expect(read('components/espaces/HomeParts.tsx')).toContain('<input type="hidden" name="space" value={space} />')
    expect(read('components/espaces/partner/PartnerHome.tsx')).toContain('<NewsSheet locale={locale} t={t} news={p.news} page={p.page} space="company" />')
    expect(read('components/espaces/client/ClientHome.tsx')).toContain('<NewsSheet locale={locale} t={t} news={p.news} page={p.page} space="client" />')
    expect(isSpaceKey('admin')).toBe(true)
    expect(isSpaceKey('everything')).toBe(false)
    expect(isSpaceKey(null)).toBe(false)
  })

  it('باب الفضاء الآخر يحمل عددو، والفضاء المحلول لا', () => {
    const session = { citizenId: 'c', supplierId: 's', kind: 'staff', permissions: new Set(['supplier.self']) } as unknown as Session
    const links = spaceLinks(session, 'ar', { client: 'الحريف', company: 'الشركة', admin: 'الإدارة' }, 'client', { client: 4, admin: 7 })
    expect(links.map((l) => [l.key, l.unread])).toEqual([
      ['client', 0],
      ['company', 0],
      ['admin', 7],
    ])
    expect(read('components/Shell.tsx')).toContain('data-space-unread={s.key}')
  })
})
