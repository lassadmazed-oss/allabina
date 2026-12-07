'use client'

import { useEffect } from 'react'
import { installGallery } from '@/components/ds/architecte/gallery'

/** صورة في العارض (gallery.js): الكبيرة، الصغيرة اللي تبان أوّل، السطر والوصف */
export type PvPhoto = { src: string; thumb: string; cap: string; alt: string }

type Win = Window & { ALB_GALLERY?: { open: (o: unknown) => void } }

/**
 * حركة صفحة الشريك = partenaire.js متاع التصميم (07/12/2026)، على صفحة مرسومة في الخادم بالمعطيات الحقيقية:
 *   · «اطلب عرض سعر» (فوق وفي شريط التليفون) يهزّ لبطاقة الطلب ويحطّ الفوكيس على الاسم؛
 *   · شريط التليفون يطلع كي أزرار الفوق يخرجو من الشاشة، ويتخبّى قدّام بطاقة الطلب؛
 *   · الغلاف و«كلّ الصور» يتحلّو في العارض المشترك (gallery.ts)؛
 *   · «اطبع» (كانت في الصفحة القديمة).
 * الفورم في PartnerAsk.tsx و«+» في PartnerPick.tsx.
 */
export default function PartnerLive({ title, photos }: { title: string; photos: PvPhoto[] }) {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('.ds-c-partenaire .pv')
    if (!root) return
    const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const ac = new AbortController()
    const on = { signal: ac.signal }
    const observers: IntersectionObserver[] = []
    let timer = 0

    /* ---------- «اطلب»: يهزّ للبطاقة ---------- */
    root.addEventListener(
      'click',
      (e) => {
        const a = (e.target as Element).closest('[data-ask-btn]')
        if (!a) return
        e.preventDefault()
        const card = $('.pv-card', root)
        if (!card) return
        const r = card.getBoundingClientRect()
        if (r.top < 90 || r.bottom > window.innerHeight) window.scrollTo({ top: window.scrollY + r.top - 110, behavior: reduce ? 'auto' : 'smooth' })
        window.clearTimeout(timer)
        timer = window.setTimeout(() => {
          const form = $<HTMLFormElement>('[data-form]', root)
          ;(form && !form.hidden ? $<HTMLInputElement>('#pv-f-name', root) : $('[data-done]', root))?.focus({ preventScroll: true })
        }, reduce ? 0 : 450)
      },
      on,
    )

    /* ---------- «اطبع» ---------- */
    root.addEventListener(
      'click',
      (e) => {
        if ((e.target as Element).closest('[data-print]')) window.print()
      },
      on,
    )

    /* ---------- شريط التليفون ---------- */
    const dock = $('[data-dock]', root)
    const acts = $('.pv-acts', root)
    const side = $('.pv-side', root)
    if (dock && acts && side && 'IntersectionObserver' in window) {
      let heroOut = false
      let cardIn = false
      const paint = () => {
        const shown = heroOut && !cardIn
        dock.classList.toggle('is-on', shown)
        dock.setAttribute('aria-hidden', String(!shown))
        document.body.classList.toggle('pv-dock-on', shown)
        dock.querySelectorAll('a').forEach((a) => {
          a.tabIndex = shown ? 0 : -1
        })
      }
      const a = new IntersectionObserver(([en]) => {
        heroOut = !en.isIntersecting && en.boundingClientRect.top < 0
        paint()
      })
      // البطاقة تتحسب وصلت كي فوقها يعدّي الثلث اللوطاني متاع الشاشة
      const b = new IntersectionObserver(
        ([en]) => {
          cardIn = en.isIntersecting
          paint()
        },
        { rootMargin: '0px 0px -35% 0px' },
      )
      a.observe(acts)
      b.observe(side)
      observers.push(a, b)
    }

    /* ---------- التصاور: العارض المشترك ---------- */
    const cover = $('[data-cover]', root)
    if (cover && photos.length) {
      installGallery()
      const tiles = [...cover.querySelectorAll('.pv-cv')]
      cover.addEventListener(
        'click',
        (e) => {
          const btn = (e.target as Element).closest<HTMLElement>('[data-photo]')
          const G = (window as Win).ALB_GALLERY
          if (!btn || !G) return
          G.open({ items: photos, index: Number(btn.dataset.photo) || 0, title, opener: btn, tile: (i: number) => tiles[i] ?? null })
        },
        on,
      )
    }

    return () => {
      ac.abort()
      window.clearTimeout(timer)
      for (const o of observers) o.disconnect()
      document.body.classList.remove('pv-dock-on')
    }
  }, [title, photos])

  return null
}
