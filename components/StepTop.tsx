'use client'

import { useEffect } from 'react'

/**
 * خطوة جديدة في تقرير اليوم تتفتح من فوق، والرسالة («سُجّل المصروف») تبان (28/11/2026): «كمّل» ولّى يسجّل
 * المكتوب ومن بعد يعدّي، والانتقال بعد العملية يقعد في وسط الصفحة كيما كان. نفس الخطوة (زيد، احذف) ما تتحرّكش.
 */
export default function StepTop({ step }: { step: string }) {
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [step])
  return null
}
