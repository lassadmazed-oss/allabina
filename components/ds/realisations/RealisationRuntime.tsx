'use client'

import { useEffect } from 'react'
import { closeGallery, galleryIsOpen, openGallery } from '@/components/ds/gallery/gallery'

/** صورة في العارض: [المعرّف، «25/11» (الفرز بالأيّام)، السطر تحت العنوان، الوصف] */
export type StoryPhoto = [string, string, string, string]

/**
 * realisation.js متاع التصميم كيما هو (07/12/2026): الصور في العارض المشترك (`[data-gallery="story"][data-index]`)،
 * الخانات تبطّل تلمع كي تتحمّل صورتها، الكروت فوق تتبدّل كلّ شويّة، الأرقام تعدّ، شريط الأيّام يتبع النهار اللي
 * تقرا فيه، و«انسخ الرابط». الكلام بلغة الصفحة.
 */
export default function RealisationRuntime({ title, photos, copied }: { title: string; photos: StoryPhoto[]; copied: [string, string, string] }) {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('.ds-c-realisation')
    if (!root) return
    const $ = <T extends Element>(s: string, r: ParentNode = root) => r.querySelector<T>(s)
    const $$ = <T extends Element>(s: string, r: ParentNode = root) => [...r.querySelectorAll<T>(s)]
    const ac = new AbortController()
    const on = { signal: ac.signal }
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const timers: number[] = []
    const observers: IntersectionObserver[] = []
    const url = (id: string, w: number) => `/api/files/site/${id}?w=${w}`

    /* ---------- العارض ---------- */
    const items = photos.map(([id, dm, cap, alt]) => ({ src: url(id, 1280), thumb: url(id, 320), group: dm, cap, alt }))
    root.addEventListener(
      'click',
      (e) => {
        const t = (e.target as HTMLElement).closest<HTMLElement>('[data-gallery="story"]')
        if (!t || !items.length) return
        e.preventDefault()
        openGallery({
          items,
          title,
          index: Number(t.dataset.index) || 0,
          opener: t,
          // السكّان يطير للخانة اللي تورّي الصورة (اللي في الشاشة، وإلّا الأخيرة)
          tile: (i) => {
            const all = $$<HTMLElement>(`[data-gallery="story"][data-index="${i}"]`).filter((el) => el.querySelector('img'))
            return (
              all.find((el) => {
                const r = el.getBoundingClientRect()
                return r.width && r.bottom > 0 && r.top < innerHeight
              }) ||
              all[all.length - 1] ||
              null
            )
          },
        })
      },
      on,
    )
    /* الخانات تبطّل تلمع كي صورتها تحضر */
    $$<HTMLImageElement>('.rz-ph img, .rz-card img').forEach((im) => {
      // الصورة في <picture> (AVIF، السرعة S2): الخانة هي أمّ الـ<picture>
      const done = () => (im.closest('picture') ?? im).parentElement?.classList.add('is-loaded')
      if (im.complete && im.naturalWidth) done()
      else im.addEventListener('load', done, { once: true, signal: ac.signal })
    })

    /* ---------- الكروت فوق: اللي قدّام تطير لتالي كلّ شويّة ---------- */
    const deck = $<HTMLElement>('[data-deck]')
    if (deck && !reduce) {
      const cards = $$<HTMLElement>('.rz-card', deck)
      let hold = false
      let seen = true
      deck.addEventListener('pointerenter', () => (hold = true), on)
      deck.addEventListener('pointerleave', () => (hold = false), on)
      deck.addEventListener('focusin', () => (hold = true), on)
      deck.addEventListener('focusout', () => (hold = false), on)
      const io = new IntersectionObserver(([en]) => (seen = en.isIntersecting))
      io.observe(deck)
      observers.push(io)
      const turn = () => {
        if (hold || !seen || document.hidden || galleryIsOpen()) return
        const top = cards.find((c) => c.dataset.pos === '0')
        if (!top || top.classList.contains('is-flick')) return
        top.classList.add('is-flick')
        cards.forEach((c) => {
          if (c !== top) c.dataset.pos = String(Number(c.dataset.pos) - 1)
        })
        top.addEventListener(
          'animationend',
          () => {
            top.dataset.pos = String(cards.length - 1)
            top.classList.remove('is-flick')
          },
          { once: true, signal: ac.signal },
        )
      }
      if (cards.length > 1)
        timers.push(
          window.setTimeout(() => {
            deck.classList.add('is-live')
            timers.push(window.setInterval(turn, 3800))
          }, 2200),
        )
    }

    /* ---------- الأرقام تعدّ كي الواجهة تبان ---------- */
    const nums = $$<HTMLElement>('[data-count]')
    if (nums.length && !reduce) {
      nums.forEach((b) => (b.textContent = '0'))
      const run = () =>
        nums.forEach((b) => {
          const to = Number(b.dataset.count)
          const t0 = performance.now() + 450
          const tick = (now: number) => {
            const k = Math.min(1, Math.max(0, (now - t0) / 1100))
            b.textContent = String(Math.round(to * (1 - Math.pow(1 - k, 3))))
            if (k < 1 && !ac.signal.aborted) requestAnimationFrame(tick)
          }
          requestAnimationFrame(tick)
        })
      const io = new IntersectionObserver(([en]) => {
        if (en.isIntersecting) {
          io.disconnect()
          run()
        }
      })
      io.observe(nums[0])
      observers.push(io)
    }

    /* ---------- شريط الأيّام يتبع النهار اللي تقرا فيه ---------- */
    const rail = $<HTMLElement>('[data-rail]')
    const links = $$<HTMLElement>('[data-day]', rail ?? root)
    const blocks = $$<HTMLElement>('[data-day-block]')
    const daysBox = $<HTMLElement>('.rz-days')
    if (rail && blocks.length && daysBox) {
      let raf = 0
      let cur = -1
      const pick = () => {
        raf = 0
        const line = rail.getBoundingClientRect().bottom + window.innerHeight * 0.18
        let k = 0
        blocks.forEach((b, i) => {
          if (b.getBoundingClientRect().top < line) k = i
        })
        if (k !== cur) {
          cur = k
          links.forEach((a, i) => {
            a.classList.toggle('is-on', i === k)
            if (i === k) a.setAttribute('aria-current', 'true')
            else a.removeAttribute('aria-current')
          })
        }
        const r = daysBox.getBoundingClientRect()
        const p = Math.min(1, Math.max(0, (line - r.top) / r.height))
        rail.style.setProperty('--p', p.toFixed(4))
      }
      const ask = () => {
        if (!raf) raf = requestAnimationFrame(pick)
      }
      window.addEventListener('scroll', ask, { passive: true, signal: ac.signal })
      window.addEventListener('resize', ask, on)
      pick()
    }

    /* ---------- «انسخ الرابط» ---------- */
    const [done, failed, label] = copied
    $$<HTMLButtonElement>('[data-copy]').forEach((b) =>
      b.addEventListener(
        'click',
        async () => {
          const share = b.dataset.copy ?? location.href
          let ok = false
          try {
            await navigator.clipboard.writeText(share)
            ok = true
          } catch {
            const t = document.createElement('textarea')
            t.value = share
            t.setAttribute('readonly', '')
            t.style.cssText = 'position:fixed;opacity:0'
            document.body.appendChild(t)
            t.select()
            try {
              ok = document.execCommand('copy')
            } catch {
              ok = false
            }
            t.remove()
          }
          const text = $<HTMLElement>('[data-copy-t]', b)
          const was = text ? text.textContent : ''
          b.classList.add('is-done')
          if (text) text.textContent = ok ? done : failed
          b.setAttribute('aria-label', ok ? done : failed)
          timers.push(
            window.setTimeout(() => {
              b.classList.remove('is-done')
              if (text) text.textContent = was
              b.setAttribute('aria-label', label)
            }, 1800),
          )
        },
        on,
      ),
    )

    return () => {
      ac.abort()
      observers.forEach((io) => io.disconnect())
      timers.forEach((id) => {
        clearTimeout(id)
        clearInterval(id)
      })
      closeGallery()
    }
  }, [title, photos, copied])
  return null
}
