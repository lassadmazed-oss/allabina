'use client'

import { usePathname } from 'next/navigation'
import { useEffect } from 'react'
import { seen, startVisits } from '@/lib/visit-client'

/** «الإحصائيات» (23/12/2026): كلّ صفحة تتحلّ تتسجّل، بعد ما تبان (lib/visit-client.ts). ما يرسم شيء. */
export default function VisitRecorder() {
  const pathname = usePathname()
  useEffect(() => startVisits(), [])
  useEffect(() => seen(pathname), [pathname])
  return null
}
