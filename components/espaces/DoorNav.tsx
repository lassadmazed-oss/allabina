'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { activeNav } from '@/lib/nav-match'
import { Ai, type AiName } from './Ai'

/**
 * A door of a space: one of exactly five, each with its 3D icon and a live counter.
 * `count.hot`: something waits for the owner of the account (yellow); otherwise a calm number.
 */
export type Door = {
  href: string
  label: string
  /** the word under the icon in the phone tab bar */
  short: string
  ai: AiName
  count?: { value: string | number; hot?: boolean; label?: string }
  /** a small line under the label on the computer rail ("3 en attente") */
  hint?: string
  exact?: boolean
  /** other paths that belong to this door (`*` = one path piece) */
  also?: string[]
}

function useActive(doors: Door[]): string | null {
  return activeNav(usePathname(), doors)
}

/** The rail on a computer: five big door cards */
export function DoorRail({ doors, label, id = 'es-doors' }: { doors: Door[]; label: string; id?: string }) {
  const active = useActive(doors)
  return (
    <nav className="es-rail" aria-label={label} id={id}>
      <div className="es-rail-in">
        {doors.map((door) => (
          <DoorCard key={door.href} door={door} on={door.href === active} />
        ))}
      </div>
    </nav>
  )
}

export function DoorCard({ door, on, small = false }: { door: Door; on: boolean; small?: boolean }) {
  const c = door.count
  return (
    <Link href={door.href} className="es-door" aria-current={on ? 'page' : undefined} data-door={door.href}>
      <span className="es-door-ic">
        <Ai name={door.ai} size={small ? 32 : 38} />
      </span>
      <span className="es-door-txt">
        <b>{door.label}</b>
        {door.hint && <small>{door.hint}</small>}
      </span>
      {c !== undefined && c.value !== '' && c.value !== 0 ? (
        <span className={`es-count${c.hot ? ' is-hot' : ''}`} aria-label={c.label}>
          {c.value}
        </span>
      ) : (
        <span />
      )}
    </Link>
  )
}

/** The bar at the bottom of a phone: the same five doors */
export function DoorTabs({ doors, label }: { doors: Door[]; label: string }) {
  const active = useActive(doors)
  return (
    <nav className="es-tabs" aria-label={label} data-tabbar>
      {doors.map((door) => {
        const on = door.href === active
        const c = door.count
        return (
          <Link key={door.href} href={door.href} className="es-tab" aria-current={on ? 'page' : undefined}>
            <span className="es-tab-ic">
              <Ai name={door.ai} size={26} />
              {c !== undefined && c.value !== '' && c.value !== 0 ? (
                <span className="es-tab-count" aria-label={c.label}>
                  {c.value}
                </span>
              ) : null}
            </span>
            <span className="es-tab-label">{door.short}</span>
          </Link>
        )
      })}
    </nav>
  )
}

/** The same doors inside the account sheet (two per row) */
export function DoorGrid({ doors }: { doors: Door[] }) {
  const active = useActive(doors)
  return (
    <div className="es-sheet-doors">
      {doors.map((door) => (
        <DoorCard key={door.href} door={door} on={door.href === active} small />
      ))}
    </div>
  )
}
