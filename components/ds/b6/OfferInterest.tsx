'use client'

import Link from 'next/link'
import { useHeaderAccount } from '@/components/HeaderAccount'
import { Ico } from '@/components/ds/parts'

/**
 * «يهمّني هذا العرض» في /offres المخبّية (الدفعة 6، 07/12/2026): الحساب يتعرف في المتصفّح (components/HeaderAccount.tsx)،
 * فالصفحة تترسم كيف الزائر (`visitorHref`: الدخول ثمّ المطلب) وتتبدّل هنا: الحريف يمشي ديراكت للمطلب (`depositHref`)،
 * وحساب الإدارة ولّا الشريك ما يشوفش الزرّ — نفس اللي كان في الخادم.
 */
export default function OfferInterest({ depositHref, visitorHref, label }: { depositHref: string; visitorHref: string; label: string }) {
  const user = useHeaderAccount()?.user ?? null
  if (user && !user.citizen) return null
  return (
    <Link href={user?.citizen ? depositHref : visitorHref} className="md-btn md-btn--ink b6-offer-go">
      {label}
      <span className="arrow-swap" aria-hidden="true">
        <Ico id="arrow" className="i b6-flip" />
        <Ico id="arrow" className="i b6-flip" />
      </span>
    </Link>
  )
}
