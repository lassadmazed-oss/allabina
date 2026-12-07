'use client'

import { useSearchParams } from 'next/navigation'
import { useEffect, useRef } from 'react'

/**
 * حركة «أعلن معنا» = publicite.js متاع التصميم كيما هو (07/12/2026، إعادة التصميم الكاملة): الواجهة في المتصفّح الصغير
 * تدور وهي ظاهرة، الخطوات الخمسة تتبع الفورم وهو يتعمّر، والفورم يتثبّت من روحو قبل ما يتبعث. الفرق الوحيد: الطلب يتبعث
 * بالحقّ (submitAdRequestAction في الصفحة) — كي الإسم والرقم صحاح نخلّيو الإرسال يكمل، والإسم والرقم يتخبّاو في
 * المتصفّح باش «شكراً فلان… على 98 124 111» يبان بعد ما الخادم يرجّع `?envoye=1#recu`. `?err=` (الخادم رفض) ← سطر
 * الغلطة فوق الفورم والخانة الغالطة بالأحمر.
 *
 * يخدم على HTML الصفحة (مرسوم في الخادم، مخبّي) كيف ملفّ التصميم: ما يرسم شيء.
 */

type Api = { sent: () => void; failed: (text: string, code: string) => void; idle: () => void }
type Texts = { err: Record<string, string>; generic: string }

/** الإسم والرقم بين الإرسال وجواب الخادم (نفس التبويب برك) */
const KEY = 'ds-pb-sent'

