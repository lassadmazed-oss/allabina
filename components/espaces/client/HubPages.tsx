'use client'

import { usePathname } from 'next/navigation'
import LangLink from '@/components/LangLink'
import { Ai, type AiName } from '../Ai'

/**
 * A page of the client space (components/espaces/client/ClientFrame.tsx: the side bar, the bottom tabs): its 3D icon, its
 * name, one short line, and a counter when something waits for the client (`hot`). `also`: the older pages that live
 * under it (`*` = one piece). The navigation itself is in ./ClientNav.tsx.
 */
export type HubPage = {
  href: string
  label: string
  hint: string
  ai: AiName
  exact?: boolean
  also?: string[]
  count?: { value: number; hot?: boolean; label?: string }
  /** the phone's bottom tab says it shorter («Documents» for «Mes documents») */
  short?: string
  /** in «حسابي» on the phone (the settings), not a tab of its own */
  menu?: boolean
}

/** The other language, on the same page */
export function HubLang({ locale, label }: { locale: 'ar' | 'fr'; label: string }) {
  const pathname = usePathname()
  const other = locale === 'ar' ? 'fr' : 'ar'
  return (
    <LangLink href={pathname.replace(/^\/(ar|fr)(?=\/|$)/, `/${other}`)} other={other} className="cx-row">
      <Ai name="globe" size={26} />
      <span lang={other}>{label}</span>
    </LangLink>
  )
}
