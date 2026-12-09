'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import Icon from '@/components/Icon'

/**
 * The in-page sheet of the admin (V4 kit): a side trip in the middle of a job (create, edit, details, "more") opens here,
 * never as a new page. A side panel on wide screens, a bottom sheet on phones. Native <dialog>: focus stays inside, Esc closes.
 *
 * - Open it with <SheetButton target="id"> or openSheet('id'); close with closeSheet('id'), Esc, the scrim or the × button.
 * - The phone's back button closes it (one history step is added on open).
 * - Any URL change closes it: a server action that redirects to `?ok=…` closes the sheet by itself.
 * - `defaultOpen` + `closeHref`: a sheet driven by the URL (`?open=…`, deep links from notifications). It is open on the
 *   first render, and closing it goes to `closeHref` (the same page without the param).
 * - `lazy` (default): the content is mounted only once the sheet is first opened (light pages, hidden forms not in the DOM).
 */

const EVENT = 'ak-sheet'
type SheetEvent = CustomEvent<{ id: string; open: boolean }>

export function openSheet(id: string): void {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { id, open: true } }))
}
export function closeSheet(id: string): void {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { id, open: false } }))
}

export function SheetButton({
  target,
  id,
  className,
  label,
  children,
}: {
  target: string
  id?: string
  className?: string
  /** when the button shows only an icon */
  label?: string
  children: React.ReactNode
}) {
  return (
    <button type="button" id={id} aria-haspopup="dialog" aria-controls={target} aria-label={label} className={className} onClick={() => openSheet(target)}>
      {children}
    </button>
  )
}

export default function Sheet({
  id,
  title,
  kicker,
  size = 'md',
  defaultOpen = false,
  closeHref,
  closeLabel,
  lazy = true,
  footer,
  notice,
  children,
}: {
  id: string
  title: React.ReactNode
  kicker?: React.ReactNode
  /** md: 30rem side panel · wide: 44rem (tables, previews) */
  size?: 'md' | 'wide'
  defaultOpen?: boolean
  closeHref?: string
  closeLabel: string
  lazy?: boolean
  /** sticky bottom of the sheet (the form's buttons, with form="…") */
  footer?: React.ReactNode
  /** a message for the job in the sheet (the page's <Notice err>, when the sheet reopens on `?err=`): at its top, above the form, not behind the backdrop */
  notice?: React.ReactNode
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const pushed = useRef(false)
  const quiet = useRef(false)
  const [mounted, setMounted] = useState(!lazy || defaultOpen)
  const router = useRouter()
  const pathname = usePathname()
  const search = useSearchParams()
  const url = `${pathname}?${search.toString()}`

  const show = useCallback(() => {
    const d = ref.current
    if (!d || d.open) return
    setMounted(true)
    d.showModal()
    d.querySelector<HTMLElement>('[data-ak-autofocus]')?.focus()
    if (!closeHref) {
      window.history.pushState({ ...(window.history.state ?? {}), akSheet: id }, '')
      pushed.current = true
    }
  }, [id, closeHref])

  /** close without touching history or the URL (the URL already moved) */
  const closeQuietly = useCallback(() => {
    pushed.current = false
    quiet.current = true
    ref.current?.close()
  }, [])

  // the dialog closed (×, Esc, scrim, closeSheet): undo our history step, or leave the URL that opened it
  const onClose = () => {
    if (quiet.current) {
      quiet.current = false
      return
    }
    if (pushed.current) {
      pushed.current = false
      window.history.back()
    }
    if (closeHref) router.replace(closeHref, { scroll: false })
  }

  useEffect(() => {
    const onEvent = (e: Event) => {
      const { detail } = e as SheetEvent
      if (detail.id !== id) return
      if (detail.open) show()
      else ref.current?.close()
    }
    const onPop = () => {
      if (pushed.current && ref.current?.open) closeQuietly()
    }
    window.addEventListener(EVENT, onEvent)
    window.addEventListener('popstate', onPop)
    return () => {
      window.removeEventListener(EVENT, onEvent)
      window.removeEventListener('popstate', onPop)
    }
  }, [id, show, closeQuietly])

  // any URL change closes the sheet; a sheet driven by the URL opens when the URL asks for it
  const firstUrl = useRef(url)
  useEffect(() => {
    if (defaultOpen) {
      show()
      return
    }
    if (url !== firstUrl.current && ref.current?.open) closeQuietly()
    firstUrl.current = url
  }, [url, defaultOpen, show, closeQuietly])

  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- Esc is handled by <dialog>
    <dialog
      ref={ref}
      id={id}
      aria-labelledby={`${id}-title`}
      className={`ak-sheet ak-sheet--${size}`}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) ref.current?.close()
      }}
    >
      <div className="ak-sheet-panel">
        <header className="ak-sheet-bar">
          <span className="ak-sheet-grab" aria-hidden="true" />
          <div className="ak-sheet-ttl">
            {kicker ? <small>{kicker}</small> : null}
            <b id={`${id}-title`}>{title}</b>
          </div>
          <button type="button" className="ak-sheet-x" aria-label={closeLabel} onClick={() => ref.current?.close()}>
            <Icon name="close" />
          </button>
        </header>
        <div className="ak-sheet-body">
          {mounted ? notice : null}
          {mounted ? children : null}
        </div>
        {footer && mounted ? <footer className="ak-sheet-foot">{footer}</footer> : null}
      </div>
    </dialog>
  )
}
