'use client'

import { useEffect, useRef } from 'react'
import { TURNSTILE_ORIGIN } from '@/lib/turnstile-core'

/**
 * Cloudflare Turnstile في الفورم (24/11/2026): خفيّ — ما يبان كان كي Cloudflare يحتاج ضغطة. يزيد وحدو
 * الخانة `cf-turnstile-response` في الفورم، والخادم يتثبّت منها (lib/turnstile.ts).
 * بلا مفتاح الموقع (NEXT_PUBLIC_TURNSTILE_SITE_KEY): ما يرسم شيء، والفورم كيما قبل.
 *
 * الرمز يتستعمل مرّة: بعد كلّ إرسال يتجدّد (فورم رجع بخطأ يتبعث من جديد بلا ما يحدّث الصفحة).
 */

type TurnstileApi = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string
  reset: (id: string) => void
  remove: (id: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

const SCRIPT = `${TURNSTILE_ORIGIN}/turnstile/v0/api.js?render=explicit`
let loading: Promise<void> | null = null

function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve()
  if (loading) return loading
  loading = new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = SCRIPT
    s.async = true
    s.defer = true
    s.onload = () => resolve()
    s.onerror = () => {
      loading = null
      reject(new Error('turnstile'))
    }
    document.head.appendChild(s)
  })
  return loading
}

export default function Turnstile() {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!siteKey || !el) return
    let id: string | undefined
    let cancelled = false
    loadScript()
      .then(() => {
        if (cancelled || !window.turnstile) return
        id = window.turnstile.render(el, { sitekey: siteKey, appearance: 'interaction-only', theme: 'light', language: 'auto', size: 'flexible' })
      })
      .catch(() => {
        // السكريبت ما تحمّلش: الخادم يقول للزائر يحدّث الصفحة
      })
    const form = el.closest('form')
    const renew = () => window.setTimeout(() => id && window.turnstile?.reset(id), 1500)
    form?.addEventListener('submit', renew)
    return () => {
      cancelled = true
      form?.removeEventListener('submit', renew)
      if (id) window.turnstile?.remove(id)
    }
  }, [siteKey])

  if (!siteKey) return null
  // آخر الفورم وعلى كامل العرض (حتّى في الفورمات بعمودين)، ومخبّي ما دام فارغ
  return <div ref={ref} data-turnstile="" className="col-span-full empty:hidden" />
}
