'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { usePathname } from 'next/navigation'
import Icon from '@/components/Icon'
import NotificationLink from '@/components/NotificationLink'
import { formatDate, ltr } from '@/lib/format'
import { pagePath, type NotificationLine } from '@/lib/notifications'

const DIALOG = 'notification-center'

/**
 * رقم الجرس بعد الضغطة (03/12/2026): الإشعار اللي تحلّ يتنقص فوراً، من غير ما تتعاود الصفحة من الخادم. النافذة
 * تكتب الرقم هنا والزرّ يقراه؛ كي تجي الصفحة الجاية من الخادم برقمها، يرجع الرقم متاعها.
 */
let bellCount: number | null = null
const bellListeners = new Set<() => void>()
function setBellCount(value: number | null) {
  if (value === bellCount) return
  bellCount = value
  for (const listener of bellListeners) listener()
}
const subscribeBell = (listener: () => void) => {
  bellListeners.add(listener)
  return () => {
    bellListeners.delete(listener)
  }
}
const useBellCount = (fallback: number): number => useSyncExternalStore(subscribeBell, () => bellCount, () => null) ?? fallback

/** مقروء ولّا مشوف (app/[locale]/notifications/[id]/route.ts · POST): يكمل حتّى كان الصفحة تبدّلت */
function post(locale: string, id: number, as: 'read' | 'seen') {
  void fetch(`/${locale}/notifications/${id}${as === 'seen' ? '?as=seen' : ''}`, { method: 'POST', keepalive: true, credentials: 'same-origin' }).catch(() => undefined)
}

export type NotificationLabels = { title: string; open: string; empty: string; all: string; markRead: string; close: string; unread: string }

