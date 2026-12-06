'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { installSheet, runDesign } from '@/lib/ds/runtime'

/**
 * حركات التصميم (lib/ds/runtime.ts، main.js متاع التصميم): تخدم بعد كلّ تبديل صفحة على الرأس والقائمة والصفحة
 * والأسفل، وتتسكّر قبل الصفحة الجاية. «الورقة» تتركّب مرّة.
 *
 * الروابط اللي تولدها حركات التصميم (نسخ الشرائط اللي تدور، `innerHTML`) روابط عادية بلا Next: الضغطة عليها
 * تمشي هي زادة بتبديل الصفحة السريع، كيف كلّ رابط في الموقع.
 */
export default function DsRuntime() {
  const pathname = usePathname()
  const router = useRouter()

  useEffect(() => {
    installSheet()
    const stop = runDesign()
    return () => stop()
  }, [pathname])

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('.ds a[href]') as HTMLAnchorElement | null
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return
      const url = new URL(a.href, window.location.href)
      if (url.origin !== window.location.origin || !/^\/(ar|fr)(\/|$)/.test(url.pathname)) return
      // نفس الصفحة مع # برك: المتصفّح يمشي للقسم
      if (url.pathname === window.location.pathname && url.search === window.location.search && url.hash) return
      e.preventDefault()
      router.push(url.pathname + url.search + url.hash)
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [router])

  return null
}
