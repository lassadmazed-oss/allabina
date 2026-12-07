'use client'

import { useEffect, useRef } from 'react'
import { howManyHtml } from '@/components/ds/annuaire/words'
import { fold } from '@/lib/search-fold'

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)

/**
 * الفرز في «دليل الشركات» = annuaire.js متاع التصميم (07/12/2026، إعادة التصميم الكاملة): البحث بالاسم (مع «/» من
 * الكلافيي)، الولاية، وأزرار الأصناف يخبّيو البطاقات في نفس الصفحة؛ عدد كلّ زرّ يتبع الفلاتر الأخرى؛ الجملة فوق
 * تقول قدّاش وفين؛ «نحّي الفلاتر»؛ والعنوان يتبدّل (?cat · ?w · ?q) ويتقرا كي تتحلّ الصفحة (الصفحة مخبّية، ما تقراش
 * العنوان في الخادم). البطاقات مرسومة الكلّ في الخادم (data-cat · data-wil · data-reg · data-s).
 *
 * زدنا: جهات الحاسبة (كانت في الصفحة القديمة) في نفس قائمة الولاية — قيمتها «r:<الجهة>»، وشركة في زوز جهات
 * (جرجيس وجربة) تبان في الزوز (data-reg).
 */
export default function AnnuaireFilter({ fr, every }: { fr: boolean; every: string }) {
  const anchor = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const root = anchor.current?.closest('.an-body')
    if (!root) return
    const $ = <T extends Element>(s: string) => root.querySelector<T>(s)
    const $$ = <T extends Element>(s: string) => [...root.querySelectorAll<T>(s)]
    const grid = $('[data-grid]')
    const q = $<HTMLInputElement>('[data-q]')
    const wil = $<HTMLSelectElement>('[data-wil]')
    const form = $<HTMLFormElement>('[data-find]')
    const countEl = $('[data-count]')
    const empty = $<HTMLElement>('[data-empty]')
    const headClear = $<HTMLButtonElement>('.an-head [data-clear]')
    if (!grid || !q || !wil || !form || !countEl || !empty) return
    const cards = $$<HTMLElement>('.an-card')
    const chips = $$<HTMLButtonElement>('.an-chip')
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const catName = (k: string) => chips.find((b) => b.dataset.cat === k)?.querySelector('.an-chip-t')?.textContent ?? ''
    const howMany = (n: number) => howManyHtml(n, fr)
    /** الزرّ المختار يجي قدّام العين في سطرو، بلا ما تتحرّك الصفحة */
    const showChip = (b: HTMLElement | undefined, smooth: boolean) => {
      const row = b?.parentElement
      if (!b || !row) return
      const br = b.getBoundingClientRect()
      const rr = row.getBoundingClientRect()
      const d = br.left < rr.left + 8 ? br.left - rr.left - 16 : br.right > rr.right - 8 ? br.right - rr.right + 16 : 0
      if (d) row.scrollBy({ left: d, behavior: smooth && !reduce ? 'smooth' : 'auto' })
    }

    const S = { cat: '', w: '', q: '' }
    const inPlace = (c: HTMLElement) => {
      if (!S.w) return true
      if (S.w.startsWith('r:')) return (c.dataset.reg ?? '').split(' ').includes(S.w.slice(2))
      return c.dataset.wil === S.w
    }
    const fits = (c: HTMLElement, words: string[], cat: string) => (!cat || c.dataset.cat === cat) && inPlace(c) && words.every((w) => (c.dataset.s ?? '').includes(w))

    const apply = ({ animateAll = false } = {}) => {
      const words = fold(S.q).split(/\s+/).filter(Boolean)
      let n = 0
      let k = 0
      cards.forEach((c) => {
        const ok = fits(c, words, S.cat)
        const wasHidden = c.hidden
        c.hidden = !ok
        if (!ok) return
        n++
        if (!reduce && (wasHidden || animateAll)) {
          c.style.setProperty('--k', String(Math.min(k++, 14)))
          c.classList.remove('is-show')
          void c.offsetWidth
          c.classList.add('is-show')
        }
      })

      // قدّاش يورّي كلّ زرّ بالفلاتر الأخرى كيف ما هي
      chips.forEach((b) => {
        const m = cards.reduce((t, c) => t + (fits(c, words, b.dataset.cat ?? '') ? 1 : 0), 0)
        const em = b.querySelector('em')
        if (em) em.textContent = String(m)
        b.classList.toggle('is-zero', m === 0)
        b.setAttribute('aria-pressed', String((b.dataset.cat ?? '') === S.cat))
      })

      const where = S.w ? (wil.selectedOptions[0]?.textContent ?? '') : ''
      const parts = [howMany(n)]
      if (S.cat) parts.push(esc(catName(S.cat)))
      parts.push(S.w ? `${fr ? 'dans' : 'في'} ${esc(where)}` : every)
      if (S.q.trim()) parts.push(fr ? `avec « ${esc(S.q.trim())} »` : `فيها «${esc(S.q.trim())}»`)
      countEl.innerHTML = parts.join('<i>·</i>')

      empty.hidden = n > 0
      if (headClear) headClear.hidden = !(S.cat || S.w || S.q.trim())

      const u = new URL(window.location.href)
      for (const p of ['cat', 'w', 'q'] as const) {
        const val = p === 'q' ? S.q.trim() : S[p]
        if (val) u.searchParams.set(p, val)
        else u.searchParams.delete(p)
      }
      if (u.href !== window.location.href) window.history.replaceState(window.history.state, '', u)
    }

    // ---------- البحث ----------
    let t = 0
    const onInput = () => {
      window.clearTimeout(t)
      t = window.setTimeout(() => {
        S.q = q.value
        apply()
      }, 90)
    }
    const onSubmit = (e: Event) => {
      e.preventDefault()
      window.clearTimeout(t)
      S.q = q.value
      apply()
      q.blur()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return
      const el = document.activeElement as HTMLElement | null
      if (/INPUT|TEXTAREA|SELECT/.test(el?.tagName ?? '') || el?.isContentEditable) return
      e.preventDefault()
      q.focus()
    }
    // ---------- الولاية ولّا الجهة ----------
    const onWil = () => {
      S.w = wil.value
      apply()
    }
    // ---------- الأصناف ----------
    const onChip = (e: Event) => {
      const b = e.currentTarget as HTMLButtonElement
      S.cat = (b.dataset.cat ?? '') === S.cat ? '' : (b.dataset.cat ?? '')
      apply()
      showChip(chips.find((c) => (c.dataset.cat ?? '') === S.cat), true)
    }
    // ---------- نحّي الكلّ ----------
    const onClear = () => {
      S.cat = ''
      S.w = ''
      S.q = ''
      q.value = ''
      wil.value = ''
      apply({ animateAll: true })
    }
    const clears = $$<HTMLButtonElement>('[data-clear]')
    q.addEventListener('input', onInput)
    form.addEventListener('submit', onSubmit)
    document.addEventListener('keydown', onKey)
    wil.addEventListener('change', onWil)
    chips.forEach((b) => b.addEventListener('click', onChip))
    clears.forEach((b) => b.addEventListener('click', onClear))

    // ---------- البداية من العنوان، كي يكون فيه فلاتر ----------
    const p = new URLSearchParams(window.location.search)
    const cat0 = p.get('cat') ?? ''
    const w0 = p.get('w') ?? ''
    if (chips.some((b) => b.dataset.cat === cat0)) S.cat = cat0
    if ([...wil.options].some((o) => o.value === w0)) {
      S.w = w0
      wil.value = w0
    }
    S.q = (p.get('q') ?? '').slice(0, 80)
    q.value = S.q
    apply({ animateAll: !!(S.cat || S.w || S.q) })
    showChip(chips.find((c) => (c.dataset.cat ?? '') === S.cat), false)

    return () => {
      window.clearTimeout(t)
      q.removeEventListener('input', onInput)
      form.removeEventListener('submit', onSubmit)
      document.removeEventListener('keydown', onKey)
      wil.removeEventListener('change', onWil)
      chips.forEach((b) => b.removeEventListener('click', onChip))
      clears.forEach((b) => b.removeEventListener('click', onClear))
    }
  }, [fr, every])

  return <span ref={anchor} hidden />
}
