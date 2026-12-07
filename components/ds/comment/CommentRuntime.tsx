'use client'

import { useEffect } from 'react'

/**
 * comment.js متاع التصميم كيما هو (07/12/2026): «ملفّ مشروعك» يتعمّر كي الخطوات تتعدّى، خطّ الخطوات يتبع، سطر
 * الحضيرة يعدّ لـ45 %، والتليفون الصغير في «نسيت كلمة السرّ؟» يلعب الحركات الثلاثة كي يبان. النصوص (الحالة وجملة
 * تحت الملفّ) تجي بلغة الصفحة. يتسكّر كي تتبدّل الصفحة.
 */
export default function CommentRuntime({ status, say }: { status: [string, string][]; say: string[] }) {
  useEffect(() => {
    const ac = new AbortController()
    const timers: number[] = []
    const rafs: number[] = []
    const $ = <T extends Element>(s: string, r: ParentNode = document) => r.querySelector<T>(s)
    const $$ = <T extends Element>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)]
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    let io: IntersectionObserver | null = null

    /* ---------- الملفّ يتعمّر مع الخطوات ---------- */
    const steps = $$<HTMLElement>('.ds-c-comment [data-step]')
    const list = $<HTMLElement>('.ds-c-comment [data-steps]')
    const file = $<HTMLElement>('.ds-c-comment [data-file]')
    if (steps.length && file) {
      const rows = $$<HTMLElement>('[data-row]', file)
      const segs = $$<HTMLElement>('.cm-file-bar i', file)
      const st = $<HTMLElement>('[data-file-st]', file)
      const sayEl = $<HTMLElement>('[data-file-say]', file)
      const pct = $<HTMLElement>('[data-pct]', file)
      let cur = -1
      let counted = false
      const countTo = (to: number) => {
        if (!pct) return
        if (reduce) {
          pct.textContent = String(to)
          return
        }
        const t0 = performance.now() + 200
        const tick = (now: number) => {
          const k = Math.min(1, Math.max(0, (now - t0) / 1200))
          pct.textContent = String(Math.round(to * (1 - Math.pow(1 - k, 3))))
          if (k < 1) rafs.push(requestAnimationFrame(tick))
        }
        rafs.push(requestAnimationFrame(tick))
      }
      const show = (k: number) => {
        if (k === cur) return
        const prev = cur
        cur = k
        steps.forEach((s, i) => {
          s.classList.toggle('is-on', i === k)
          s.classList.toggle('is-past', i < k)
        })
        rows.forEach((r, i) => {
          r.classList.toggle('is-filled', i <= k)
          r.classList.toggle('is-now', i === k)
        })
        segs.forEach((g, i) => g.classList.toggle('is-on', i <= k))
        if (list) list.style.setProperty('--p', (k / (steps.length - 1)).toFixed(4))
        const [key, label] = status[k] ?? status[0]
        if (file.dataset.st !== key && st) {
          file.dataset.st = key
          st.textContent = label
          if (!reduce && prev !== -1) {
            st.classList.remove('is-bump')
            void st.offsetWidth
            st.classList.add('is-bump')
          }
        }
        if (sayEl) {
          sayEl.textContent = say[k] ?? ''
          if (!reduce) {
            sayEl.classList.remove('is-swap')
            void sayEl.offsetWidth
            sayEl.classList.add('is-swap')
          }
        }
        if (k >= 5 && !counted) {
          counted = true
          countTo(45)
        }
        if (k < 5 && counted) {
          counted = false
          if (pct) pct.textContent = '0'
        }
      }
      // الخطوة اللي فات راسها خطّ القراية هي الحاضرة (أوطى في التليفون، تحت الملفّ اللاصق)
      const narrow = matchMedia('(max-width: 980px)')
      let raf = 0
      const pickStep = () => {
        raf = 0
        const line = window.innerHeight * (narrow.matches ? 0.62 : 0.5)
        let k = 0
        steps.forEach((s, i) => {
          if (s.getBoundingClientRect().top < line) k = i
        })
        show(k)
      }
      const ask = () => {
        if (!raf) {
          raf = requestAnimationFrame(pickStep)
          rafs.push(raf)
        }
      }
      window.addEventListener('scroll', ask, { passive: true, signal: ac.signal })
      window.addEventListener('resize', ask, { signal: ac.signal })
      steps.forEach((s, i) => s.addEventListener('focusin', () => show(i), { signal: ac.signal }))
      show(0)
      pickStep()
    }

    /* ---------- «نسيت كلمة السرّ؟»: التليفون الصغير ---------- */
    const demo = $<HTMLElement>('.ds-c-comment [data-keydemo]')
    const ph = demo && $<HTMLElement>('.cm-ph', demo)
    const typed = demo && $<HTMLElement>('[data-type]', demo)
    if (demo && ph && typed) {
      const items = $$<HTMLElement>('.cm-key-steps li', demo)
      const boxes = $$<HTMLElement>('.cm-ph-otp i', demo)
      const NUM = typed.textContent ?? ''
      const DUR = [2600, 2500, 2900]
      let on = false
      let mine: number[] = []
      const at = (ms: number, f: () => void) => {
        const id = window.setTimeout(f, ms)
        mine.push(id)
        timers.push(id)
      }
      const stop = () => {
        on = false
        mine.forEach(clearTimeout)
        mine = []
      }
      const play = (n: number) => {
        ph.dataset.s = String(n)
        items.forEach((li, i) => {
          li.classList.toggle('is-on', i === n)
          li.classList.toggle('is-done', i < n)
          li.style.setProperty('--dur', `${DUR[i]}ms`)
        })
        if (n === 0) {
          typed.textContent = ''
          boxes.forEach((b) => b.classList.remove('is-on'))
          ;[...NUM].forEach((_, i) => at(250 + i * 115, () => (typed.textContent = NUM.slice(0, i + 1))))
          at(1750, () => ph.classList.add('is-press'))
          at(2000, () => ph.classList.remove('is-press'))
        }
        if (n === 1) boxes.forEach((b, i) => at(350 + i * 240, () => b.classList.add('is-on')))
        at(DUR[n], () => play((n + 1) % 3))
      }
      if (reduce) {
        ph.dataset.s = '2'
        items.forEach((li) => li.classList.add('is-done'))
      } else {
        io = new IntersectionObserver(
          ([e]) => {
            if (e.isIntersecting && !on) {
              on = true
              play(0)
            } else if (!e.isIntersecting && on) stop()
          },
          { threshold: 0.3 },
        )
        io.observe(demo)
      }
    }

    return () => {
      ac.abort()
      io?.disconnect()
      timers.forEach(clearTimeout)
      rafs.forEach(cancelAnimationFrame)
    }
  }, [status, say])
  return null
}
