import { Card, Empty, Flash, PageHeader, btnGhost } from '@/components/ui'
import { markMyNotificationsReadAction } from '@/lib/actions/notifications'
import { requireStaff } from '@/lib/auth'
import { formatDate, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { getMyNotifications } from '@/lib/notification-queries'
import type { NotificationLine } from '@/lib/notifications'
import NotificationLink from '@/components/NotificationLink'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).notify.title }
}

/**
 * إشعارات الموظّف (21/11/2026): كلّ ما وصله من أحداث حسب صلاحياته — مطلب جديد، جواب حريف على
 * عرض، شريك جديد، تقرير ينتظر المصادقة… كلّ سطر يحلّ الصفحة التي يُعالَج فيها.
 */
export default async function StaffNotificationsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale)
  const items = await getMyNotifications(session.userId, t, locale, 'admin')
  const unread = items.filter((n) => !n.read).length

  return (
    <>
      <PageHeader
        title={t.notify.title}
        lede={t.notify.lede}
        action={
          unread > 0 ? (
            <form action={markMyNotificationsReadAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="back" value={`/${locale}/admin/notifications`} />
              <input type="hidden" name="space" value="admin" />
              <button type="submit" className={btnGhost}>
                {t.notify.markRead}
              </button>
            </form>
          ) : undefined
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <Card>
        {items.length === 0 ? (
          <Empty>{t.notify.empty}</Empty>
        ) : (
          <ul id="staff-notifications" className="grid">
            {items.map((n) => (
              <li key={n.id} className="border-b border-line last:border-b-0">
                {n.href ? (
                  <NotificationLink id={n.id} href={n.href} locale={locale} read={n.read} className="flex items-start gap-3 px-1 py-3 hover:bg-surface-2">
                    <NotificationBody n={n} />
                  </NotificationLink>
                ) : (
                  <div className="flex items-start gap-3 px-1 py-3">
                    <NotificationBody n={n} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  )
}

/** السطر: النقطة (ما تقراش)، الجملة، المرجع والتاريخ */
function NotificationBody({ n }: { n: NotificationLine }) {
  return (
    <>
      <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read ? 'bg-transparent' : 'bg-gold'}`} aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className={`block text-sm leading-6 ${n.read ? 'text-ink-soft' : 'font-semibold text-ink'}`}>
          {n.text}
          {n.ref && <span className="num ms-1.5 text-xs font-semibold text-brand">{ltr(n.ref)}</span>}
        </span>
        <span className="text-xs text-faint">{formatDate(n.at)}</span>
      </span>
    </>
  )
}
