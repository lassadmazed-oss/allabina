'use client'

import { useEffect } from 'react'

/**
 * نافذة الطباعة تتحلّ وحدها كي تتحلّ الصفحة (29/11/2026، صاحب المشروع: «حبيت نطبعو … ما تطبعليش»): «اطبع البوردرو»
 * ضغطة وحدة. الزرّ يقعد في الصفحة باش تعاود تطبع.
 */
export default function AutoPrint() {
  useEffect(() => {
    const timer = window.setTimeout(() => window.print(), 600)
    return () => window.clearTimeout(timer)
  }, [])
  return null
}
