'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

/**
 * يجدّد الصفحة وحدها ما دام `active` (السرعة 6، 03/12/2026): منشور «يتنشر…» يكمّل ورا الجواب، والبطاقة تتبدّل
 * كي توصل النتيجة — من غير ما حدّ يعاود يحلّ الصفحة. كلّ `every` ميلي ثانية، والتليفون قدّامك برك، و`max` مرّة
 * على الأكثر (منشور علق يرجع وحدو بعد عشر دقايق).
 */
export default function RefreshWhile({ active, every = 4000, max = 30 }: { active: boolean; every?: number; max?: number }) {
  const router = useRouter()
  useEffect(() => {
    if (!active) return
    let count = 0
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return
      count += 1
      if (count > max) {
        window.clearInterval(timer)
        return
      }
      router.refresh()
    }, every)
    return () => window.clearInterval(timer)
  }, [active, every, max, router])
  return null
}
