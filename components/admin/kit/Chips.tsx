import Link from 'next/link'
import { Count } from './Bits'

/** `id`: a stable hook for tests and anchors (a project file's tabs) */
export type Chip = { href: string; label: string; count?: number | string | null; on?: boolean; id?: string }

/**
 * Filter chips in ONE row (it scrolls sideways on a phone, never wraps into three lines). Links: the server reads the
 * filter from the URL, so a filtered list can be shared and the back button works.
 */
export function Chips({ items, label }: { items: readonly Chip[]; label: string }) {
  return (
    <nav className="ak-chips" aria-label={label}>
      <ul>
        {items.map((c) => (
          <li key={c.href}>
            <Link href={c.href} scroll={false} aria-current={c.on ? 'true' : undefined} className="ak-chip">
              <span>{c.label}</span>
              <Count n={c.count} tone={c.on ? 'gold' : 'ink'} />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/**
 * Tabs driven by the URL (`?tab=`): the server renders ONLY the open tab (no hidden content in the page).
 * Build the hrefs with `tabHref(...)` and render the active one yourself.
 */
export function Tabs({ items, label }: { items: readonly Chip[]; label: string }) {
  return (
    <nav className="ak-tabs" aria-label={label}>
      <ul>
        {items.map((c) => (
          <li key={c.href}>
            <Link id={c.id} href={c.href} scroll={false} aria-current={c.on ? 'page' : undefined} className="ak-tab">
              <span>{c.label}</span>
              <Count n={c.count} tone="ink" />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** the same URL with one param set (or removed when `value` is empty); keeps the other params */
export function withParam(path: string, params: Record<string, string | string[] | undefined>, key: string, value: string | null | undefined): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (k === key || k === 'ok' || k === 'err' || k === 'page' || v === undefined) continue
    for (const one of Array.isArray(v) ? v : [v]) q.append(k, one)
  }
  if (value) q.set(key, value)
  const s = q.toString()
  return s ? `${path}?${s}` : path
}