/** زرّ الجرس: الرقم = ما لم يُقرأ. يفتح نافذة الإشعارات (واحدة في الصفحة) */
export function BellButton({ unread: fromServer, label, className }: { unread: number; label: string; className?: string }) {
  const unread = useBellCount(fromServer)
  return (
    <button
      type="button"
      aria-label={unread > 0 ? `${label} (${unread})` : label}
      aria-haspopup="dialog"
      onClick={() => (document.getElementById(DIALOG) as HTMLDialogElement | null)?.showModal()}
      className={`relative grid size-11 cursor-pointer place-items-center rounded-full border border-white/15 bg-white/5 hover:bg-white/10 ${className ?? ''}`}
    >
      <Icon name="bell" />
      {unread > 0 && (
        <span className="num absolute -end-1 -top-1 min-w-5 rounded-full bg-gold-light px-1 text-center text-[11px] leading-5 font-bold text-ink shadow-[0_0_0_2px_var(--color-ink)]" aria-hidden="true">
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </button>
  )
}

/** the toast takes no tap this long after it appears: a click aimed at the button under it lands there */
const TOAST_ARM_MS = 700

/**
 * نافذة الإشعارات — «بوب اب … يحلّ هو البلاتفورم يلقاها» (صاحب المشروع، 21/11/2026).
 *
 * 29/11/2026 (سيف: «ديما تقعد تطلع … حتى كان تجي وتشوف وتصادق … كلشي تتخبّى»):
 * - تطلع وحدها **مرّة وحدة** لكلّ إشعار جديد: كي تطلع بيه يتسجّل في القاعدة (`seen_at`)، في أيّ جهاز وأيّ تاب.
 * - جا للصفحة متاع إشعار (من أيّ بلاصة): الإشعار يتعلّم مقروء.
 * - والحاجة كي تتقضّى (التقرير تصادق، الديفي تقرّر…) إشعاراتها تتعلّم مقروءة عند الكلّ (في القاعدة).
 *
 * 03/12/2026 (صاحب المشروع: «كي ننزل على النوتيفيكاسيون … ما يتحليش … تهزني لين للحاجة هذيك»):
 * - الضغطة تسكّر النافذة وتحلّ الصفحة بعينها داخل التطبيق (NotificationLink)، موش تحميل كامل.
 * - المقروء والمشوف يتبعثو بـPOST عادي (موش «عملية»): عملية تستنّى في الطابور كانت توقّف الانتقال وتعاود ترسم
 *   الصفحة من بعدو. والرقم ينقص هنا فوراً، بلا ما تتعاود الصفحة من الخادم.
 *
 * 09/12/2026 (المنسّق، بعد ما طلعت وحدها فوق /ar/citoyen/projet): النافذة ما عادش تطلع وحدها فوق الصفحة. الإشعار الجديد
 * يرنّ مرّة: الرقم وسطر قصير لوطة (الضغطة عليه = النافذة)، والسطر هو اللي يتسجّل «شافو» (`seen_at`) عوض النافذة.
 */
export function NotificationCenter({
  items,
  unread: fromServer,
  locale,
  allHref,
  labels,
  markRead,
  space,
}: {
  items: NotificationLine[]
  unread: number
  locale: string
  allHref: string | null
  labels: NotificationLabels
  markRead: (form: FormData) => Promise<void>
  /** الفضاء اللي فيه الجرس: «علّمهم مقروءين» يمسّو برك */
  space: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const pathname = usePathname()
  // اللي تحلّو ولّا تقراو في هذه الزيارة: مقروءين هنا من غير ما نستنّاو الخادم
  const [opened, setOpened] = useState<readonly number[]>([])
  const isRead = (x: NotificationLine) => x.read || opened.includes(x.id)
  const unread = Math.max(0, fromServer - items.filter((x) => !x.read && opened.includes(x.id)).length)
  // ما يخصّ الصفحة اللي هو فيها: جا وشاف ← مقروء
  const here = items.filter((x) => !isRead(x) && x.href !== null && pagePath(x.href) === pathname).map((x) => x.id)
  const hereKey = here.join(',')
  // 08/12/2026 (V4, the manager's real test): what this window already showed in this visit. The list changing after
  // that (one of them read, or a new one coming) never opens it again for these: tapping a notification left the
  // window open on top of its page, because the others it had just shown still counted as new here.
  const [shown, setShown] = useState<readonly number[]>([])
  // الجدد اللي ما طلعوش في النافذة قبل (وموش متاع هذه الصفحة)
  const fresh = items
    .filter((x) => !x.seen && !isRead(x) && !here.includes(x.id))
    .filter((x) => !shown.includes(x.id))
  const freshKey = fresh.map((x) => x.id).join(',')
  // a new notice only rings: the count, and one short line at the bottom (tap = the window). The window never opens by
  // itself over the page (manager 09/12/2026, agent 2 on /ar/citoyen/projet: the first look of a visit opened it over
  // the page; before, owner 21/11 and 29/11: it opened by itself once per new notice). The line is that one showing.
  const [toast, setToast] = useState<{ text: string; ids: string } | null>(null)
  const toastText = fresh[0]?.text ?? ''

  // الجرس يقرا نفس الرقم
  useEffect(() => setBellCount(unread === fromServer ? null : unread), [unread, fromServer])

  useEffect(() => {
    if (!hereKey) return
    const ids = hereKey.split(',').map(Number)
    for (const id of ids) post(locale, id, 'read')
    setOpened((o) => [...o, ...ids.filter((id) => !o.includes(id))])
  }, [hereKey, locale])

  useEffect(() => {
    if (!freshKey || !ref.current || ref.current.open) return
    setShown((s) => [...s, ...freshKey.split(',').map(Number)])
    // the line, never the window; once shown it counts as seen (any device), so it does not come back at every visit
    setToast({ text: toastText, ids: freshKey })
    for (const id of freshKey.split(',').map(Number)) post(locale, id, 'seen')
  }, [freshKey, locale, toastText])

  // the line goes by itself after 6 seconds. It takes no tap for its first 700 ms (manager 09/12/2026: a click aimed at
  // «احفظ النسب» landed on a line that had just appeared over it): until then the tap goes to what is under it
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!toast) return
    setArmed(false)
    const arm = window.setTimeout(() => setArmed(true), TOAST_ARM_MS)
    const timer = window.setTimeout(() => setToast(null), 6000)
    return () => {
      window.clearTimeout(arm)
      window.clearTimeout(timer)
    }
  }, [toast])

  const onOpen = (id: number) => {
    ref.current?.close()
    setOpened((o) => (o.includes(id) ? o : [...o, id]))
  }

  return (
    <>
      <dialog
        id={DIALOG}
        ref={ref}
        aria-labelledby={`${DIALOG}-title`}
        // التصميم (الدفعة 5): نافذة بيضاء بزوايا 26 وظلّ التصميم، العنوان بـReadex بجرس على قرص أصفر، والأسطر تصفار شويّة عند المرور
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-[26px] border-0 bg-surface p-0 text-ink shadow-[0_0_0_1px_rgb(20_23_26/0.06),0_40px_80px_-28px_rgb(0_0_0/0.6)] backdrop:bg-ink/45"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3.5">
          <h2 id={`${DIALOG}-title`} className="display flex items-center gap-2.5 text-lg font-semibold text-ink">
            <span className="grid size-9 place-items-center rounded-full bg-gold-light text-ink">
              <Icon name="bell" className="size-[1.1rem]" />
            </span>
            {labels.title}
            {unread > 0 && (
              <span className="num rounded-full bg-ink px-2 text-xs font-bold text-gold-light" title={labels.unread}>
                {unread}
              </span>
            )}
          </h2>
          <form method="dialog">
            <button type="submit" aria-label={labels.close} className="grid size-11 cursor-pointer place-items-center rounded-full border-[1.5px] border-line text-ink hover:border-ink">
              <Icon name="close" className="size-5" />
            </button>
          </form>
        </div>

        {items.length === 0 ? (
          <p className="px-4 py-7 text-center text-sm text-muted">{labels.empty}</p>
        ) : (
          <ul id="notification-list" className="max-h-[60vh] overflow-y-auto">
            {items.map((n) => {
              const read = isRead(n)
              const body = (
                <>
                  <span className={`mt-2 size-2.5 shrink-0 rounded-full ${read ? 'bg-line' : 'bg-gold-light shadow-[0_0_0_3px_rgb(246_195_36/0.25)]'}`} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm leading-6 ${read ? 'text-ink-soft' : 'font-semibold text-ink'}`}>
                      {n.text}
                      {n.ref && <span className="num ms-1.5 rounded-full bg-ground px-1.5 py-px font-display text-xs font-medium text-ink-soft">{ltr(n.ref)}</span>}
                    </span>
                    <span className="text-xs text-faint">{formatDate(n.at)}</span>
                  </span>
                </>
              )
              return (
                <li key={n.id} className="border-b border-line last:border-b-0">
                  {n.href ? (
                    <NotificationLink id={n.id} href={n.href} locale={locale} read={read} onOpen={onOpen} className="flex items-start gap-3 px-4 py-3 transition hover:bg-[#fbf5e4]">
                      {body}
                    </NotificationLink>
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
            <Link href={allHref} prefetch={false} onClick={() => ref.current?.close()} className="inline-flex min-h-11 items-center font-display text-sm font-medium text-ink underline decoration-gold-light decoration-2 underline-offset-[6px] hover:decoration-ink">
              {labels.all}
            </Link>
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
              {/* «علّمهم مقروءين» يمسّ إشعارات هالفضاء برك (04/12/2026) */}
              <input type="hidden" name="space" value={space} />
              <button type="submit" className="min-h-11 cursor-pointer rounded-full border-[1.5px] border-ink/20 px-4 font-display text-sm font-medium text-ink hover:border-ink">
                {labels.markRead}
              </button>
            </form>
          )}
        </div>
      </dialog>
      {/* a new one while working: one line above the tab bar on a phone; on a computer in the bottom corner on the
          start side, over the menu column, never over the page's own buttons (manager 09/12/2026); tap = the window */}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-50 lg:inset-x-auto lg:start-3 lg:bottom-3 lg:w-[16.5rem]">
        {toast ? (
          <button
            type="button"
            id="notification-toast"
            aria-disabled={!armed}
            onClick={() => {
              if (!armed) return
              setToast(null)
              ref.current?.showModal()
              for (const id of toast.ids.split(',').map(Number)) post(locale, id, 'seen')
            }}
            className={`${armed ? 'pointer-events-auto' : 'pointer-events-none'} mx-auto flex w-full max-w-md cursor-pointer items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-start text-sm text-white shadow-[0_18px_40px_-18px_rgb(0_0_0/0.6)] lg:mx-0`}
          >
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gold-light text-ink" aria-hidden="true">
              <Icon name="bell" className="size-4" />
            </span>
            <span className="line-clamp-2 min-w-0 flex-1 lg:line-clamp-3">{toast.text}</span>
          </button>
        ) : null}
      </div>
    </>
  )
}
