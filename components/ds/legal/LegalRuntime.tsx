'use client'

import { useEffect } from 'react'

/**
 * legal.js متاع التصميم (conditions، confidentialite، contact) كيما هو: الفهرس يعلّم المادّة اللي تقرا فيها، «اطبع
 * الصفحة» تطبع، و«انسخ» تنسخ الرقم، الإيميل، العنوان ولّا المعرّف الوحيد. يتسكّر كي تتبدّل الصفحة.
 */
export default function LegalRuntime({ copied }: { copied: string }) {
  useEffect(() => {
    const root = document.querySelector('.ds-c-legal')
    if (!root) return
    const $$ = <T extends Element>(s: string) => [...root.querySelectorAll<T>(s)]
    const ac = new AbortController()
    const on = { signal: ac.signal }
    const timers: number[] = []

    /* ---------- الفهرس: المادّة اللي قدّامك ---------- */
    const links = $$<HTMLAnchorElement>('.lg-toc a[href^="#"]')
    const arts = links.map((a) => document.getElementById((a.getAttribute('href') ?? '').slice(1))).filter((x): x is HTMLElement => !!x)
    let raf = 0
    if (arts.length) {
      const mark = () => {
        raf = 0
        // آخر مادّة فات راسها الثلث الفوقاني من الشاشة؛ في آخر الصفحة، آخر مادّة
        let cur = arts[0]
        for (const el of arts) if (el.getBoundingClientRect().top < window.innerHeight * 0.35) cur = el
        if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) cur = arts[arts.length - 1]
        links.forEach((a) => a.setAttribute('aria-current', String(a.getAttribute('href') === `#${cur.id}`)))
      }
      window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(mark) }, { passive: true, signal: ac.signal })
      mark()
    }

    /* ---------- اطبع ---------- */
    $$<HTMLButtonElement>('[data-print]').forEach((b) => b.addEventListener('click', () => window.print(), on))

    /* ---------- انسخ ---------- */
    $$<HTMLButtonElement>('.ct-copy[data-copy]').forEach((btn) => {
      const label = btn.getAttribute('aria-label') ?? ''
      let back = 0
      btn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(btn.dataset.copy ?? '')
        } catch {
          return
        }
        btn.classList.add('is-done')
        btn.setAttribute('aria-label', copied)
        clearTimeout(back)
        back = window.setTimeout(() => {
          btn.classList.remove('is-done')
          btn.setAttribute('aria-label', label)
        }, 1800)
        timers.push(back)
      }, on)
    })

    return () => {
      ac.abort()
      cancelAnimationFrame(raf)
      timers.forEach(clearTimeout)
    }
  }, [copied])
  return null
}
