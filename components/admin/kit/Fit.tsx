'use client'

import { useEffect, useRef } from 'react'
import '@/styles/v4/admin-fit.css'

/**
 * A long list that scrolls inside its own box, so the admin page fits one screen (owner 08/12/2026, «admin compact»): the
 * title, the filters and the totals above it stay put, and what follows it (a pager, the phone tab bar) stays in view.
 *
 * The box takes the height left on the screen once what sits above it and under it is counted, never less than `min`
 * pixels: on a screen too short for that, the page scrolls as before. Without JavaScript it is simply capped at the
 * screen's height.
 */
export default function Fit({
  children,
  min = 220,
  className,
  id,
  label,
}: {
  children: React.ReactNode
  /** the smallest useful height, in px */
  min?: number
  className?: string
  id?: string
  /** read by screen readers: the box is a scrolling region */
  label?: string
}) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const box = ref.current
    if (!box) return
    const main = box.closest<HTMLElement>('.ak-main')
    const page = box.closest<HTMLElement>('.ak-page') ?? main
    let frame = 0
    let last = ''
    let shown = false
    const fit = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const r = box.getBoundingClientRect()
        const top = r.top + window.scrollY
        // what follows the box: the rest of the page, then the frame's own bottom room (the phone tab bar is in it)
        const below = (page ? Math.max(0, page.getBoundingClientRect().bottom - r.bottom) : 0) + (main ? parseFloat(getComputedStyle(main).paddingBottom) || 0 : 0)
        const off = `${Math.max(0, Math.round(top + below))}px`
        if (off !== last) {
          last = off
          box.style.setProperty('--fit-off', off)
        }
        // a link to an anchor inside the box (a notification to «/admin/achats#transports», 09/12/2026): the browser
        // jumped to it before the box had its height, so the box never scrolled. Once, now that it has, bring it into view
        if (!shown) {
          shown = true
          let id = ''
          try {
            id = decodeURIComponent(window.location.hash.slice(1))
          } catch {}
          const target = id ? document.getElementById(id) : null
          if (target && box.contains(target)) requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }))
        }
      })
    }
    fit()
    const watch = new ResizeObserver(fit)
    if (page) watch.observe(page)
    window.addEventListener('resize', fit)
    document.fonts?.ready.then(fit).catch(() => {})
    return () => {
      cancelAnimationFrame(frame)
      watch.disconnect()
      window.removeEventListener('resize', fit)
    }
  }, [])

  return (
    <div
      ref={ref}
      id={id}
      className={`ak-fit${className ? ` ${className}` : ''}`}
      style={{ '--fit-min': `${min}px` } as React.CSSProperties}
      role={label ? 'region' : undefined}
      aria-label={label}
      tabIndex={label ? 0 : undefined}
    >
      {children}
    </div>
  )
}
