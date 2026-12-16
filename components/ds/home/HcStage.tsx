'use client'

import { useEffect, useRef, type ReactNode } from 'react'

/**
 * «بطاقة اللّبنة» في الصفحة الأولى (Saif 16/12/2026: «تتحرك شويه»): البطاقة تطلع وتهبط وتتقلب وحدها (CSS،
 * styles/v4/home-carte.css)، وهنا برك: الحركة تمشي كي القسم يبان (‎.is-on‎)، وبالفأرة البطاقة تميل معاك (‎--rx/--ry‎).
 * اللي مسكّر الحركة في جهازو: لا شيء من هذا، والبطاقة تقعد على وجهها.
 */
export default function HcStage({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let io: IntersectionObserver | null = null
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(([en]) => el.classList.toggle('is-on', en.isIntersecting))
      io.observe(el)
    } else el.classList.add('is-on')

    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return () => io?.disconnect()

    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      const x = (e.clientX - r.left) / r.width - 0.5
      const y = (e.clientY - r.top) / r.height - 0.5
      el.style.setProperty('--rx', `${(-y * 14).toFixed(2)}deg`)
      el.style.setProperty('--ry', `${(x * 18).toFixed(2)}deg`)
      el.classList.add('is-tilt')
    }
    const leave = () => {
      el.style.removeProperty('--rx')
      el.style.removeProperty('--ry')
      el.classList.remove('is-tilt')
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerleave', leave)
    return () => {
      io?.disconnect()
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerleave', leave)
    }
  }, [])

  return (
    <div ref={ref} className="hc-stage">
      {children}
    </div>
  )
}
