'use client'

import { useEffect, useRef } from 'react'
import type { Locale } from '@/lib/i18n'

type State = { type: string; sp: string; zone: string }

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)

/**
 * الفرز في «المكاتب» = architectes.js متاع التصميم (07/12/2026): الزرّين (الكلّ · تصميم داخلي) والاختصاصات يخبّيو
 * البطاقات في نفس الصفحة، الأعداد تتبع النوع، والعنوان يتبدّل بلا ما تتعاود الصفحة (?type · ?specialite · ?zone —
 * نفس مفاتيح lib/filter-key.ts، فالرابط المنسوخ يجي مخبّي). زدنا: الولاية (كانت في الصفحة القديمة).
 * البطاقات مرسومة الكلّ في الخادم (data-sp · data-int · data-zone)، والفرز الأوّل من الرابط.
 */
export default function ArchitectsFilter({ locale, labels, initial }: { locale: Locale; labels: { interior: string; specialties: Record<string, string>; zones: Record<string, string> }; initial: State }) {
  const anchor = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const root = anchor.current?.closest('.ah-list')
    if (!root) return
    const $ = <T extends Element>(s: string) => root.querySelector<T>(s)
    const $$ = <T extends Element>(s: string) => [...root.querySelectorAll<T>(s)]
    const grid = $('[data-grid]')
    if (!grid) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const cards = $$<HTMLElement>('.ah-card')
    const chips = $$<HTMLButtonElement>('.ah-chip')
    const segs = $$<HTMLButtonElement>('.ah-seg [data-type]')
    const zoneSel = $<HTMLSelectElement>('[data-zone-select]')
    const S: State = { ...initial }
    const fr = locale === 'fr'

    const inType = (c: HTMLElement) => !S.type || c.dataset.int === '1'
    const inZone = (c: HTMLElement) => !S.zone || c.dataset.zone === S.zone
    const hasSp = (c: HTMLElement, sp: string | undefined) => !sp || (c.dataset.sp ?? '').split(' ').includes(sp)
    const offices = (n: number) => (fr ? (n === 1 ? 'bureau' : 'bureaux') : n === 1 ? 'مكتب' : n <= 10 ? 'مكاتب' : 'مكتب')

    const paint = (animate: boolean) => {
      let k = 0
      let shown = 0
      cards.forEach((c) => {
        const on = inType(c) && inZone(c) && hasSp(c, S.sp)
        c.hidden = !on
        c.classList.remove('is-show')
        if (!on) return
        shown += 1
        if (animate && !reduce) {
          void c.offsetWidth // restart the entrance
          c.style.setProperty('--k', String(k++))
          c.classList.add('is-show')
        }
      })
      chips.forEach((ch) => {
        const n = cards.filter((c) => inType(c) && inZone(c) && hasSp(c, ch.dataset.sp)).length
        const em = ch.querySelector('em')
        if (em) em.textContent = String(n)
        ch.classList.toggle('is-zero', !n)
        ch.setAttribute('aria-pressed', String(ch.dataset.sp === S.sp))
      })
      segs.forEach((b) => {
        b.setAttribute('aria-pressed', String(b.dataset.type === S.type))
        const em = b.querySelector('em')
        if (em) em.textContent = String(cards.filter((c) => inZone(c) && (!b.dataset.type || c.dataset.int === '1')).length)
      })

      const bits: string[] = []
      if (S.type) bits.push(labels.interior)
      if (S.sp) bits.push(labels.specialties[S.sp] ?? S.sp)
      if (S.zone) bits.push(labels.zones[S.zone] ?? '')
      const count = $('[data-count]')
      if (count) count.innerHTML = `<b>${shown}</b> ${offices(shown)}${bits.map((t) => `<span><i>·</i>${esc(t)}</span>`).join('')}`
      const empty = $<HTMLElement>('[data-empty]')
      if (empty) empty.hidden = shown > 0
      $$<HTMLButtonElement>('.ah-clear[data-clear]').forEach((b) => {
        b.hidden = !S.type && !S.sp && !S.zone
      })
      if (zoneSel) zoneSel.value = S.zone

      const u = new URL(window.location.href)
      ;([['type', S.type], ['specialite', S.sp], ['zone', S.zone]] as const).forEach(([n, v]) => (v ? u.searchParams.set(n, v) : u.searchParams.delete(n)))
      window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash)
    }

    const ac = new AbortController()
    const on = { signal: ac.signal }
    chips.forEach((ch) =>
      ch.addEventListener(
        'click',
        () => {
          S.sp = ch.dataset.sp ?? ''
          paint(true)
        },
        on,
      ),
    )
    segs.forEach((b) =>
      b.addEventListener(
        'click',
        () => {
          if (S.type === (b.dataset.type ?? '')) return
          S.type = b.dataset.type ?? ''
          // a specialty with nobody left in the new type is dropped instead of showing an empty list
          if (S.sp && !cards.some((c) => inType(c) && inZone(c) && hasSp(c, S.sp))) S.sp = ''
          paint(true)
        },
        on,
      ),
    )
    zoneSel?.addEventListener(
      'change',
      () => {
        S.zone = zoneSel.value
        paint(true)
      },
      on,
    )
    $$('[data-clear]').forEach((b) =>
      b.addEventListener(
        'click',
        () => {
          S.type = ''
          S.sp = ''
          S.zone = ''
          paint(true)
        },
        on,
      ),
    )
    paint(false)
    return () => ac.abort()
  }, [initial, labels, locale])

  return <span ref={anchor} hidden />
}
