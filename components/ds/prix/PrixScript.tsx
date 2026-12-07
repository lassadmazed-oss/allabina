'use client'

import { useEffect } from 'react'
import { pxNorm, pxPlural } from '@/lib/ds/prix'

/**
 * prix.js متاع التصميم (07/12/2026) سطر بسطر، على الصفحة اللي ترسمها الخادم: البحث بالاسم (عربي بلا شكل، وفرنسي بلا
 * accents)، الأقسام بعددها وهي تتبدّل مع البحث، #gros في العنوان، الشريط اللي يلصق تحت الرأس، وضغطة على سوم في الشريط
 * اللي يدور تورّي بطاقتو وتضويها. ما يرسم شيء: يبدّل hidden والأرقام برك — والصفحة تقعد مخبّية وخفيفة.
 */
export default function PrixScript({ fr }: { fr: boolean }) {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-px]')
    if (!root) return
    const ac = new AbortController()
    const on = { signal: ac.signal }
    const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = root) => r.querySelector<T>(s)
    const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = root) => [...r.querySelectorAll<T>(s)]

    const groups = $$('[data-group]')
    const cards = $$('.px-card')
    const tabs = $$<HTMLButtonElement>('[data-cat]')
    const q = $<HTMLInputElement>('[data-q]')
    const count = $('[data-count]')
    const countW = $('[data-countw]')
    const empty = $('[data-empty]')
    const list = $('[data-list]')
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const plural = (n: number) => pxPlural(n, fr)

    // نصّ البحث: الاسم، الشرح، الوحدة، السوم والملاحظة + اسم القسم — موش المبلغ بالحروف
    const hay = new Map<HTMLElement, string>()
    cards.forEach((c) => hay.set(c, pxNorm(`${$$('h3, .px-det, .px-unit, .px-pl, .px-amt, .px-alt', c).map((x) => x.textContent).join(' ')} ${c.dataset.k || ''}`)))

    let cat = ''
    const groupOf = (c: HTMLElement) => (c.closest('[data-group]') as HTMLElement).dataset.group
    const hit = (c: HTMLElement, words: string[]) => words.every((w) => (hay.get(c) ?? '').includes(w))

    function apply() {
      const words = pxNorm(q ? q.value.trim() : '').split(' ').filter(Boolean)
      let total = 0
      groups.forEach((g) => {
        const inCat = !cat || g.dataset.group === cat
        let n = 0
        $$('.px-card', g).forEach((c) => {
          const ok = inCat && hit(c, words)
          c.hidden = !ok
          if (ok) n++
        })
        g.hidden = n === 0
        total += n
        const gn = $('[data-gn]', g)
        const gw = $('[data-gw]', g)
        if (gn) gn.textContent = String(n)
        if (gw) gw.textContent = plural(n)
      })
      if (count) count.textContent = String(total)
      if (countW) countW.textContent = plural(total)
      if (empty) empty.hidden = total > 0
      // كلّ تبويب يقول قدّاش يعطي مع البحث الحالي
      tabs.forEach((t) => {
        const c = t.dataset.cat
        const n = cards.filter((x) => (!c || groupOf(x) === c) && hit(x, words)).length
        const em = $('em', t)
        if (em) em.textContent = String(n)
      })
    }

    function pick(c: string, scroll: boolean) {
      cat = c
      tabs.forEach((t) => t.setAttribute('aria-pressed', String(t.dataset.cat === c)))
      apply()
      const sel = tabs.find((t) => t.dataset.cat === c)
      if (sel && sel.parentElement && sel.parentElement.scrollWidth > sel.parentElement.clientWidth) sel.scrollIntoView({ inline: 'center', block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
      try {
        history.replaceState(history.state, '', c ? `#${c}` : location.pathname + location.search)
      } catch {
        /* ما يلزمش */
      }
      if (scroll && list) {
        const top = list.getBoundingClientRect().top
        if (top < 0 || top > innerHeight * 0.7) window.scrollTo({ top: Math.max(0, scrollY + top - 140), behavior: reduce ? 'auto' : 'smooth' })
      }
    }

    tabs.forEach((t) => t.addEventListener('click', () => pick(t.dataset.cat ?? '', true), on))
    if (q) {
      q.addEventListener('input', apply, on)
      q.addEventListener(
        'keydown',
        (e) => {
          if (e.key !== 'Enter') return
          e.preventDefault()
          if (list) window.scrollTo({ top: Math.max(0, scrollY + list.getBoundingClientRect().top - 140), behavior: reduce ? 'auto' : 'smooth' })
        },
        on,
      )
      // البحث ما يبعث حتّى شيء (التصميم: onsubmit="return false")
      q.form?.addEventListener('submit', (e) => e.preventDefault(), on)
    }
    $('[data-reset]')?.addEventListener(
      'click',
      () => {
        if (q) q.value = ''
        pick('', true)
        q?.focus({ preventScroll: true })
      },
      on,
    )

    // الشريط ياخذ خطّ وظلّ كي يلصق تحت الرأس
    const bar = $('[data-bar]')
    const sentinel = $('[data-sentinel]')
    let io: IntersectionObserver | null = null
    if (bar && sentinel && 'IntersectionObserver' in window) {
      io = new IntersectionObserver(([e]) => bar.classList.toggle('is-stuck', !e.isIntersecting && e.boundingClientRect.top < 0), { rootMargin: '-80px 0px 0px 0px' })
      io.observe(sentinel)
    }

    // الشريط اللي يدور: الضغطة تورّي البطاقة (حتّى كي قسم ولّا بحث مخبّيها) وتضويها — النسخ اللي يزيدها الدوران زادة
    document.addEventListener(
      'click',
      (e) => {
        const a = (e.target as Element | null)?.closest?.('.px-tk')
        if (!a) return
        const card = document.getElementById((a.getAttribute('href') ?? '').slice(1))
        if (!card) return
        e.preventDefault()
        if (card.hidden) {
          if (q) q.value = ''
          pick('', false)
        }
        card.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' })
        card.classList.remove('is-flash')
        void card.offsetWidth
        card.classList.add('is-flash')
      },
      on,
    )

    // يتحلّ على قسم من العنوان: /prix#fin
    const h = location.hash.slice(1)
    if (h && tabs.some((t) => t.dataset.cat === h)) pick(h, false)
    else apply()

    return () => {
      ac.abort()
      io?.disconnect()
    }
  }, [fr])

  return null
}
