'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import BackArrow from '@/components/BackArrow'
import { SpaceIcon } from '@/components/SpaceIcon'
import { adminDoorOf, pageOf, type AdminMenu } from './doors'
import { Count, Ic3d } from './kit/Bits'

/**
 * The moving parts of the admin frame (they need the current path): the doors on the desktop rail (with the open door's pages
 * under it), the doors in the phone's bottom bar, the open door's pages as one row of chips on the phone, and the path line
 * on the desktop. One menu (lib/admin-nav.ts → components/admin/doors.ts), four views of it.
 */

function useCurrent(menu: AdminMenu) {
  const pathname = usePathname()
  const key = adminDoorOf(pathname)
  const door = menu.doors.find((d) => d.key === key) ?? null
  const page = door ? pageOf(pathname, door.pages) : pageOf(pathname, menu.more)
  return { pathname, key, door, page }
}

/** desktop: the doors, and under the open one its pages */
export function RailDoors({ menu, label, pagesLabel }: { menu: AdminMenu; label: string; pagesLabel: string }) {
  const { pathname, door: open, page } = useCurrent(menu)
  return (
    <nav className="ak-rail-nav" aria-label={label}>
      <ul className="ak-doors">
        {menu.doors.map((d) => {
          const on = d.key === open?.key
          return (
            <li key={d.key}>
              <Link href={d.href} className="ak-door" id={`ak-door-${d.key}`} aria-current={on ? (pathname === d.href ? 'page' : 'location') : undefined}>
                <span className="ak-door-ic">
                  <Ic3d name={d.ai} size={24} />
                </span>
                <span className="ak-door-l">{d.label}</span>
                <Count n={d.badge} tone={on ? 'ink' : 'gold'} />
              </Link>
              {on && d.pages.length > 1 ? (
                <ul className="ak-door-pages" aria-label={pagesLabel}>
                  {d.pages.map((p) => (
                    <li key={p.href}>
                      <Link href={p.href} className="ak-door-page" aria-current={page?.href === p.href ? 'page' : undefined}>
                        <span>{p.label}</span>
                        <Count n={p.badge} tone="gold" />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/** phone: the doors in the bottom bar */
export function BottomDoors({ menu, label }: { menu: AdminMenu; label: string }) {
  const { pathname, door: open } = useCurrent(menu)
  if (menu.doors.length < 2) return null
  return (
    <nav className="ak-tabbar" aria-label={label} style={{ '--n': menu.doors.length } as React.CSSProperties}>
      {menu.doors.map((d) => {
        const on = d.key === open?.key
        return (
          <Link key={d.key} href={d.href} className="ak-tab-door" aria-current={on ? (pathname === d.href ? 'page' : 'location') : undefined}>
            <span className="ak-tab-ic">
              <Ic3d name={d.ai} size={24} />
              <Count n={d.badge} tone="ink" />
            </span>
            <span className="ak-tab-l">{d.short}</span>
          </Link>
        )
      })}
    </nav>
  )
}

/** phone: the open door's pages, one row of chips under the top bar */
export function PhonePages({ menu, label }: { menu: AdminMenu; label: string }) {
  const { door, page } = useCurrent(menu)
  if (!door || door.pages.length < 2) return null
  return (
    <nav className="ak-phone-pages ak-chips" aria-label={label}>
      <ul>
        {door.pages.map((p) => (
          <li key={p.href}>
            <Link href={p.href} className="ak-chip" aria-current={page?.href === p.href ? 'page' : undefined}>
              <span>{p.label}</span>
              <Count n={p.badge} tone={page?.href === p.href ? 'gold' : 'ink'} />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** phone top bar: the open door's name */
export function TopTitle({ menu, fallback }: { menu: AdminMenu; fallback: string }) {
  const { door, page } = useCurrent(menu)
  return <span className="ak-top-title">{door?.label ?? page?.label ?? fallback}</span>
}

/** desktop: back, then «door / page» — the door is a link home */
export function PathLine({ menu, back, label }: { menu: AdminMenu; back: string; label: string }) {
  const { pathname, door, page } = useCurrent(menu)
  const onHome = door ? pathname === door.href : false
  return (
    <div className="ak-path no-print">
      <BackArrow label={back} signedIn className="ak-path-back" />
      {door && !onHome ? (
        <nav aria-label={label} className="ak-path-trail">
          <Link href={door.href}>{door.label}</Link>
          {page && page.href !== door.href ? (
            <>
              <span aria-hidden="true">/</span>
              <span>{page.label}</span>
            </>
          ) : null}
        </nav>
      ) : null}
    </div>
  )
}

/** the account sheet: the rare pages (settings), two per row */
export function MoreLinks({ menu, label }: { menu: AdminMenu; label: string }) {
  const { page } = useCurrent(menu)
  if (menu.more.length === 0) return null
  return (
    <nav aria-label={label}>
      <ul className="ak-more-grid">
        {menu.more.map((p) => (
          <li key={p.href}>
            <Link href={p.href} className="ak-more-link" aria-current={page?.href === p.href ? 'page' : undefined}>
              <span className="ak-more-ic">{p.icon ? <SpaceIcon name={p.icon} size={24} /> : null}</span>
              <span>{p.label}</span>
              <Count n={p.badge} />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
