'use client'

import { useEffect } from 'react'
import { amountWords } from '@/lib/amount-words'
import { nb, rangeWords } from '@/lib/ds/copy'
import { ET_BUDGET, ET_KEY, ET_MAX, ET_MIN, etRound, etSays, etTotal, type EtPh } from '@/lib/ds/etapes'

type SheetApi = { open: (v: { kicker: string; title: string; node: HTMLElement }) => void } | null | undefined

/**
 * etapes.js متاع التصميم (07/12/2026) سطر بسطر، على الصفحة اللي ترسمها الخادم:
 *  - لوحة «ميزانيتك، مرحلة بمرحلة»: المبلغ بالكتيبة، بالمسطرة ولا بمبلغ جاهز (يتحفظ للزيارة)، والمبالغ تتحرّك؛
 *  - مرحلة تضوي في الخطّ والقائمة، وضغطة توصل لبطاقتها؛
 *  - في التليفون، تفاصيل البطاقة ونصيحتها في «الورقة» (window.ALB_SHEET)؛
 *  - «قدّاش تاخو الخدمة؟»: بالزربة، العادة، على مهلك.
 * زدنا: المبلغ بالحروف تحت الميزانية وتحت «من ميزانيتك» في كلّ بطاقة (قاعدة الموقع)، يتبدّل مع المبلغ.
 */
