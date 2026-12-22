'use client'

import { useState, type ReactNode } from 'react'
import FacilitePanel from '@/components/FacilitePanel'
import { FACILITE_PARAM, FACILITE_SLOT, faciliteToParam, type FaciliteChoice, type FaciliteSettings } from '@/lib/facilite'

/**
 * «كيفاش تخلّص؟» بالتقسيط في الحاسبة: كي يبدّل الدفعة ولّا الأعوام، العنوان ورابط «ابعث مطلبك» يتبدّلو معاه — رجوع
 * ولّا رابط محفوظ يحلّو على نفس الاختيار، والمطلب يمشي بيه.
 */
export default function FacilitePay({
  locale,
  cash,
  vat,
  settings,
  first,
  sendHref,
  sendLabel,
  more,
  children,
}: {
  locale: 'ar' | 'fr'
  cash: number
  vat: number
  settings: FaciliteSettings
  first: FaciliteChoice
  /** فيه FACILITE_SLOT في مكان الاختيار */
  sendHref: string
  sendLabel: ReactNode
  /** سطور اللي يقعد بالخلاص العادي */
  more?: ReactNode
  /** الرجوع للتقدير، بجنب الزرّ */
  children?: ReactNode
}) {
  const [choice, setChoice] = useState(first)
  const change = (next: FaciliteChoice) => {
    setChoice(next)
    const u = new URL(window.location.href)
    u.searchParams.set(FACILITE_PARAM, faciliteToParam(next))
    window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash)
  }
  return (
    <>
      <FacilitePanel locale={locale} cash={cash} vat={vat} settings={settings} value={choice} onChange={change} more={more} />
      <div className="fac-acts">
        {children}
        <a className="wz-next wz-next--dark" id="sim-fac-send" href={sendHref.replaceAll(FACILITE_SLOT, faciliteToParam(choice))}>
          {sendLabel}
        </a>
      </div>
    </>
  )
}
