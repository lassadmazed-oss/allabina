'use client'

import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import Icon from '@/components/Icon'
import '@/styles/v4/photo-viewer.css'

/**
 * One photo viewer for the site's photos (owner 10/12/2026: «not full page like that — a clean popup, and I can slide
 * and see all images»). Mount it anywhere on a page (once or many times: one instance owns the page); it opens any
 * `a[data-pv]` link (lib/photo-view.ts `photoLink`) over the page:
 * - the photo fitted on a dark backdrop, the page doesn't move or scroll behind it;
 * - all the photos of that report/day (`[data-pv-group]`, else `<main>`): swipe on a phone, ← → and the side arrows on a
 *   computer (RTL: «next» is to the left), a counter «3 / 12», a strip of thumbnails, the caption and who/when/report;
 * - closes with ×, Esc, a tap on the backdrop or a swipe down; focus goes back to the photo that was tapped;
 * - the neighbours preload; the stored sizes only (640–1280, thumbnails 160).
 */

type Photo = { src: string; set: string; thumb: string; caption: string; meta: string; alt: string }

const WORDS = {
  ar: { label: 'الصور', close: 'سكّر', prev: 'الصورة اللي قبل', next: 'الصورة اللي بعد', photo: 'الصورة', thumbs: 'كلّ الصور' },
  fr: { label: 'Photos', close: 'Fermer', prev: 'Photo précédente', next: 'Photo suivante', photo: 'Photo', thumbs: 'Toutes les photos' },
} as const

const LINK = 'a[data-pv]'
const SWIPE = 50
const CLOSE_DOWN = 90

/** the page's one viewer, however many are mounted */
let owner: symbol | null = null

const readLink = (a: HTMLAnchorElement): Photo => {
  const img = a.querySelector('img')
  return {
    src: a.dataset.pv ?? a.href,
    set: a.dataset.pvSet ?? '',
    thumb: a.dataset.pvThumb ?? a.dataset.pv ?? a.href,
    caption: a.dataset.pvCaption ?? '',
    meta: a.dataset.pvMeta ?? '',
    alt: a.dataset.pvCaption ?? img?.alt ?? '',
  }
}

const preload = (p: Photo | undefined) => {
  if (!p) return
  const im = new Image()
  im.decoding = 'async'
  im.sizes = '100vw'
  if (p.set) im.srcset = p.set
  im.src = p.src
}

