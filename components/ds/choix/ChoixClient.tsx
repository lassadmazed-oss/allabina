'use client'

import Link from 'next/link'
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { Ico } from '@/components/ds/light'

/**
 * الحركات متاع choix.js (التصميم، 07/12/2026) اللي تحبّ متصفّح: حبّة الترتيب اللي تتزلّق تحت الاختيار، و«مشروعي» —
 * الحبّة الطايرة تحت والورقة اللي تتحلّ من الجنب. الباقي (الفروز، الصفحات، «زيد لمشروعي») روابط ونماذج من الخادم.
 */

const useIso = typeof window === 'undefined' ? useEffect : useLayoutEffect

/** شريط الترتيب: الحبّة الفحمية تقعد تحت الرابط المختار (--px / --pw كيما placeSort في choix.js) */
export function SortBar({ links }: { links: { key: string; href: string; text: string; on: boolean }[] }) {
  const bar = useRef<HTMLDivElement>(null)
  useIso(() => {
    const el = bar.current
    if (!el) return
    const place = () => {
      const a = el.querySelector<HTMLElement>('a[aria-current="true"]')
      if (!a) return
      el.style.setProperty('--px', `${a.offsetLeft}px`)
      el.style.setProperty('--pw', `${a.offsetWidth}px`)
    }
    place()
    window.addEventListener('resize', place)
    void document.fonts?.ready.then(place)
    return () => window.removeEventListener('resize', place)
  }, [links])
  return (
    <div className="ch-sort-bar" ref={bar} id="catalogue-sort">
      <span className="ch-sort-pill" aria-hidden="true" />
      {links.map((x) => (
        <Link key={x.key} className="tap" href={x.href} aria-current={x.on ? 'true' : undefined} scroll={false} data-tri={x.key}>
          {x.text}
        </Link>
      ))}
    </div>
  )
}

/** «مشروعي»: الحبّة تحت، وكي تنزل عليها الورقة من الجنب (dialog) — المحتوى يجي من الخادم */
export function Tray({ pill, title, close, children }: { pill: ReactNode; title: ReactNode; close: string; children: ReactNode }) {
  const sheet = useRef<HTMLDialogElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    const el = sheet.current
    if (!el) return
    const unlock = () => document.documentElement.classList.remove('ch-locked')
    el.addEventListener('close', unlock)
    return () => {
      el.removeEventListener('close', unlock)
      unlock()
      if (timer.current) clearTimeout(timer.current)
    }
  }, [])
  const open = () => {
    const el = sheet.current
    if (!el) return
    if (typeof el.showModal === 'function') el.showModal()
    else el.setAttribute('open', '')
    document.documentElement.classList.add('ch-locked')
  }
  const shut = () => {
    const el = sheet.current
    if (!el?.open) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return el.close()
    el.classList.add('is-closing')
    timer.current = setTimeout(() => {
      el.classList.remove('is-closing')
      el.close()
    }, 250)
  }
  return (
    <>
      <button className="ch-tray" type="button" aria-haspopup="dialog" aria-controls="ch-basket" id="catalogue-basket" onClick={open}>
        {pill}
      </button>
      <dialog
        className="ch-sheet"
        id="ch-basket"
        aria-labelledby="ch-sheet-title"
        ref={sheet}
        onCancel={(e) => {
          e.preventDefault()
          shut()
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) shut()
        }}
      >
        <div className="ch-sheet-in">
          <header className="ch-sheet-head">
            {title}
            <button className="ch-sheet-x" type="button" aria-label={close} onClick={shut}>
              <Ico id="close" className="i" />
            </button>
          </header>
          {children}
        </div>
      </dialog>
    </>
  )
}
