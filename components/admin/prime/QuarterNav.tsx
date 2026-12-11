import Link from 'next/link'
import { fillText } from '@/lib/format'
import type { Locale } from '@/lib/i18n'
import type { PrimeDict } from '@/lib/i18n/prime'
import { shiftQuarter, type Quarter } from '@/lib/prime'

/** «الثلاثي اللي قبل · الثلاثي الرابع 2026 · الثلاثي الجاي» — الجاي يتقفل كي مازال ما بداش */
export default function QuarterNav({
  quarter,
  today,
  path,
  locale,
  d,
  running,
}: {
  quarter: Quarter
  today: string
  path: string
  locale: Locale
  d: PrimeDict
  running: string | null
}) {
  const prev = shiftQuarter(quarter, -1)
  const next = shiftQuarter(quarter, 1)
  const fr = locale === 'fr'
  const arrow = (dir: 'prev' | 'next') => ((dir === 'prev') !== fr ? '→' : '←')
  return (
    <nav aria-label={fillText(d.quarterName[quarter.q], { y: quarter.year })} className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2">
      <Link href={`${path}?q=${prev.key}`} className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
        <span aria-hidden>{arrow('prev')}</span> {d.prevQ}
      </Link>
      <p className="text-center">
        <span className="block font-display text-base font-bold text-ink">{fillText(d.quarterName[quarter.q], { y: quarter.year })}</span>
        {running ? <span className="block text-xs text-muted">{running}</span> : null}
      </p>
      {next.from <= today ? (
        <Link href={`${path}?q=${next.key}`} className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
          {d.nextQ} <span aria-hidden>{arrow('next')}</span>
        </Link>
      ) : (
        <span className="text-sm text-muted" aria-disabled>
          {d.nextQ} <span aria-hidden>{arrow('next')}</span>
        </span>
      )}
    </nav>
  )
}
