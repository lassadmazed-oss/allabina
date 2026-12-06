'use client'

import { usePathname } from 'next/navigation'
import LangLink from '@/components/LangLink'

/**
 * رابط اللغة الأخرى في أسفل الصفحة (التصميم زاد فيه «اللغة الأخرى»، 06/12/2026): الأسفل يتحضّر مرّة في الـlayout وما
 * يعرفش الصفحة، فالرابط ياخذها من المتصفّح — نفس الصفحة في اللغة الأخرى، بالاختيارات (LangLink)، موش الصفحة الأولى.
 */
export default function LangLinkHere({ locale, other, children }: { locale: 'ar' | 'fr'; other: 'ar' | 'fr'; children: React.ReactNode }) {
  const pathname = usePathname() ?? `/${locale}`
  const rest = pathname.startsWith(`/${locale}/`) ? pathname.slice(locale.length + 1) : ''
  return (
    <LangLink href={`/${other}${rest}`} other={other}>
      {children}
    </LangLink>
  )
}