export default function PhotoViewer() {
  const [me] = useState(() => Symbol('photo-viewer'))
  const [mine, setMine] = useState(false)
  const [photos, setPhotos] = useState<Photo[]>([])
  const [index, setIndex] = useState(-1)
  const [rtl, setRtl] = useState(false)
  const [words, setWords] = useState<(typeof WORDS)[keyof typeof WORDS]>(WORDS.ar)
  const dialog = useRef<HTMLDialogElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const strip = useRef<HTMLOListElement>(null)
  const from = useRef<HTMLElement | null>(null)
  const drag = useRef<{ x: number; y: number; id: number } | null>(null)
  const open = index >= 0 && photos.length > 0

  // the first one mounted owns the page; the others stay empty
  useEffect(() => {
    if (owner) return
    owner = me
    setMine(true)
    return () => {
      if (owner === me) owner = null
    }
  }, [me])

  // a tap on a photo link: the viewer, on the photos of its report/day
  useEffect(() => {
    if (!mine) return
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest<HTMLAnchorElement>(LINK)
      if (!a) return
      e.preventDefault()
      const scope = a.closest('[data-pv-group]') ?? a.closest('main') ?? document.body
      const links = [...scope.querySelectorAll<HTMLAnchorElement>(LINK)]
      const html = document.documentElement
      setRtl((html.getAttribute('dir') ?? getComputedStyle(html).direction) === 'rtl')
      setWords(html.lang.startsWith('fr') ? WORDS.fr : WORDS.ar)
      from.current = a
      setPhotos(links.map(readLink))
      setIndex(Math.max(0, links.indexOf(a)))
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [mine])

  // open as a modal over the page; the page doesn't scroll behind it
  useEffect(() => {
    const d = dialog.current
    if (!open || !d || d.open) return
    const html = document.documentElement
    const before = html.style.overflow
    html.style.overflow = 'hidden'
    d.showModal()
    return () => {
      html.style.overflow = before
    }
  }, [open])

  const go = useCallback(
    (step: number) => {
      setIndex((i) => {
        const n = photos.length
        if (n < 2) return i
        return (i + step + n) % n
      })
    },
    [photos.length]
  )

  const close = useCallback(() => dialog.current?.close(), [])

  // after it closes (×, Esc, backdrop, swipe down): back to the photo that was tapped
  const onClose = () => {
    setIndex(-1)
    setPhotos([])
    const back = from.current
    from.current = null
    back?.focus({ preventScroll: true })
  }

  // the neighbours load before they're needed; the current thumbnail stays in view
  useEffect(() => {
    if (!open) return
    preload(photos[(index + 1) % photos.length])
    preload(photos[(index - 1 + photos.length) % photos.length])
    strip.current?.querySelector<HTMLElement>('[aria-current="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [open, index, photos])

  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      // RTL: the next photo is to the left
      const forward = (e.key === 'ArrowRight') !== rtl
      go(forward ? 1 : -1)
    } else if (e.key === 'Home') {
      e.preventDefault()
      setIndex(0)
    } else if (e.key === 'End') {
      e.preventDefault()
      setIndex(photos.length - 1)
    }
  }

  const img = () => stage.current?.querySelector<HTMLImageElement>('.pvw-img') ?? null
  const onPointerDown = (e: ReactPointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
  }
  const onPointerMove = (e: ReactPointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId || e.pointerType === 'mouse') return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    const el = img()
    if (el) el.style.transform = Math.abs(dx) >= Math.abs(dy) ? `translateX(${dx}px)` : dy > 0 ? `translateY(${dy}px)` : ''
  }
  const onPointerUp = (e: ReactPointerEvent) => {
    const d = drag.current
    drag.current = null
    const el = img()
    if (el) el.style.transform = ''
    if (!d || d.id !== e.pointerId) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(dy)) {
      // a swipe to the left brings the next photo (to the right in RTL)
      go((dx < 0) !== rtl ? 1 : -1)
    } else if (dy > CLOSE_DOWN && dy > Math.abs(dx)) {
      close()
    } else if (Math.abs(dx) < 6 && Math.abs(dy) < 6 && e.target === e.currentTarget) {
      // a tap on the dark around the photo
      close()
    }
  }

  if (!mine) return null
  const p = open ? photos[index] : null

  // straight into <body> (10/12/2026): mounted inside a closed <details> fold (the material page), the popup opened
  // but was never drawn; no ancestor's fold, overflow or transform can touch it there
  return createPortal(
    <dialog
      ref={dialog}
      className="pvw"
      aria-label={words.label}
      dir={rtl ? 'rtl' : 'ltr'}
      onClose={onClose}
      onKeyDown={onKeyDown}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      {p && (
        <>
          <div className="pvw-top">
            <span className="pvw-count" aria-live="polite">
              <span className="sr-only">{words.photo} </span>
              <bdi dir="ltr">
                {index + 1} / {photos.length}
              </bdi>
            </span>
            <button type="button" className="pvw-btn pvw-close" onClick={close} aria-label={words.close} autoFocus>
              <Icon name="close" className="size-6" />
            </button>
          </div>

          <div
            ref={stage}
            className="pvw-stage"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={() => {
              drag.current = null
              const el = img()
              if (el) el.style.transform = ''
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- the stored sizes, chosen by the browser */}
            <img key={p.src} className="pvw-img" src={p.src} srcSet={p.set || undefined} sizes="100vw" alt={p.alt} decoding="async" draggable={false} />
            {photos.length > 1 && (
              <>
                <button type="button" className="pvw-btn pvw-side pvw-prev" onClick={() => go(-1)} aria-label={words.prev}>
                  <Icon name="chevron" className="pvw-ch size-7" />
                </button>
                <button type="button" className="pvw-btn pvw-side pvw-next" onClick={() => go(1)} aria-label={words.next}>
                  <Icon name="chevron" className="pvw-ch size-7" />
                </button>
              </>
            )}
          </div>

          {(p.caption || p.meta) && (
            <div className="pvw-cap">
              {p.caption && (
                <p className="pvw-cap-t" dir="auto">
                  {p.caption}
                </p>
              )}
              {p.meta && <p className="pvw-cap-m">{p.meta}</p>}
            </div>
          )}

          {photos.length > 1 && (
            <ol ref={strip} className="pvw-strip" aria-label={words.thumbs}>
              {photos.map((x, i) => (
                <li key={`${x.src}-${i}`}>
                  <button type="button" className="pvw-thumb" aria-current={i === index ? 'true' : undefined} aria-label={`${words.photo} ${i + 1}`} onClick={() => setIndex(i)}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- 160 px thumbnails */}
                    <img src={x.thumb} alt="" loading="lazy" decoding="async" draggable={false} />
                  </button>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </dialog>,
    document.body,
  )
}
