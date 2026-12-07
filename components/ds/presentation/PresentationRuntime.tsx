'use client'

import { useEffect } from 'react'

/**
 * presentation.js متاع التصميم كيما هو (07/12/2026): تاريخ اليوم على العقد وعلى بطاقة السوم، الأرقام تعدّ (و«0 زيادة»
 * تهبط للصفر)، تصاور الواجهة تتبع الفارة، الطريق يشعل خطوة بعد خطوة واللّبنة تجري على الخطّ، «نبني داري / نبيع مواد»
 * يتبدّل وحدو حتّى يمسّو حدّ، «انسخ» في بطاقة الشركة، وميلة خفيفة للبطاقة. في الفرنسي الأسهم بالمقلوب (يمين = اللي بعد).
 */
export default function PresentationRuntime({ copied }: { copied: string }) {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('.ds-c-presentation')
    if (!root) return
    const $ = <T extends Element>(s: string, r: ParentNode = root) => r.querySelector<T>(s)
    const $$ = <T extends Element>(s: string, r: ParentNode = root) => [...r.querySelectorAll<T>(s)]
    const ac = new AbortController()
    const on = { signal: ac.signal }
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const fine = matchMedia('(hover: hover) and (pointer: fine)').matches
    const rtl = (document.documentElement.getAttribute('dir') ?? 'rtl') === 'rtl'
    const timers: number[] = []
    const intervals: number[] = []
    const observers: IntersectionObserver[] = []
    const seen = (el: Element | null, fn: (on: boolean) => void, opts: IntersectionObserverInit = { threshold: 0.3 }) => {
      if (!el) return
      if (!('IntersectionObserver' in window)) {
        fn(true)
        return
      }
      const io = new IntersectionObserver(([en]) => fn(en.isIntersecting), opts)
      io.observe(el)
      observers.push(io)
    }

    /* تاريخ اليوم على العقد وبطاقة السوم */
    const d = new Date()
    const p2 = (n: number) => String(n).padStart(2, '0')
    $$<HTMLElement>('[data-today]').forEach((el) => (el.textContent = `${p2(d.getDate())} · ${p2(d.getMonth() + 1)} · ${d.getFullYear()}`))

    /* الأرقام تعدّ (و«0 زيادة» تهبط للصفر) */
    const facts = $('.ap-facts')
    if (facts && !reduce) {
      const nums = $$<HTMLElement>('[data-count]', facts)
      const run = () =>
        nums.forEach((el, i) => {
          const to = Number(el.dataset.count) || 0
          const from = to === 0 ? 480 : 0
          const t0 = performance.now() + 250 + i * 120
          const step = (now: number) => {
            const k = Math.min(1, Math.max(0, (now - t0) / 1300))
            const e = 1 - Math.pow(1 - k, 3)
            el.textContent = String(Math.round(from + (to - from) * e))
            if (k < 1 && !ac.signal.aborted) requestAnimationFrame(step)
          }
          el.textContent = String(from)
          requestAnimationFrame(step)
        })
      let done = false
      seen(facts, (vis) => {
        if (vis && !done) {
          done = true
          run()
        }
      })
    }

    /* تصاور الواجهة تتبع الفارة شويّة */
    const hero = $<HTMLElement>('.ap-hero')
    const orbit = $<HTMLElement>('.ap-collage')
    if (hero && orbit && fine && !reduce) {
      hero.addEventListener(
        'pointermove',
        (e) => {
          const r = hero.getBoundingClientRect()
          const x = (e.clientX - r.left) / r.width - 0.5
          const y = (e.clientY - r.top) / r.height - 0.5
          orbit.style.setProperty('--ox', `${(x * 18).toFixed(1)}px`)
          orbit.style.setProperty('--oy', `${(y * 14).toFixed(1)}px`)
        },
        on,
      )
      hero.addEventListener(
        'pointerleave',
        () => {
          orbit.style.removeProperty('--ox')
          orbit.style.removeProperty('--oy')
        },
        on,
      )
    }

    /* الطريق: خطوة تشعل بعد خطوة، واللّبنة تجري على الخطّ */
    const steps = $$<HTMLElement>('[data-step]')
    const rail = $<HTMLElement>('.ap-rail')
    const runner = $<HTMLElement>('[data-runner] .ic3d')
    if (steps.length) {
      let k = 0
      let timer = 0
      let held = false
      let visible = false
      const show = (n: number) => {
        k = (n + steps.length) % steps.length
        steps.forEach((s, i) => s.classList.toggle('is-on', i === k))
        if (rail) rail.style.setProperty('--fill', (k / (steps.length - 1)).toFixed(4))
        if (runner && !reduce) {
          runner.style.animation = 'none'
          void runner.offsetWidth
          runner.style.animation = ''
        }
      }
      const tick = () => {
        clearInterval(timer)
        if (!reduce && visible && !held) {
          timer = window.setInterval(() => show(k + 1), 2600)
          intervals.push(timer)
        }
      }
      show(0)
      steps.forEach((s, i) => {
        const hold = () => {
          held = true
          show(i)
          tick()
        }
        const free = () => {
          held = false
          tick()
        }
        s.addEventListener('pointerenter', hold, on)
        s.addEventListener('pointerleave', free, on)
        s.addEventListener('focusin', hold, on)
        s.addEventListener('focusout', free, on)
      })
      seen(
        steps[0].closest('.ap-track'),
        (vis) => {
          visible = vis
          tick()
        },
        { threshold: 0.25 },
      )
    }

    /* الحريف ولّا المزوّد: زوز أبواب، يتبدّلو وحدهم حتّى يمسّهم حدّ */
    const sw = $<HTMLElement>('[data-switch]')
    if (sw) {
      const tabs = $$<HTMLButtonElement>('[role="tab"]', sw)
      const section = sw.closest('section')
      let auto = !reduce
      let flip = 0
      let over = false
      const pick = (who: string, focus = false) => {
        tabs.forEach((t) => {
          const sel = t.dataset.who === who
          t.setAttribute('aria-selected', String(sel))
          t.tabIndex = sel ? 0 : -1
          const panel = document.getElementById(t.getAttribute('aria-controls') ?? '')
          if (!panel) return
          if (sel && panel.hidden) {
            panel.hidden = false
            panel.classList.remove('is-swap')
            void panel.offsetWidth
            panel.classList.add('is-swap')
          } else if (!sel) panel.hidden = true
          if (sel && focus) t.focus()
        })
        sw.classList.toggle('is-pro', who === 'pro')
      }
      const stop = () => {
        auto = false
        clearInterval(flip)
      }
      tabs.forEach((t, i) => {
        t.addEventListener(
          'click',
          () => {
            stop()
            pick(t.dataset.who ?? 'client')
          },
          on,
        )
        t.addEventListener(
          'keydown',
          (e) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
            e.preventDefault()
            stop()
            let n = i
            if (e.key === 'Home') n = 0
            else if (e.key === 'End') n = tabs.length - 1
            else n = (i + ((e.key === 'ArrowLeft') === rtl ? 1 : -1) + tabs.length) % tabs.length
            pick(tabs[n].dataset.who ?? 'client', true)
          },
          on,
        )
      })
      if (section) {
        section.addEventListener('pointerenter', () => (over = true), on)
        section.addEventListener('pointerleave', () => (over = false), on)
        section.addEventListener('focusin', () => (over = true), on)
        section.addEventListener('focusout', () => (over = false), on)
        seen(section, (vis) => {
          clearInterval(flip)
          if (vis && auto) {
            flip = window.setInterval(() => {
              if (over || !auto) return
              const cur = tabs.find((t) => t.getAttribute('aria-selected') === 'true')
              pick(cur && cur.dataset.who === 'client' ? 'pro' : 'client')
            }, 6500)
            intervals.push(flip)
          }
        })
      }
    }

    /* بطاقة الشركة: «انسخ» + ميلة خفيفة */
    const status = $<HTMLElement>('[data-copied]')
    let hideStatus = 0
    $$<HTMLButtonElement>('.ap-copy').forEach((btn) => {
      btn.addEventListener(
        'click',
        async () => {
          const val = btn.dataset.copy ?? ''
          let ok = false
          try {
            await navigator.clipboard.writeText(val)
            ok = true
          } catch {
            const ta = document.createElement('textarea')
            ta.value = val
            ta.setAttribute('readonly', '')
            ta.style.cssText = 'position:fixed;opacity:0'
            document.body.appendChild(ta)
            ta.select()
            try {
              ok = document.execCommand('copy')
            } catch {
              ok = false
            }
            ta.remove()
          }
          if (!ok) return
          btn.classList.add('is-done')
          timers.push(window.setTimeout(() => btn.classList.remove('is-done'), 1800))
          if (status) {
            status.textContent = copied
            status.classList.add('is-on')
            clearTimeout(hideStatus)
            hideStatus = window.setTimeout(() => status.classList.remove('is-on'), 1800)
            timers.push(hideStatus)
          }
        },
        on,
      )
    })
    const card = $<HTMLElement>('.ap-card')
    if (card && fine && !reduce) {
      card.addEventListener(
        'pointermove',
        (e) => {
          const r = card.getBoundingClientRect()
          const x = (e.clientX - r.left) / r.width - 0.5
          const y = (e.clientY - r.top) / r.height - 0.5
          card.style.setProperty('--ry', `${(x * 6).toFixed(2)}deg`)
          card.style.setProperty('--rx', `${(-y * 6).toFixed(2)}deg`)
        },
        on,
      )
      card.addEventListener(
        'pointerleave',
        () => {
          card.style.removeProperty('--rx')
          card.style.removeProperty('--ry')
        },
        on,
      )
    }

    return () => {
      ac.abort()
      observers.forEach((io) => io.disconnect())
      timers.forEach(clearTimeout)
      intervals.forEach(clearInterval)
    }
  }, [copied])
  return null
}
