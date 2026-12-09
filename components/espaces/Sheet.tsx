'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import Icon from '@/components/Icon'

/**
 * The in-page sheet of the spaces: a side trip in the middle of a task opens over the page, the page behind stays
 * as it was (same look as the design's ALB_SHEET: side panel on a computer, bottom sheet on a phone).
 *
 * Two kinds:
 * - `<Sheet id>` holds content rendered on the server (a form, a list): `<SheetOpen target={id}>` opens it.
 * - `<SheetLink href>` opens another page of the space inside the shared frame sheet (`?embed=1`: the page shows
 *   without the space's bars).
 * - `<Sheet param>` is opened by the address (`?<param>=…`, a plain link): the page renders only the one heavy form
 *   that was asked for (one item's price form, not one per item), it opens on arrival, and closing it takes the
 *   parameter away again.
 * All close on Esc, on the scrim, on their button, and when the address changes (a saved form comes back with
 * `?ok=…`, a link inside was followed).
 */

const URL_SHEET = 'es-sheet-url'

function openDialog(id: string) {
  const d = document.getElementById(id) as HTMLDialogElement | null
  if (d && !d.open) d.showModal()
}

function useCloseOnMove(ref: React.RefObject<HTMLDialogElement | null>, on = true) {
  const pathname = usePathname()
  const search = useSearchParams().toString()
  useEffect(() => {
    if (on) ref.current?.close()
  }, [pathname, search, ref, on])
}

/** A button that opens a sheet of this page */
export function SheetOpen({ target, className, label, id, children }: { target: string; className?: string; label?: string; id?: string; children: React.ReactNode }) {
  return (
    <button type="button" id={id} className={className} aria-haspopup="dialog" aria-controls={target} aria-label={label} onClick={() => openDialog(target)}>
      {children}
    </button>
  )
}

/** A button that closes a sheet of this page («تمّ» under fields changed in place) */
export function SheetClose({ target, className, children }: { target: string; className?: string; children: React.ReactNode }) {
  return (
    <button type="button" className={className} onClick={() => (document.getElementById(target) as HTMLDialogElement | null)?.close()}>
      {children}
    </button>
  )
}

function Bar({ kicker, title, close, closeLabel, full, fullLabel }: { kicker?: string; title: string; close: () => void; closeLabel: string; full?: string; fullLabel?: string }) {
  return (
    <div className="es-sheet-bar">
      <div className="es-sheet-ttl">
        {kicker ? <small>{kicker}</small> : null}
        <b>{title}</b>
      </div>
      {full && (
        <a className="es-sheet-full" href={full}>
          <Icon name="external" className="size-3.5" />
          {fullLabel}
        </a>
      )}
      <button type="button" className="es-sheet-x" onClick={close} aria-label={closeLabel}>
        <Icon name="close" className="size-[18px]" />
      </button>
    </div>
  )
}

export function Sheet({
  id,
  title,
  kicker,
  closeLabel,
  wide = false,
  tall = false,
  param,
  keepOnMove = false,
  children,
}: {
  id: string
  title: string
  kicker?: string
  closeLabel: string
  wide?: boolean
  tall?: boolean
  /** opened by the address: open on arrival, and closing removes `?<param>=` */
  param?: string
  /**
   * stays open when the address changes: a sheet with no link in it whose saves redraw the page (the in-space
   * catalogue, owner 09/12/2026 point 4: after a server redirect, the page's own refresh rewrites the address)
   */
  keepOnMove?: boolean
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const router = useRouter()
  useCloseOnMove(ref, !keepOnMove)
  // after useCloseOnMove: on arrival the address opens it
  useEffect(() => {
    if (param) openDialog(id)
  }, [param, id])
  const close = () => ref.current?.close()
  const onClose = () => {
    if (!param) return
    const url = new URL(window.location.href)
    // a saved form already came back without the parameter: nothing to take away
    if (!url.searchParams.has(param)) return
    url.searchParams.delete(param)
    router.replace(`${url.pathname}${url.search}`, { scroll: false })
  }
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- Esc is the dialog's own
    <dialog
      ref={ref}
      id={id}
      aria-label={title}
      className={`es-sheet${wide ? ' es-sheet--wide' : ''}${tall ? ' es-sheet--tall' : ''}`}
      onClick={(event) => {
        if (event.target === ref.current) close()
      }}
      onClose={onClose}
    >
      <div className="es-sheet-panel">
        <Bar kicker={kicker} title={title} close={close} closeLabel={closeLabel} />
        <div className="es-sheet-body">{children}</div>
      </div>
    </dialog>
  )
}

type UrlOpen = { href: string; title: string; kicker?: string }

/** Open a page of the space in the shared sheet (one per frame) */
export function SheetLink({ href, title, kicker, className, children }: UrlOpen & { className?: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      className={className}
      onClick={(event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        window.dispatchEvent(new CustomEvent<UrlOpen>('es-sheet', { detail: { href, title, kicker } }))
      }}
    >
      {children}
    </a>
  )
}

/** The frame's shared page sheet: an iframe of the page, without the bars (`?embed=1`) */
export function UrlSheet({ closeLabel, fullLabel, loadingLabel }: { closeLabel: string; fullLabel: string; loadingLabel: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [page, setPage] = useState<UrlOpen | null>(null)
  const [loading, setLoading] = useState(true)
  useCloseOnMove(ref)

  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<UrlOpen>).detail
      setLoading(true)
      setPage(detail)
      openDialog(URL_SHEET)
    }
    window.addEventListener('es-sheet', onOpen)
    return () => window.removeEventListener('es-sheet', onOpen)
  }, [])

  const close = () => {
    ref.current?.close()
  }
  const src = page ? `${page.href}${page.href.includes('?') ? '&' : '?'}embed=1` : undefined

  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- Esc is the dialog's own
    <dialog
      ref={ref}
      id={URL_SHEET}
      aria-label={page?.title ?? ''}
      className="es-sheet es-sheet--wide es-sheet--tall"
      onClick={(event) => {
        if (event.target === ref.current) close()
      }}
      onClose={() => setPage(null)}
    >
      <div className="es-sheet-panel" style={{ height: 'calc(100% - 24px)' }}>
        <Bar kicker={page?.kicker} title={page?.title ?? ''} close={close} closeLabel={closeLabel} full={page?.href} fullLabel={fullLabel} />
        <div className="es-sheet-body is-frame">
          {src && <iframe className="es-sheet-frame" src={src} title={page?.title ?? ''} onLoad={() => setLoading(false)} />}
          <div className="es-sheet-load" hidden={!loading}>
            <span className="es-bricks" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            {loadingLabel}
          </div>
        </div>
      </div>
    </dialog>
  )
}
