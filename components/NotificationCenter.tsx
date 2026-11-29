'use client'

import { useEffect, useRef } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import Icon from '@/components/Icon'
import { formatDate, ltr } from '@/lib/format'
import { pagePath, type NotificationLine } from '@/lib/notifications'

const DIALOG = 'notification-center'

export type NotificationLabels = { title: string; open: string; empty: string; all: string; markRead: string; close: string; unread: string }

/** زرّ الجرس: الرقم = ما لم يُقرأ. يفتح نافذة الإشعارات (واحدة في الصفحة) */
export function BellButton({ unread, label, className }: { unread: number; label: string; className?: string }) {
  return (
    <button
      type="button"
      aria-label={unread > 0 ? `${label} (${unread})` : label}
      aria-haspopup="dialog"
      onClick={() => (document.getElementById(DIALOG) as HTMLDialogElement | null)?.showModal()}
      className={`relative grid size-11 cursor-pointer place-items-center rounded-full hover:bg-white/10 ${className ?? ''}`}
    >
      <Icon name="bell" />
      {unread > 0 && (
        <span className="num absolute end-0.5 top-0.5 min-w-5 rounded-full bg-gold-light px-1 text-center text-[11px] leading-5 font-bold text-brand-deep" aria-hidden="true">
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </button>
  )
}

/**
 * نافذة الإشعارات — «بوب اب … يحلّ هو البلاتفورم يلقاها» (صاحب المشروع، 21/11/2026).
 *
 * 29/11/2026 (سيف: «ديما تقعد تطلع … حتى كان تجي وتشوف وتصادق … كلشي تتخبّى»):
 * - تطلع وحدها **مرّة وحدة** لكلّ إشعار جديد: كي تطلع بيه يتسجّل في القاعدة (`seen_at`)، في أيّ جهاز وأيّ تاب.
 * - الإشعار يتحلّ من `/[locale]/notifications/[id]`: يتعلّم مقروء ثمّ يمشي لصفحتو.
 * - جا للصفحة متاع إشعار (من أيّ بلاصة): الإشعار يتعلّم مقروء.
 * - والحاجة كي تتقضّى (التقرير تصادق، الديفي تقرّر…) إشعاراتها تتعلّم مقروءة عند الكلّ (في القاعدة).
 */
export function NotificationCenter({
  items,
  unread,
  locale,
  allHref,
  labels,
  markRead,
  readOnPage,
  markShown,
}: {
  items: NotificationLine[]
  unread: number
  locale: string
  allHref: string | null
  labels: NotificationLabels
  markRead: (form: FormData) => Promise<void>
  readOnPage: (locale: string, ids: number[]) => Promise<void>
  markShown: (locale: string, ids: number[]) => Promise<void>
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const pathname = usePathname()
  const router = useRouter()
  // ما يخصّ الصفحة اللي هو فيها: جا وشاف ← مقروء
  const here = items.filter((x) => !x.read && x.href !== null && pagePath(x.href) === pathname).map((x) => x.id)
  const hereKey = here.join(',')
  // الجدد اللي ما طلعوش في النافذة قبل (وموش متاع هذه الصفحة)
  const freshKey = items
    .filter((x) => !x.seen && !here.includes(x.id))
    .map((x) => x.id)
    .join(',')

  useEffect(() => {
    if (!hereKey) return
    let gone = false
    void readOnPage(locale, hereKey.split(',').map(Number)).then(() => {
      if (!gone) router.refresh()
    })
    return () => {
      gone = true
    }
  }, [hereKey, locale, readOnPage, router])

  useEffect(() => {
    if (!freshKey || !ref.current || ref.current.open) return
    ref.current.showModal()
    void markShown(locale, freshKey.split(',').map(Number))
  }, [freshKey, locale, markShown])

  return (
    <dialog
      id={DIALOG}
      ref={ref}
      aria-labelledby={`${DIALOG}-title`}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl border border-line bg-surface p-0 text-ink shadow-xl backdrop:bg-brand-deep/40"
    >
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 id={`${DIALOG}-title`} className="display flex items-center gap-2 text-base font-bold text-brand">
          <Icon name="bell" className="size-5" />
          {labels.title}
          {unread > 0 && (
            <span className="num rounded-full bg-gold-soft px-2 text-xs font-bold text-brand-deep" title={labels.unread}>
              {unread}
            </span>
          )}
        </h2>
        <form method="dialog">
          <button type="submit" aria-label={labels.close} className="grid size-9 cursor-pointer place-items-center rounded-full text-muted hover:bg-surface-2">
            <Icon name="close" className="size-5" />
          </button>
        </form>
      </div>

      {items.length === 0 ? (
        <p className="px-4 py-6 text-sm text-muted">{labels.empty}</p>
      ) : (
        <ul id="notification-list" className="max-h-[60vh] overflow-y-auto">
          {items.map((n) => {
            const body = (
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
            return (
              <li key={n.id} className="border-b border-line last:border-b-0">
                {n.href ? (
                  <a href={`/${locale}/notifications/${n.id}`} className="flex items-start gap-3 px-4 py-3 hover:bg-surface-2">
                    {body}
                  </a>
                ) : (
                  <div className="flex items-start gap-3 px-4 py-3">{body}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
        {allHref ? (
          <a href={allHref} className="text-sm font-semibold text-brand underline underline-offset-4">
            {labels.all}
          </a>
        ) : (
          <span />
        )}
        {unread > 0 && (
          <form
            action={markRead}
            onSubmit={() => {
              ref.current?.close()
            }}
          >
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="back" value={pathname} />
            <button type="submit" className="min-h-10 cursor-pointer rounded-lg border border-line-strong px-3 text-sm font-semibold text-ink hover:border-brand">
              {labels.markRead}
            </button>
          </form>
        )}
      </div>
    </dialog>
  )
}
