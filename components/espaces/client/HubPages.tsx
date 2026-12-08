'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import LangLink from '@/components/LangLink'
import { activeNav } from '@/lib/nav-match'
import { Ai, type AiName } from '../Ai'

/**
 * A page of the client's hub (components/espaces/client/ClientFrame.tsx): its 3D icon, its name, one short line, and a
 * counter when something waits for the client (`hot`). `also`: the older pages that live under it (`*` = one piece).
 */
export type HubPage = {
  href: string
  label: string
  hint: string
  ai: AiName
  exact?: boolean
  also?: string[]
  count?: { value: number; hot?: boolean; label?: string }
}

/** The hub's pages, two per row, the open one marked (the longest match wins: lib/nav-match.ts) */
export function HubPages({ pages, label, hereLabel }: { pages: HubPage[]; label: string; hereLabel: string }) {
  const active = activeNav(usePathname(), pages)
  return (
    <nav className="cx-pages" aria-label={label} id="cx-pages">
      {pages.map((p) => {
        const on = p.href === active
        return (
          <Link key={p.href} href={p.href} className="cx-tile" aria-current={on ? 'page' : undefined} data-page={p.href}>
            <span className="cx-tile-ic">
              <Ai name={p.ai} size={38} />
            </span>
            <b>{p.label}</b>
            <small>{on ? hereLabel : p.hint}</small>
            {p.count && p.count.value > 0 ? (
              <span className={`cx-count${p.count.hot ? ' is-hot' : ''}`} aria-label={p.count.label}>
                {p.count.value > 99 ? '99+' : p.count.value}
              </span>
            ) : null}
          </Link>
        )
      })}
    </nav>
  )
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
