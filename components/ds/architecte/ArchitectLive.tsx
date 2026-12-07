'use client'

import { useEffect } from 'react'
import { installGallery } from '@/components/ds/architecte/gallery'

/** صورة في العارض (gallery.js): الكبيرة، الصغيرة اللي تبان أوّل، السطر، المجموعة (التصميم)، والوصف */
export type DsGalleryItem = { src: string; thumb: string; cap: string; group?: string; alt: string }

type Win = Window & { ALB_GALLERY?: { open: (o: unknown) => void; set: (name: string, o: unknown) => void } }

/**
 * حركة صفحة المعماري = architecte.js متاع التصميم (07/12/2026)، على صفحة مرسومة في الخادم بالمعطيات الحقيقية:
 *   · كلّ تصميم يدور على واجهاتو كي تحطّ الماوس عليه، والضغطة تحلّو في العارض (تبويب لكلّ تصميم)؛
 *   · «من خدمتو» والمربّعات الفوق (data-gallery="works") تتحلّ في العارض؛
 *   · التبويبات الفوق تتبع القسم اللي تقرا فيه، والأرقام تتعدّ، وشريط التليفون يطلع كي «استشيرو» يخرج من الشاشة؛
 *   · «اطبع بطاقتو».
 * «استشيرو» والفورم في ArchitectAsk.tsx، و«اختارو لمشروعي» في ArchitectPick.tsx.
 * المستمعين بالتفويض على الصفحة: البطاقات اللي تزيد مع «شوف الكلّ» (?tous=1) تخدم كيف الأولين.
 */
