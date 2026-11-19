'use client'

import { usePathname } from 'next/navigation'
import { isPublicPath } from '@/lib/public-paths'

/** ما بداخله يظهر في الصفحات العمومية وحدها (أسفل الصفحة): التخطيط واحد لكلّ الموقع */
export default function PublicOnly({ children }: { children: React.ReactNode }) {
  return isPublicPath(usePathname()) ? children : null
}
