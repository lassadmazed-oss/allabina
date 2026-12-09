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
const queries = read('lib/notification-queries.ts')
const link = read('components/NotificationLink.tsx')

describe('النافذة: مرّة وحدة لكلّ إشعار جديد', () => {
  it('تتذكّر في القاعدة (seen_at)، موش في المتصفّح', () => {
    expect(center).not.toContain('sessionStorage')
    expect(center).toContain('.filter((x) => !x.seen && !isRead(x) && !here.includes(x.id))')
    // 09/12/2026: the short line shows (never the window by itself), and it is what counts as «seen»
    expect(center).toContain("setToast({ text: toastText, ids: freshKey })\n    for (const id of freshKey.split(',').map(Number)) post(locale, id, 'seen')")
    // ?as=seen ← مشوف برك، صاحب الجلسة وحدو
    expect(route).toContain("if (new URL(request.url).searchParams.get('as') === 'seen') await markMyNotificationSeen(session.userId, Number(id))")
    const seen = queries.slice(queries.indexOf('export async function markMyNotificationSeen'))
    expect(seen).toContain(".eq('id', id).eq('user_id', userId).is('seen_at', null)")
  })

  it('«شافها» = طلعت في النافذة ولّا تقرات', () => {
    const row = { id: 1, kind: 'staff.request_new', request_id: null, payload: { ref: 'DEM-00006' }, link: '/admin/demandes/x', read_at: null, created_at: '2026-11-29T10:00:00Z' }
    expect(notificationLine(row, ar, 'ar').seen).toBe(false)
    expect(notificationLine({ ...row, seen_at: '2026-11-29T10:01:00Z' }, ar, 'ar').seen).toBe(true)
    expect(notificationLine({ ...row, read_at: '2026-11-29T10:01:00Z' }, ar, 'ar').seen).toBe(true)
    expect(queries).toContain("const COLUMNS = 'id, kind, request_id, payload, link, read_at, seen_at, created_at'")
  })
})

describe('الإشعار يتعلّم مقروء كي يتحلّ', () => {
  it('/[locale]/notifications/[id] (الروابط القديمة): متاع صاحب الجلسة برك، يتعلّم مقروء، ثمّ صفحتو بعينها', () => {
    expect(queries).toContain(".eq('id', id).eq('user_id', userId).maybeSingle()")
    expect(queries).toContain(".update({ read_at: now }).eq('id', id).eq('user_id', userId).is('read_at', null)")
    expect(route).toContain('const row = await getMyNotification(session.userId, Number(id))')
    expect(route).toContain('const line = notificationLine(row, getDict(locale), locale)')
    expect(route).toContain('return to(line.href ?? `/${locale}`)')
    expect(route).toContain("if (!/^\\d{1,15}$/.test(id)) return to(`/${locale}`)")
    expect(route).toContain('if (!session) return to(`/${locale}/connexion`)')
  })

  it('الضغطة (03/12/2026): الصفحة بعينها داخل التطبيق، والمقروء بـPOST من نفس الموقع', () => {
    // الرابط هو الصفحة (n.href)، موش /notifications/<رقم>: ما يتحمّلش كامل، وما يتحضّرش قبل الضغطة
    expect(link).toContain('href={href}\n      prefetch={false}')
    expect(link).toContain("fetch(`/${locale}/notifications/${id}`, { method: 'POST', keepalive: true, credentials: 'same-origin' })")
    expect(center).toContain('<NotificationLink id={n.id} href={n.href} locale={locale} read={read} onOpen={onOpen}')
    expect(center).toContain('ref.current?.close()')
    expect(read('app/[locale]/admin/notifications/page.tsx')).toContain('<NotificationLink id={n.id} href={n.href} locale={locale} read={n.read}')
    // order F (07/12): the partner's and the client's news open in one sheet on their home (components/espaces/HomeParts.tsx)
    expect(read('components/espaces/HomeParts.tsx')).toContain('<NotificationLink id={n.id} href={n.href ?? page} locale={locale} read={n.read}')
    expect(read('components/client/RequestsBlock.tsx')).toContain('<NotificationLink id={n.id} href={line.href} locale={locale} read={line.read}')
    for (const f of ['components/NotificationCenter.tsx', 'app/[locale]/admin/notifications/page.tsx', 'components/espaces/HomeParts.tsx', 'components/client/RequestsBlock.tsx'])
      expect(read(f), f).not.toMatch(/href=\{`\/\$\{locale\}\/notifications\/\$\{n\.id\}`/)
    // POST: من نفس الموقع، صاحب الجلسة، والجواب فارغ ديما
    expect(route).toContain('if (!/^\\d{1,15}$/.test(id) || !sameOrigin(request)) return done')
    expect(route).toContain("const done = new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })")
    // واللمسة ما تحضّرش /notifications/<رقم> (يعلّم مقروء)
    expect(read('components/NavProgress.tsx')).toContain('const OPENS_NOTIFICATION = /^\\/(ar|fr)\\/notifications\\/\\d/')
  })

  it('الرقم على الجرس ينقص فوراً، بلا ما تتعاود الصفحة من الخادم', () => {
    expect(center).toContain('const unread = Math.max(0, fromServer - items.filter((x) => !x.read && opened.includes(x.id)).length)')
    expect(center).toContain('useEffect(() => setBellCount(unread === fromServer ? null : unread), [unread, fromServer])')
    expect(center).toContain('const unread = useBellCount(fromServer)')
    expect(center).not.toContain('router.refresh()')
    // ما عادش «عملية» (server action) للمقروء والمشوف: كانت توقّف الانتقال في الطابور
    expect(read('lib/actions/notifications.ts')).not.toMatch(/readNotificationsAction|markNotificationsShownAction/)
  })

  it('جا للصفحة متاع إشعار ما تقراش: يتعلّم مقروء', () => {
    expect(pagePath('/ar/admin/chantiers/x/rapport/2026-11-28?step=envoi')).toBe('/ar/admin/chantiers/x/rapport/2026-11-28')
    expect(pagePath('/ar/citoyen/demandes/x#offre')).toBe('/ar/citoyen/demandes/x')
    expect(center).toContain('!isRead(x) && x.href !== null && pagePath(x.href) === pathname')
    expect(center).toContain("for (const id of ids) post(locale, id, 'read')")
  })
})

describe('«ملفّي» عند الحريف', () => {
  it('كان الحالة والتكملة والعرض تتقرا «مطلبك DEM-…»، والباقي («حضيرتك»…) بجملة الجرس', () => {
    const page = read('components/client/RequestsBlock.tsx')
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
