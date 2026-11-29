import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { notificationLine, pagePath } from '@/lib/notifications'

/**
 * الإشعارات ما تقعدش تطلع (سيف، 29/11/2026): «ديما تقعد تطلع حتى كان تجي وتشوف وتصادق … كي ننزل عليها … كلشي
 * تتخبّى». النافذة تطلع مرّة لكلّ إشعار جديد، الإشعار يتعلّم مقروء كي يتحلّ ولّا كي يجي لصفحتو، والحاجة كي
 * تتقضّى إشعاراتها تتعلّم مقروءة عند الكلّ.
 */

const read = (f: string) => readFileSync(f, 'utf8')
const center = read('components/NotificationCenter.tsx')
const route = read('app/[locale]/notifications/[id]/route.ts')
const actions = read('lib/actions/notifications.ts')

describe('النافذة: مرّة وحدة لكلّ إشعار جديد', () => {
  it('تتذكّر في القاعدة (seen_at)، موش في المتصفّح', () => {
    expect(center).not.toContain('sessionStorage')
    expect(center).toContain('.filter((x) => !x.seen && !here.includes(x.id))')
    expect(center).toContain('ref.current.showModal()\n    void markShown(locale, ')
    const shown = actions.slice(actions.indexOf('export async function markNotificationsShownAction'))
    expect(shown).toContain(".eq('user_id', session.userId).in('id', list).is('seen_at', null)")
  })

  it('«شافها» = طلعت في النافذة ولّا تقرات', () => {
    const row = { id: 1, kind: 'staff.request_new', request_id: null, payload: { ref: 'DEM-00006' }, link: '/admin/demandes/x', read_at: null, created_at: '2026-11-29T10:00:00Z' }
    expect(notificationLine(row, ar, 'ar').seen).toBe(false)
    expect(notificationLine({ ...row, seen_at: '2026-11-29T10:01:00Z' }, ar, 'ar').seen).toBe(true)
    expect(notificationLine({ ...row, read_at: '2026-11-29T10:01:00Z' }, ar, 'ar').seen).toBe(true)
    expect(read('lib/notification-queries.ts').match(/read_at, seen_at, created_at/g)).toHaveLength(2)
  })
})

describe('الإشعار يتعلّم مقروء كي يتحلّ', () => {
  it('من /[locale]/notifications/[id]: متاع صاحب الجلسة برك، يتعلّم مقروء، ثمّ صفحتو', () => {
    expect(route).toContain(".eq('id', Number(id))\n    .eq('user_id', session.userId)")
    expect(route).toContain(".eq('id', data.id).eq('user_id', session.userId).is('read_at', null)")
    expect(route).toContain('const line = notificationLine(data as NotificationRow, getDict(locale), locale)')
    expect(route).toContain('return to(line.href ?? `/${locale}`)')
    expect(route).toContain("if (!/^\\d{1,15}$/.test(id)) return to(`/${locale}`)")
    expect(route).toContain('if (!session) return to(`/${locale}/connexion`)')
  })

  it('الجرس وكلّ القوائم يمشيو منو، بـ<a> عادي (Link يحمّل قبل الوقت ويعلّم مقروء بلا ما يتحلّ)', () => {
    expect(center).toContain('<a href={`/${locale}/notifications/${n.id}`}')
    expect(read('app/[locale]/admin/notifications/page.tsx')).toContain('<a href={n.href ? `/${locale}/notifications/${n.id}` : undefined}')
    expect(read('app/[locale]/fournisseur/(portal)/page.tsx')).toContain('<a href={n.href ? `/${locale}/notifications/${n.id}` : base}')
    expect(read('app/[locale]/citoyen/(espace)/page.tsx')).toContain('<a href={`/${locale}/notifications/${n.id}`}')
    for (const f of ['components/NotificationCenter.tsx', 'app/[locale]/admin/notifications/page.tsx', 'app/[locale]/fournisseur/(portal)/page.tsx', 'app/[locale]/citoyen/(espace)/page.tsx'])
      expect(read(f), f).not.toMatch(/<Link[^>]*notifications\//)
  })

  it('جا للصفحة متاع إشعار ما تقراش: يتعلّم مقروء', () => {
    expect(pagePath('/ar/admin/chantiers/x/rapport/2026-11-28?step=envoi')).toBe('/ar/admin/chantiers/x/rapport/2026-11-28')
    expect(pagePath('/ar/citoyen/demandes/x#offre')).toBe('/ar/citoyen/demandes/x')
    expect(center).toContain('!x.read && x.href !== null && pagePath(x.href) === pathname')
    expect(center).toContain('void readOnPage(locale, hereKey.split')
    const onPage = actions.slice(actions.indexOf('export async function readNotificationsAction'), actions.indexOf('export async function markNotificationsShownAction'))
    expect(onPage).toContain(".eq('user_id', session.userId).in('id', list).is('read_at', null)")
    expect(actions).toContain('.slice(0, 50)')
  })
})

describe('«ملفّي» عند الحريف', () => {
  it('كان الحالة والتكملة والعرض تتقرا «مطلبك DEM-…»، والباقي («حضيرتك»…) بجملة الجرس', () => {
    const page = read('app/[locale]/citoyen/(espace)/page.tsx')
    expect(page).toContain("const REQUEST_KINDS = new Set(['request_status', 'details_request', 'client_offer'])")
    expect(page).toContain('const label = REQUEST_KINDS.has(n.kind) ? (')
  })
})

describe('القاعدة: الحاجة كي تتقضّى، إشعاراتها تتسكّر عند الكلّ', () => {
  const SQL = read('supabase/migrations/20270215090000_notifs_maqrouwa.sql')

  it('seen_at، والقديم الكلّ يتحسب شافو', () => {
    expect(SQL).toContain('alter table notifications add column if not exists seen_at timestamptz;')
    expect(SQL).toContain('update notifications set seen_at = coalesce(read_at, created_at) where seen_at is null;')
  })

  it('يتعلّم مقروء برك (ما يتمسحش)، ومشكل في المشغّل ما يوقفش العملية', () => {
    expect(SQL).not.toMatch(/delete from notifications/i)
    const triggers = SQL.match(/create or replace function resolve_on_\w+\(\) returns trigger/g) ?? []
    expect(triggers.length).toBeGreaterThanOrEqual(18)
    // كلّ دالّة مشغّل فيها «exception when others then return new»
    expect(SQL.match(/exception when others then\n  return new;/g)?.length).toBe(triggers.length)
    expect(SQL).toContain('exception when others then\n  -- الإشعار ما يكسرش العملية\n  null;')
  })

  it('التقرير والديفي والمطلب: كي يخرجو من «يستنّى»', () => {
    expect(SQL).toContain("if old.status = 'submitted' and new.status <> 'submitted' then\n    perform resolve_notifications(array['staff.report_submitted'], new.ref);")
    expect(SQL).toContain("perform resolve_notifications(array['staff.estimate_submitted'], v_ref, jsonb_build_object('version', new.version_no));")
    expect(SQL).toContain("if old.status = 'new' and new.status <> 'new' then\n    perform resolve_notifications(array['staff.request_new'], new.ref);")
  })
})
