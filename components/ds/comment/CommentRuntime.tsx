'use client'

import { useEffect } from 'react'

/**
 * comment.js متاع التصميم، اللي بقى منو (صاحب المشروع 08/12/2026: «ملفّ مشروعك» و«نسيت كلمة السرّ؟» تنحّاو): الخطوة اللي
 * توصلها في القراية تشعل (is-on)، اللي قبلها تتعلّم (is-past)، والخطّ الأصفر على جنب الخطوات يتعمّر معاها (--p).
 * يتسكّر كي تتبدّل الصفحة.
 */
export default function CommentRuntime() {
  useEffect(() => {
    const ac = new AbortController()
    let raf = 0
    const steps = [...document.querySelectorAll<HTMLElement>('.ds-c-comment [data-step]')]
    const list = document.querySelector<HTMLElement>('.ds-c-comment [data-steps]')
    if (!steps.length) return

    let cur = -1
    const show = (k: number) => {
      if (k === cur) return
      cur = k
      steps.forEach((s, i) => {
        s.classList.toggle('is-on', i === k)
        s.classList.toggle('is-past', i < k)
      })
      list?.style.setProperty('--p', (k / (steps.length - 1)).toFixed(4))
    }
    // الخطوة اللي فات راسها نصّ الشاشة هي الحاضرة
    const pickStep = () => {
      raf = 0
      const line = window.innerHeight * 0.5
      let k = 0
      steps.forEach((s, i) => {
        if (s.getBoundingClientRect().top < line) k = i
      })
      show(k)
    }
    const ask = () => {
      if (!raf) raf = requestAnimationFrame(pickStep)
    }
    window.addEventListener('scroll', ask, { passive: true, signal: ac.signal })
    window.addEventListener('resize', ask, { signal: ac.signal })
    steps.forEach((s, i) => s.addEventListener('focusin', () => show(i), { signal: ac.signal }))
    pickStep()

    return () => {
      ac.abort()
      if (raf) cancelAnimationFrame(raf)
    }
  }, [])
  return null
}
