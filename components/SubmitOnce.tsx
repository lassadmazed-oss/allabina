'use client'

import { useFormStatus } from 'react-dom'

/**
 * زرّ «ابعث» يتسكّر من الضغطة الأولى حتّى يجي الجواب (التقرير الخارجي، 28/11/2026: «ضغط الإرسال مرّتين يعطي رقم
 * ملف واحد»). في التليفون والشبكة ضعيفة، الضغطة الثانية كانت تبعث المطلب مرّة أخرى. القاعدة زادة تحمي
 * (create_housing_request، 20270204090000): هذا راحة، موش حراسة.
 */
export default function SubmitOnce({
  className,
  pendingLabel,
  disabled = false,
  id,
  children,
}: {
  className: string
  pendingLabel: string
  disabled?: boolean
  id?: string
  children: React.ReactNode
}) {
  const { pending } = useFormStatus()
  return (
    <button id={id} type="submit" disabled={disabled || pending} aria-busy={pending} data-submit-once="" className={className}>
      {pending ? pendingLabel : children}
    </button>
  )
}