export default function EtapesScript({ ph, fr, kicker }: { ph: EtPh[]; fr: boolean; kicker: [string, string] }) {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('main.et')
    if (!root) return
    const ac = new AbortController()
    const on = { signal: ac.signal }
    const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = root) => r.querySelector<T>(s)
    const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = root) => [...r.querySelectorAll<T>(s)]
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const locale = fr ? 'fr' : 'ar'
    const raf = new Set<number>()

    /* ---------- لوحة الميزانية ---------- */
    const plan = $<HTMLFormElement>('[data-plan]')
    const input = $<HTMLInputElement>('[data-budget]')
    const range = $<HTMLInputElement>('[data-range]')
    const presets = $$<HTMLButtonElement>('[data-preset]')
    const amts = $$('[data-amt]')
    const budgetWords = $('[data-bw]')
    const cardWords = $$('[data-aw]')
    let budget = ET_BUDGET
    const last = new WeakMap<Element, [number, number]>()
    const frames = new WeakMap<Element, number>()

    const tween = (el: HTMLElement, lo: number, hi: number, one: boolean) => {
      const from = last.get(el) ?? [lo, hi]
      last.set(el, [lo, hi])
      const old = frames.get(el)
      if (old) cancelAnimationFrame(old)
      if (reduce || !el.isConnected) {
        el.textContent = etSays(lo, hi, one)
        return
      }
      const t0 = performance.now()
      const step = (t: number) => {
        const k = Math.min(1, (t - t0) / 450)
        const e = 1 - Math.pow(1 - k, 3)
        el.textContent = etSays(from[0] + (lo - from[0]) * e, from[1] + (hi - from[1]) * e, one)
        if (k < 1) {
          const id = requestAnimationFrame(step)
          frames.set(el, id)
          raf.add(id)
        }
      }
      const id = requestAnimationFrame(step)
      frames.set(el, id)
      raf.add(id)
    }

    const paint = (opts: { keepRange?: boolean } = {}) => {
      amts.forEach((el) => {
        const p = ph[Number(el.dataset.amt)]
        if (p) tween(el, (budget * p.lo) / 100, (budget * p.hi) / 100, p.lo === p.hi)
      })
      // المبلغ بالحروف: نفس الرقم المدوّر اللي يتكتب (موش اللي يتحرّك)
      if (budgetWords) budgetWords.textContent = budget ? amountWords(budget, locale) : ''
      cardWords.forEach((el) => {
        const p = ph[Number(el.dataset.aw)]
        if (p) el.textContent = budget ? rangeWords(etRound((budget * p.lo) / 100), etRound((budget * p.hi) / 100), locale) : ''
      })
      if (range) {
        if (!opts.keepRange) range.value = String(Math.min(ET_MAX, Math.max(ET_MIN, budget)))
        range.style.setProperty('--p', `${((Number(range.value) - ET_MIN) / (ET_MAX - ET_MIN)) * 100}%`)
      }
      presets.forEach((b) => b.classList.toggle('is-on', Number(b.dataset.preset) === budget))
      // التصميم يحفظها ديما؛ سياسة الخصوصية تقول ما يتخزّن شيء في المتصفّح (كيما KeepAnswers): للزيارة هذي برك
      try {
        sessionStorage.setItem(ET_KEY, String(budget))
      } catch {
        /* private mode */
      }
    }
    const setBudget = (v: number, opts: { typing?: boolean; keepRange?: boolean } = {}) => {
      budget = Math.max(0, Math.min(99999999, Math.round(v) || 0))
      if (!opts.typing && input) input.value = nb(budget)
      paint(opts)
    }

    if (plan && input) {
      try {
        const saved = Number(sessionStorage.getItem(ET_KEY))
        if (saved > 0) budget = saved
      } catch {
        /* private mode */
      }
      setBudget(budget)
      plan.addEventListener('submit', (e) => e.preventDefault(), on)
      input.addEventListener('input', () => setBudget(Number(input.value.replace(/\D/g, '')), { typing: true }), on)
      input.addEventListener(
        'change',
        () => {
          if (!budget) budget = ET_BUDGET
          setBudget(budget)
        },
        on,
      )
      input.addEventListener('focus', () => input.select(), on)
      input.addEventListener(
        'keydown',
        (e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            input.blur()
          }
        },
        on,
      )
      $('.et-budget-f', plan)?.addEventListener('click', () => input.focus(), on)
      range?.addEventListener('input', () => setBudget(Number(range.value), { keepRange: true }), on)
      presets.forEach((b) => b.addEventListener('click', () => setBudget(Number(b.dataset.preset)), on))
    }

    /* ---------- مرحلة وحدة تضوي في اللوحة ---------- */
    const rows = $$('[data-row]')
    const segs = $$('[data-seg]')
    const cards = $$('[data-card]')
    const light = (i: number) => {
      rows.forEach((r) => r.classList.toggle('is-on', Number(r.dataset.row) === i))
      segs.forEach((s) => s.classList.toggle('is-on', Number(s.dataset.seg) === i))
    }
    const goCard = (i: number) => {
      const card = cards[i]
      if (!card) return
      card.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' })
      card.classList.remove('is-flash')
      void card.offsetWidth
      card.classList.add('is-flash')
    }
    rows.forEach((r) => {
      const i = Number(r.dataset.row)
      r.addEventListener('mouseenter', () => light(i), on)
      r.addEventListener('focusin', () => light(i), on)
      $('a', r)?.addEventListener(
        'click',
        (e) => {
          e.preventDefault()
          goCard(i)
        },
        on,
      )
    })
    segs.forEach((s) => {
      const i = Number(s.dataset.seg)
      s.addEventListener('mouseenter', () => light(i), on)
      s.addEventListener('click', () => goCard(i), on)
    })
    if (plan) {
      plan.addEventListener('mouseleave', () => light(-1), on)
      plan.addEventListener(
        'focusout',
        (e) => {
          if (!plan.contains(e.relatedTarget as Node | null)) light(-1)
        },
        on,
      )
    }

    /* ---------- التليفون: تفاصيل البطاقة في الورقة ---------- */
    $$('[data-more]').forEach((btn) =>
      btn.addEventListener(
        'click',
        () => {
          const card = btn.closest<HTMLElement>('.et-card')
          if (!card) return
          // الورقة تتحلّ برّا الصفحة (.ds-sheet-host): الغلاف .ds-c-etapes يخلّي ستيل .et-sheet متاع التصميم يمشي
          const wrap = document.createElement('div')
          wrap.className = 'ds-c-etapes'
          const node = document.createElement('div')
          node.className = 'et-sheet'
          const parts = ['.et-facts', '.et-amt', '[data-aw]', '.et-what', '.et-tags', '.et-tip']
          parts.forEach((s) => {
            const el = $(s, card)
            if (el) node.appendChild(el.cloneNode(true))
          })
          $$('[data-amt], [data-aw]', node).forEach((el) => {
            el.removeAttribute('data-amt')
            el.removeAttribute('data-aw')
            el.classList.remove('ds-words--dark') // الورقة بيضاء، حتّى للمرحلة الغامقة
          })
          // برّا .et ما عادش «bdi { direction: ltr }»: «68 400 – 75 600» يقعد يتقرا من اليسار
          $$('bdi', node).forEach((b) => b.setAttribute('dir', 'ltr'))
          wrap.appendChild(node)
          const h = $('h3', card)?.cloneNode(true) as HTMLElement | undefined
          h?.querySelector('.et-vh')?.remove()
          const n = Number(card.dataset.card) + 1
          const sheet = (window as unknown as { ALB_SHEET?: SheetApi }).ALB_SHEET
          if (sheet) sheet.open({ kicker: `${kicker[0]} ${n} ${kicker[1]}`, title: (h?.textContent || '').trim(), node: wrap })
          else card.classList.toggle('is-open')
        },
        on,
      ),
    )

    /* ---------- قدّاش تاخو الخدمة؟ ---------- */
    const gantt = $('[data-gantt]')
    const total = $('[data-total]')
    const paceBtns = $$<HTMLButtonElement>('[data-pace]')
    const setPace = (p: number, focus = false) => {
      if (!gantt || !total) return
      let at = 0
      $$('[data-g]', gantt).forEach((li) => {
        const x = ph[Number(li.dataset.g)]
        if (!x) return
        const bar = $('.et-gt i', li)
        bar?.style.setProperty('--s', at.toFixed(3))
        bar?.style.setProperty('--w', x.d[p].toFixed(3))
        const gd = $('[data-gd]', li)
        if (gd) gd.textContent = x.t[p]
        at += x.d[p]
      })
      const was = total.textContent
      total.textContent = etTotal(Math.round(at), fr)
      if (was !== total.textContent) {
        total.classList.remove('is-bump')
        void total.offsetWidth
        total.classList.add('is-bump')
      }
      paceBtns.forEach((b) => {
        const sel = Number(b.dataset.pace) === p
        b.setAttribute('aria-checked', String(sel))
        b.tabIndex = sel ? 0 : -1
        if (sel && focus) b.focus()
      })
    }
    if (gantt) {
      setPace(1)
      paceBtns.forEach((b) => {
        b.addEventListener('click', () => setPace(Number(b.dataset.pace)), on)
        b.addEventListener(
          'keydown',
          (e) => {
            const cur = Number(b.dataset.pace)
            // بالعربي (من اليمين) السهم اليسار يمشي للي بعدو؛ بالفرنسي بالعكس
            const fwd = fr ? 'ArrowRight' : 'ArrowLeft'
            const bwd = fr ? 'ArrowLeft' : 'ArrowRight'
            const next = e.key === fwd ? Math.min(2, cur + 1) : e.key === bwd ? Math.max(0, cur - 1) : null
            if (next === null) return
            e.preventDefault()
            setPace(next, true)
          },
          on,
        )
      })
      $$('[data-g]', gantt).forEach((li) => {
        li.addEventListener(
          'mouseenter',
          () => {
            gantt.classList.add('is-hover')
            li.classList.add('is-on')
          },
          on,
        )
        li.addEventListener(
          'mouseleave',
          () => {
            gantt.classList.remove('is-hover')
            li.classList.remove('is-on')
          },
          on,
        )
      })
    }

    return () => {
      ac.abort()
      raf.forEach((id) => cancelAnimationFrame(id))
    }
  }, [ph, fr, kicker])
  return null
}
