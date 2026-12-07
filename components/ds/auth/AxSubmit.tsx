'use client'

import { useEffect } from 'react'
import { useFormStatus } from 'react-dom'
import { iconHref } from '@/components/ds/sprite-url'

/**
 * الزرّ الأصفر متاع الفورمولار (`.ax-btn`، connexion.html/inscription.html): الكلمة والسهمين، والدوّارة وقت الخادم
 * يخدم. «يخدم» من React (useFormStatus) — موش من السكريبت — باش الزرّ يرجع وحدو كي الخادم يردّ بغلطة.
 * الرسمة على جنب تعرف (حدث `ax:busy`): الحلقة تدور والكلمة تتبدّل.
 */
export default function AxSubmit({ label, id, kind }: { label: string; id?: string; kind?: string }) {
  const { pending } = useFormStatus()
  useEffect(() => {
    document.dispatchEvent(new CustomEvent('ax:busy', { detail: { on: pending, kind: kind ?? '' } }))
  }, [pending, kind])
  return (
    <button id={id} className={`ax-btn${pending ? ' is-busy' : ''}`} type="submit" aria-busy={pending || undefined}>
      <span className="ax-btn-t">{label}</span>
      <span className="arrow-swap" aria-hidden="true">
        <svg className="i">
          <use href={iconHref('arrow')} />
        </svg>
        <svg className="i">
          <use href={iconHref('arrow')} />
        </svg>
      </span>
      <span className="ax-spin" aria-hidden="true"></span>
    </button>
  )
}
