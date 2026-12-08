import { Empty, Notice, PageHead, btn } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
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
      {/* compact (owner 08/12/2026): no lede; how many are unread first, the button on the title row, the list scrolls in its own box */}
      <PageHead
        title={t.notify.title}
        sub={unread > 0 ? `${unread} ${t.notify.unread}` : undefined}
        action={
          unread > 0 ? (
            <form action={markMyNotificationsReadAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="back" value={`/${locale}/admin/notifications`} />
              <input type="hidden" name="space" value="admin" />
              <button type="submit" className={btn('line', 'sm')}>
                {t.notify.markRead}
              </button>
            </form>
          ) : undefined
        }
      />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      {items.length === 0 ? (
        <Empty ai="mail" title={t.notify.empty} />
      ) : (
        <Fit className="ak-fit--card" label={t.notify.title}>
          <ul id="staff-notifications">
            {items.map((n) => (
              <li key={n.id} className="border-b border-line last:border-b-0">
                {n.href ? (
                  <NotificationLink id={n.id} href={n.href} locale={locale} read={n.read} className="flex items-start gap-2.5 px-3 py-2 hover:bg-surface-2">
                    <NotificationBody n={n} />
                  </NotificationLink>
                ) : (
                  <div className="flex items-start gap-2.5 px-3 py-2">
                    <NotificationBody n={n} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Fit>
      )}
    </>
  )
}

/** السطر: النقطة (ما تقراش)، الجملة، المرجع والتاريخ — على سطر واحد في الشاشة العريضة، سطرين في التلفون */
function NotificationBody({ n }: { n: NotificationLine }) {
  return (
    <>
      <span className={`mt-2 size-2 shrink-0 rounded-full ${n.read ? 'bg-transparent' : 'bg-gold'}`} aria-hidden="true" />
      <span className="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-3">
        <span className={`block text-sm leading-6 sm:flex-1 ${n.read ? 'text-ink-soft' : 'font-semibold text-ink'}`}>
          {n.text}
          {n.ref && <span className="num ms-1.5 text-xs font-semibold text-brand">{ltr(n.ref)}</span>}
        </span>
        <span className="block shrink-0 text-xs leading-5 text-faint">{formatDate(n.at)}</span>
      </span>
    </>
  )
}
