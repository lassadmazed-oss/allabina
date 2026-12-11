'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import BackArrow from '@/components/BackArrow'
import { MORE_SHEET, groupOf, navDoorOf, pageOf, type AdminMenu, type MenuDoor } from './doors'
import { Count, Ic3d } from './kit/Bits'
import { openSheet } from './kit/Sheet'

/**
 * The moving parts of the admin frame (they need the current path). Order F (owner 07/12/2026: "10 or 100 times easier"):
 * 3 doors, «توّا» · «الملفّات» · «المزيد». «المزيد» opens a sheet of tiles (the old doors); inside a tile, the rail shows its
 * pages under «المزيد» and the phone shows them as one row of chips. One menu (lib/admin-nav.ts → components/admin/doors.ts).
 */

function useCurrent(menu: AdminMenu) {
  const pathname = usePathname()
  const key = navDoorOf(pathname)
  // a page moved to another tile for this account (the packs with the partners, for the sales agent) lights that tile
  const group = key === 'more' ? (menu.groups.find((g) => g.key === groupOf(pathname)) ?? menu.groups.find((g) => pageOf(pathname, g.pages)) ?? null) : null
  const page = group ? pageOf(pathname, group.pages) : null
  return { pathname, key, group, page }
}

const current = (on: boolean, here: boolean): 'page' | 'location' | undefined => (on ? (here ? 'page' : 'location') : undefined)

/** one door: a link, or the «المزيد» button that opens the sheet */
function Door({ d, on, here, className, children }: { d: MenuDoor; on: boolean; here: boolean; className: string; children: React.ReactNode }) {
  if (d.key === 'more')
    return (
      <button type="button" className={className} id={`ak-door-${d.key}`} aria-haspopup="dialog" aria-controls={MORE_SHEET} aria-current={current(on, false)} onClick={() => openSheet(MORE_SHEET)}>
        {children}
      </button>
    )
  return (
    <Link href={d.href} className={className} id={`ak-door-${d.key}`} aria-current={current(on, here)}>
      {children}
    </Link>
  )
}

/** desktop: the 3 doors; under «المزيد», the open tile and its pages */
export function RailDoors({ menu, label, pagesLabel }: { menu: AdminMenu; label: string; pagesLabel: string }) {
  const { pathname, key, group, page } = useCurrent(menu)
  return (
    <nav className="ak-rail-nav" aria-label={label}>
      <ul className="ak-doors">
        {menu.doors.map((d) => {
          const on = d.key === key
          return (
            <li key={d.key}>
              <Door d={d} on={on} here={pathname === d.href} className="ak-door">
                <span className="ak-door-ic">
                  <Ic3d name={d.ai} size={24} />
                </span>
                <span className="ak-door-l">{d.label}</span>
              </Door>
              {on && d.key === 'more' && group ? (
                <div className="ak-door-group">
                  <Link href={group.href} className="ak-door-group-l" aria-current={pathname === group.href ? 'page' : undefined}>
                    <Ic3d name={group.ai} size={20} />
                    <span>{group.label}</span>
                  </Link>
                  {group.pages.length > 1 ? (
                    <ul className="ak-door-pages" aria-label={pagesLabel}>
                      {group.pages.map((p) => (
                        <li key={p.href}>
                          <Link href={p.href} className="ak-door-page" aria-current={page?.href === p.href ? 'page' : undefined}>
                            <span>{p.label}</span>
                            <Count n={p.badge} tone="gold" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/** phone: the 3 doors in the bottom bar */
export function BottomDoors({ menu, label }: { menu: AdminMenu; label: string }) {
  const { pathname, key } = useCurrent(menu)
  if (menu.doors.length < 2) return null
  return (
    <nav className="ak-tabbar" aria-label={label} style={{ '--n': menu.doors.length } as React.CSSProperties}>
      {menu.doors.map((d) => (
        <Door key={d.key} d={d} on={d.key === key} here={pathname === d.href} className="ak-tab-door">
          <span className="ak-tab-ic">
            <Ic3d name={d.ai} size={24} />
          </span>
          <span className="ak-tab-l">{d.label}</span>
        </Door>
      ))}
    </nav>
  )
}

/** phone: inside a tile of «المزيد», its pages as one row of chips under the top bar */
export function PhonePages({ menu, label }: { menu: AdminMenu; label: string }) {
  const { group, page } = useCurrent(menu)
  if (!group || group.pages.length < 2) return null
  return (
    <nav className="ak-phone-pages ak-chips" aria-label={label}>
      <ul>
        {group.pages.map((p) => (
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

/** phone top bar: the open door's name, or the open tile's */
export function TopTitle({ menu, fallback }: { menu: AdminMenu; fallback: string }) {
  const { key, group } = useCurrent(menu)
  return <span className="ak-top-title">{group?.label ?? menu.doors.find((d) => d.key === key)?.label ?? fallback}</span>
}

/** desktop: back, then «tile / page» inside «المزيد», or «الملفّات» on a file — the first part is a link */
export function PathLine({ menu, back, label }: { menu: AdminMenu; back: string; label: string }) {
  const { pathname, key, group, page } = useCurrent(menu)
  const root = group ? { href: group.href, label: group.label } : key === 'files' ? (menu.doors.find((d) => d.key === 'files') ?? null) : null
  return (
    <div className="ak-path no-print">
      <BackArrow label={back} signedIn className="ak-path-back" />
      {root && pathname !== root.href ? (
        <nav aria-label={label} className="ak-path-trail">
          <Link href={root.href}>{root.label}</Link>
          {page && page.href !== root.href ? (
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

/** the «المزيد» sheet: one tile per group (the old doors and the settings), with the counters of its pages */
export function MoreTiles({ menu, label }: { menu: AdminMenu; label: string }) {
  const { group } = useCurrent(menu)
  if (menu.groups.length === 0) return null
  return (
    <nav aria-label={label}>
      <ul className="ak-tiles">
        {menu.groups.map((g) => (
          <li key={g.key}>
            <Link href={g.href} className="ak-tile" id={`ak-tile-${g.key}`} aria-current={group?.key === g.key ? 'location' : undefined}>
              <Ic3d name={g.ai} size={40} />
              <span>{g.label}</span>
              <Count n={g.badge} />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
