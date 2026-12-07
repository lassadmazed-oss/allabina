import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import type { Locale } from '@/lib/i18n'
import { Ic3d } from './Bits'

/**
 * Stat tiles: 2 per row on a phone, 4 on a wide screen. A tile is a number, a short label and, when it is a link, the place
 * where you act on it. For dinars give `amount` + `locale`: the amount in words goes under the number.
 */
export function Stats({ children, label }: { children: React.ReactNode; label?: string }) {
  return (
    <div className="ak-stats" role={label ? 'group' : undefined} aria-label={label}>
      {children}
    </div>
  )
}

export function Stat({
  value,
  label,
  hint,
  href,
  ai,
  tone,
  amount,
  locale,
  on,
}: {
  value: React.ReactNode
  label: string
  hint?: React.ReactNode
  href?: string
  ai?: string
  /** gold: the one number that needs you now · ink: a dark tile for the headline */
  tone?: 'gold' | 'ink' | 'warn'
  amount?: number | null
  locale?: Locale
  /** the tile is the filter in use (a tile that filters the list below) */
  on?: boolean
}) {
  const body = (
    <>
      <span className="ak-stat-top">
        <span className="ak-stat-v num">{value}</span>
        {ai ? <Ic3d name={ai} size={34} className="ak-stat-ic" /> : null}
      </span>
      {amount !== undefined && locale ? <AmountWords amount={amount} locale={locale} className="ak-words" /> : null}
      <span className="ak-stat-l">{label}</span>
      {hint ? <span className="ak-stat-h">{hint}</span> : null}
    </>
  )
  const cls = `ak-stat${tone ? ` ak-stat--${tone}` : ''}${on ? ' ak-stat--on' : ''}`
  return href ? (
    <Link href={href} className={`${cls} ak-stat--link`} aria-current={on ? 'true' : undefined} scroll={false}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}