function setup(thanks: string): { api: Api | null; stop: () => void } {
  const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)
  const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)]
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  const offs: (() => void)[] = []
  const on = (el: EventTarget, type: string, fn: (e: Event) => void) => {
    el.addEventListener(type, fn)
    offs.push(() => el.removeEventListener(type, fn))
  }
  const stop = () => offs.forEach((off) => off())

  /* ---------- the showcase turns while it is on screen ---------- */
  const show = $('[data-rotator]')
  const slides = show ? $$('.pb-slide', show) : []
  if (show && !reduce && slides.length > 1) {
    const dots = $$('.pb-show-dots i', show)
    let at = 0
    let timer = 0
    let onScreen = false
    const go = () => {
      slides[at].classList.remove('is-on')
      dots[at]?.classList.remove('is-on')
      at = (at + 1) % slides.length
      slides[at].classList.add('is-on')
      dots[at]?.classList.add('is-on')
    }
    const run = () => {
      window.clearInterval(timer)
      if (onScreen && !document.hidden) timer = window.setInterval(go, 3500)
    }
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(([en]) => {
        onScreen = en.isIntersecting
        run()
      })
      io.observe(show)
      offs.push(() => io.disconnect())
    } else {
      onScreen = true
      run()
    }
    on(document, 'visibilitychange', run)
    offs.push(() => window.clearInterval(timer))
  }

  /* ---------- the form + the five steps ---------- */
  const form = $<HTMLFormElement>('[data-ad-form]')
  const wrap = $('[data-form-wrap]')
  const done = $('[data-done]')
  const doneT = $('[data-done-t]')
  const flash = $('[data-flash]')
  if (!form || !wrap || !done || !doneT) return { api: null, stop }
  const doneText = doneT.textContent ?? ''
  const stepsBox = $('[data-steps]')
  const steps = $$('[data-st]')
  const send = $<HTMLButtonElement>('button[type="submit"]', form)
  const phone = form.elements.namedItem('phone') as HTMLInputElement
  const nameIn = form.elements.namedItem('full_name') as HTMLInputElement
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)
  // نفس شروط الخادم (submitAdRequestAction: الإسم حرفين على الأقلّ، والرقم تونسي بـ8 أرقام)
  const okName = () => nameIn.value.trim().length >= 2
  const okPhone = () => /^[2-9]\d{7}$/.test(phone.value.replace(/\D/g, ''))

  /* stage 0: writing · 1: name and number are good, ready to send · 2: sent, the team calls next */
  const stage = (n: number) => {
    steps.forEach((s, i) => {
      s.classList.toggle('is-done', n >= 1 && i === 0)
      s.classList.toggle('is-on', n === 0 ? i === 0 : i === 1)
    })
    stepsBox?.style.setProperty('--fill', n === 0 ? '0' : n === 1 ? '.13' : '.25')
  }
  const live = () => {
    $('[data-q="name"]', form)?.classList.toggle('is-ok', okName())
    $('[data-q="phone"]', form)?.classList.toggle('is-ok', okPhone())
    stage(okName() && okPhone() ? 1 : 0)
  }
  const ready = () => {
    if (!send) return
    send.disabled = false
    send.removeAttribute('aria-busy')
  }
  const hideFlash = () => {
    if (flash) flash.hidden = true
  }

  on(document, 'click', (e) => {
    const a = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-pick-space]') : null
    if (!a) return
    const r = form.querySelector<HTMLInputElement>(`input[name="space_code"][value="${a.dataset.pickSpace}"]`)
    if (r) r.checked = true
  })

  /* phone: digits only, shown as 98 124 111 */
  on(phone, 'input', () => {
    const d = phone.value.replace(/\D/g, '').slice(0, 8)
    const f = [d.slice(0, 2), d.slice(2, 5), d.slice(5)].filter(Boolean).join(' ')
    if (phone.value !== f) phone.value = f
  })
  on(form, 'input', (e) => {
    const q = (e.target as Element).closest('.pb-q.has-err')
    if (q) q.classList.remove('has-err')
    live()
  })

  // هذا يخدم قبل React (المستمع على الفورم، React على الجذر): الغالط يوقف هنا، والصحيح يكمل لـsubmitAdRequestAction
  on(form, 'submit', (e) => {
    const bad = (
      [
        ['name', !okName()],
        ['phone', !okPhone()],
      ] as const
    )
      .filter(([, b]) => b)
      .map(([k]) => k as string)
    $$('.pb-q[data-q]', form).forEach((q) => q.classList.toggle('has-err', bad.includes(q.dataset.q ?? '')))
    if (bad.length) {
      e.preventDefault()
      form.querySelector<HTMLInputElement>(`[data-q="${bad[0]}"] input`)?.focus()
      return
    }
    hideFlash()
    const tel = phone.value.replace(/\D/g, '')
    try {
      sessionStorage.setItem(KEY, JSON.stringify({ name: nameIn.value.trim().split(/\s+/)[0], phone: `${tel.slice(0, 2)} ${tel.slice(2, 5)} ${tel.slice(5)}` }))
    } catch {
      /* تبويب خاصّ بلا تخزين: «شكراً» بلا إسم */
    }
    // بعد ما React ياخو الفورم: الزرّ يستنّى جواب الخادم (ضغطة برك)
    window.setTimeout(() => {
      if (!send) return
      send.disabled = true
      send.setAttribute('aria-busy', 'true')
    }, 0)
  })

  on($('[data-again]') ?? document.createElement('i'), 'click', () => {
    form.reset()
    $$('.pb-q', form).forEach((q) => q.classList.remove('is-ok', 'has-err'))
    doneT.textContent = doneText
    done.hidden = true
    wrap.hidden = false
    hideFlash()
    ready()
    stage(0)
    nameIn.focus()
    // العنوان يرجع بلا `?envoye=1` (React يتبّع العنوان: PubLive يرجع «idle»)
    window.history.replaceState(window.history.state, '', `${window.location.pathname}#demande`)
  })

  stage(0)

  const api: Api = {
    sent: () => {
      let who: { name?: string; phone?: string } = {}
      try {
        who = JSON.parse(sessionStorage.getItem(KEY) ?? '{}')
        sessionStorage.removeItem(KEY)
      } catch {
        who = {}
      }
      if (who.name && who.phone) doneT.innerHTML = esc(thanks).replace('{name}', esc(who.name)).replace('{phone}', `<bdi dir="ltr">${esc(who.phone)}</bdi>`)
      wrap.hidden = true
      done.hidden = false
      hideFlash()
      ready()
      stage(2)
      done.focus({ preventScroll: true })
      const top = done.getBoundingClientRect().top
      if (top < 90 || top > window.innerHeight - 200) window.scrollTo({ top: window.scrollY + top - 160, behavior: reduce ? 'auto' : 'smooth' })
    },
    failed: (text, code) => {
      done.hidden = true
      wrap.hidden = false
      ready()
      if (flash) {
        flash.textContent = text
        flash.hidden = false
      }
      const field = code === 'citizen_name' ? 'name' : code === 'phone_invalid' ? 'phone' : ''
      if (field) $(`[data-q="${field}"]`, form)?.classList.add('has-err')
      live()
    },
    idle: ready,
  }
  return { api, stop }
}

export default function PubLive({ errors, thanks }: { errors: Texts; thanks: string }) {
  const params = useSearchParams()
  const api = useRef<Api | null>(null)
  const sent = params.get('envoye') === '1'
  const err = params.get('err')

  useEffect(() => {
    const { api: ready, stop } = setup(thanks)
    api.current = ready
    return () => {
      api.current = null
      stop()
    }
  }, [thanks])

  // بعد الإرسال الخادم يرجّع لنفس الصفحة بـ`?envoye=1` ولّا `?err=…`
  useEffect(() => {
    const x = api.current
    if (!x) return
    if (sent) x.sent()
    else if (err) x.failed(errors.err[err] ?? errors.generic, err)
    else x.idle()
  }, [sent, err, errors])

  return null
}