export default function ArchitectLive({ title, works, designs, firstOf }: { title: string; works: DsGalleryItem[]; designs: DsGalleryItem[]; firstOf: number[] }) {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-aq]')
    if (!root) return
    const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)
    const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)]
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const fine = matchMedia('(hover: hover) and (pointer: fine)').matches
    const ac = new AbortController()
    const on = { signal: ac.signal }
    const observers: IntersectionObserver[] = []
    const timers: number[] = []
    let raf = 0

    /* ---------- العارض ---------- */
    installGallery()
    const G = () => (window as Win).ALB_GALLERY
    if (works.length) G()?.set('works', { title, items: works })

    /* ---------- التصاميم: كلّ واحد يدور على واجهاتو، والضغطة تحلّو في العارض ---------- */
    const view = new WeakMap<Element, number>()
    let spin = 0
    let spinning: Element | null = null
    const show = (card: Element, n: number) => {
      view.set(card, n)
      $$('.aq-dz-views img', card).forEach((im, j) => im.classList.toggle('is-on', j === n))
      $$('.aq-dz-dots i', card).forEach((o, j) => o.classList.toggle('is-on', j === n))
      const name = $('[data-vname]', card)
      const names = (card as HTMLElement).dataset.views?.split('|') ?? []
      if (name && names[n]) name.textContent = names[n]
    }
    const stop = () => {
      window.clearInterval(spin)
      if (spinning) show(spinning, 0)
      spinning = null
    }
    if (fine && !reduce) {
      root.addEventListener(
        'pointerover',
        (e) => {
          const card = (e.target as Element).closest('.aq-dz-card')
          if (!card || card === spinning) return
          stop()
          spinning = card
          const count = $$('.aq-dz-views img', card).length
          if (count < 2) return
          spin = window.setInterval(() => show(card, ((view.get(card) ?? 0) + 1) % count), 950)
        },
        on,
      )
      root.addEventListener(
        'pointerout',
        (e) => {
          if (!spinning) return
          const to = (e as PointerEvent).relatedTarget as Node | null
          if (to && spinning.contains(to)) return
          stop()
        },
        on,
      )
    }
    const tileOf = (k: number): Element | null => {
      const c = firstOf.findIndex((s, q) => k >= s && (q === firstOf.length - 1 || k < firstOf[q + 1]))
      return $(`.aq-dz-ph[data-dz="${c}"]`)?.querySelector('img.is-on') ?? null
    }
    root.addEventListener(
      'click',
      (e) => {
        const btn = (e.target as Element).closest<HTMLElement>('.aq-dz-ph[data-dz]')
        if (!btn || !designs.length) return
        const i = Number(btn.dataset.dz)
        const card = btn.closest('.aq-dz-card')
        const v = card ? (view.get(card) ?? 0) : 0
        const imgs = card ? $$('.aq-dz-views img', card) : []
        G()?.open({ items: designs, index: (firstOf[i] ?? 0) + v, title: btn.dataset.gtitle || title, opener: imgs[v], tile: tileOf })
      },
      on,
    )

    /* ---------- «اطبع بطاقتو» ---------- */
    root.addEventListener(
      'click',
      (e) => {
        if ((e.target as Element).closest('[data-print]')) window.print()
      },
      on,
    )

    /* ---------- شريط التليفون: يطلع كي «استشيرو» الفوق يخرج من الشاشة، ويتخبّى قدّام الفورم ---------- */
    const dock = $('[data-dock]', root)
    const acts = $('[data-acts]', root)
    const ask = $('#ask', root)
    if (dock && acts && ask) {
      let actsOut = false
      let askIn = false
      const sync = () => dock.classList.toggle('is-on', actsOut && !askIn)
      const a = new IntersectionObserver(([e]) => {
        actsOut = !e.isIntersecting && e.boundingClientRect.top < 0
        sync()
      })
      const b = new IntersectionObserver(
        ([e]) => {
          askIn = e.isIntersecting
          sync()
        },
        { threshold: 0.15 },
      )
      a.observe(acts)
      b.observe(ask)
      observers.push(a, b)
    }

    /* ---------- التبويبات تتبع الصفحة ---------- */
    const tabs = $$<HTMLAnchorElement>('[data-tab]', root)
    const secs = tabs.map((t) => document.getElementById(t.dataset.tab ?? '')).filter((s): s is HTMLElement => !!s)
    const seen = new Map<string, number>()
    const io = new IntersectionObserver(
      (list) => {
        list.forEach((e) => seen.set(e.target.id, e.isIntersecting ? e.intersectionRatio : 0))
        const best = secs.map((s) => [s.id, seen.get(s.id) || 0] as const).sort((x, y) => y[1] - x[1])[0]
        if (!best || !best[1]) return
        tabs.forEach((t) => {
          const now = t.dataset.tab === best[0]
          t.classList.toggle('is-on', now)
          if (now) t.setAttribute('aria-current', 'true')
          else t.removeAttribute('aria-current')
          const bar = t.parentElement
          if (now && bar && bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: t.offsetLeft - bar.clientWidth / 2 + t.offsetWidth / 2, behavior: reduce ? 'auto' : 'smooth' })
        })
      },
      { threshold: [0, 0.15, 0.35, 0.6], rootMargin: '-120px 0px -35% 0px' },
    )
    secs.forEach((s) => io.observe(s))
    observers.push(io)

    /* ---------- الأرقام تتعدّ ---------- */
    const counts = $$('[data-count]', root)
    if (!reduce && counts.length) {
      counts.forEach((b) => {
        b.textContent = '0'
      })
      const t0 = performance.now() + 350
      const tick = (now: number) => {
        const k = Math.min(1, Math.max(0, (now - t0) / 1100))
        counts.forEach((b) => {
          b.textContent = String(Math.round(Number(b.dataset.count) * (1 - (1 - k) ** 3)))
        })
        if (k < 1) raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
      // التبويبات المخبّية ما ترسمش الإطارات
      timers.push(
        window.setTimeout(
          () =>
            counts.forEach((b) => {
              b.textContent = b.dataset.count ?? ''
            }),
          2200,
        ),
      )
    }

    return () => {
      ac.abort()
      window.clearInterval(spin)
      cancelAnimationFrame(raf)
      timers.forEach((x) => window.clearTimeout(x))
      observers.forEach((o) => o.disconnect())
      counts.forEach((b) => {
        b.textContent = b.dataset.count ?? ''
      })
    }
  }, [title, works, designs, firstOf])

  return null
}
