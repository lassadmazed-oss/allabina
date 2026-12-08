'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { activeNav } from '@/lib/nav-match'
import { Ai } from '../Ai'
import { SheetOpen } from '../Sheet'
import type { HubPage } from './HubPages'

/**
 * The client space's always-visible navigation (owner, 08/12/2026: «a side bar on the desktop and a bottom bar on the
 * mobile»): the side bar's links (≥ 1024 px) and the phone's bottom tabs. Both mark the open page (the longest match
 * wins, lib/nav-match.ts), and a tapped link turns gold at once, before the next page arrives.
 */
function useActive(pages: HubPage[]) {
  const pathname = usePathname()
  // the tap belongs to the page it was made on: once the address changes, the address says which page is open
  const [tap, setTap] = useState<{ href: string; on: string } | null>(null)
  const active = tap && tap.on === pathname ? tap.href : activeNav(pathname, pages)
  return { active, tapped: (href: string) => setTap({ href, on: pathname }) }
}

function Count({ count }: { count: HubPage['count'] }) {
  if (!count || count.value <= 0) return null
  return (
    <span className={`cx-count${count.hot ? ' is-hot' : ''}`} aria-label={count.label}>
      {count.value > 99 ? '99+' : count.value}
    </span>
  )
}

/** The side bar's pages: icon, name, one short line, the count */
export function SideNav({ pages, label }: { pages: HubPage[]; label: string }) {
  const { active, tapped } = useActive(pages)
  return (
    <nav className="cx-snav" aria-label={label} id="cx-snav">
      {pages.map((p) => (
        <Link key={p.href} href={p.href} className="cx-snav-a" aria-current={p.href === active ? 'page' : undefined} data-page={p.href} onClick={() => tapped(p.href)}>
          <span className="cx-snav-ic">
            <Ai name={p.ai} size={28} />
          </span>
          <span className="cx-snav-txt">
            <b>{p.label}</b>
            <small>{p.hint}</small>
          </span>
          <Count count={p.count} />
        </Link>
      ))}
    </nav>
  )
}

/**
 * The phone's bottom tabs: the pages that are not in «حسابي» (مشروعي · وثائقي · اختياراتي), then «حسابي», which opens
 * the account sheet (the settings, the other spaces, the language, the site, «اخرج») and is lit on those pages.
 */
export function TabBar({
  pages,
  label,
  account,
}: {
  pages: HubPage[]
  label: string
  account: { target: string; label: string; initial: string; hot: boolean }
}) {
  const { active, tapped } = useActive(pages)
  const inAccount = pages.some((p) => p.menu && p.href === active)
  return (
    <nav className="cx-tabs" aria-label={label} id="cx-tabs">
      {pages
        .filter((p) => !p.menu)
        .map((p) => (
          <Link key={p.href} href={p.href} className="cx-tab" aria-current={p.href === active ? 'page' : undefined} data-page={p.href} onClick={() => tapped(p.href)}>
            <span className="cx-tab-ic">
              <Ai name={p.ai} size={26} />
              <Count count={p.count} />
            </span>
            <span className="cx-tab-txt">{p.short ?? p.label}</span>
          </Link>
        ))}
      <SheetOpen target={account.target} className={`cx-tab${inAccount ? ' is-on' : ''}`} label={account.label} id="cx-tab-account">
        <span className="cx-tab-ic">
          <span className="cx-av cx-av--tab" aria-hidden="true">
            {account.initial}
          </span>
          {account.hot ? <span className="cx-tab-dot" aria-hidden="true" /> : null}
        </span>
        <span className="cx-tab-txt">{account.label}</span>
      </SheetOpen>
    </nav>
  )
}

/** In the «حسابي» sheet: the pages that live there (the settings), as rows */
export function MenuRows({ pages }: { pages: HubPage[] }) {
  const active = activeNav(usePathname(), pages)
  return (
    <>
      {pages
        .filter((p) => p.menu)
        .map((p) => (
          <Link key={p.href} href={p.href} className="cx-row cx-row--page" aria-current={p.href === active ? 'page' : undefined} data-page={p.href}>
            <Ai name={p.ai} size={26} />
            <span className="cx-row-txt">
              <b>{p.label}</b>
              <small>{p.hint}</small>
            </span>
          </Link>
        ))}
    </>
  )
}
