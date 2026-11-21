'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import Icon from '@/components/Icon'
import { formatDate, ltr } from '@/lib/format'
import type { NotificationLine } from '@/lib/notifications'

const DIALOG = 'notification-center'
const SEEN_KEY = 'labina-notif-seen'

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
 * تطلع وحدها كي يدخل وعنده إشعار ما قراهوش، مرّة لكلّ إشعار جديد (المتصفّح يتذكّر آخر واحد شافه
 * في هذه الجلسة)، وتتحلّ من الجرس متى حبّ.
 */
export function NotificationCenter({
  items,
  unread,
  locale,
  allHref,
  labels,
  markRead,
}: {
  items: NotificationLine[]
  unread: number
  locale: string
  allHref: string | null
  labels: NotificationLabels
  markRead: (form: FormData) => Promise<void>
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const pathname = usePathname()
  const newest = items.find((x) => !x.read)?.id ?? null

  useEffect(() => {
    if (!newest || !ref.current || ref.current.open) return
    let seen: string | null = null
    try {
      seen = sessionStorage.getItem(SEEN_KEY)
    } catch {
      seen = null
    }
    if (seen === String(newest)) return
    ref.current.showModal()
  }, [newest])

  const remember = () => {
    if (!newest) return
    try {
      sessionStorage.setItem(SEEN_KEY, String(newest))
    } catch {
      // التذكّر راحة وكاو: بلاه النافذة تطلع مرّة أخرى، لا أكثر
    }
  }

  return (
    <dialog
      id={DIALOG}
      ref={ref}
      onClose={remember}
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
                  <a href={n.href} onClick={remember} className="flex items-start gap-3 px-4 py-3 hover:bg-surface-2">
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
          <a href={allHref} onClick={remember} className="text-sm font-semibold text-brand underline underline-offset-4">
            {labels.all}
          </a>
        ) : (
          <span />
        )}
        {unread > 0 && (
          <form
            action={markRead}
            onSubmit={() => {
              remember()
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
