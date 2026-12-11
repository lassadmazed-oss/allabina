import AmountWords from '@/components/AmountWords'
import type { BoardLine } from '@/lib/board'
import { fileImage } from '@/lib/file-image'
import { fillText, formatMoney, formatNumber, formatQuantity } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import type { SendPicks } from './send'

/** Four show at once; the rest open below, so the questions stay close to the top */
const FIRST = 4

/**
 * «ابعثلنا»: the pieces that go with the request, as a list (photo, name, firm, quantity), and their price today with
 * its words. The client sees what the team will receive, not only a count.
 */
export default function SendPicksList({ picks, locale, t }: { picks: SendPicks; locale: Locale; t: Dict }) {
  const s = t.v4espaces.send
  const qty = (l: BoardLine) =>
    l.quantity_mode === 'fixed' ? s.qtyFixed : (l.quantity_mode === 'area' ? s.qtyArea : s.qtyCount).replace('{n}', formatQuantity(l.quantity))
  const row = (l: BoardLine) => (
    <li key={l.article_id} className="flex items-center gap-2 rounded-xl border border-line bg-surface p-1.5">
      <span className="size-10 shrink-0 overflow-hidden rounded-lg bg-surface-2">
        {l.cover && (
          // eslint-disable-next-line @next/next/no-img-element
          <img {...fileImage(`/api/files/partner/${l.cover}`, 'thumb')} alt="" loading="lazy" className="h-full w-full object-cover" />
        )}
      </span>
      <span className="min-w-0 flex-1 text-xs leading-5">
        <b className="block font-semibold break-words text-ink">{l.name}</b>
        <span className="block break-words text-ink-soft">
          <span className="num font-semibold text-ink">{qty(l)}</span> · {l.company_name}
        </span>
      </span>
    </li>
  )
  const first = picks.lines.slice(0, FIRST)
  const rest = picks.lines.slice(FIRST)
  return (
    <div id="send-choices" className="mt-3">
      <p className="text-sm font-semibold text-ink">
        {s.picks} <span className="num">({formatNumber(picks.lines.length)})</span>
      </p>
      <ul id="send-picks" className="mt-2 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {first.map(row)}
      </ul>
      {rest.length > 0 && (
        <details className="mt-2">
          <summary className="inline-flex min-h-9 cursor-pointer items-center rounded-lg border border-line px-3 text-sm font-semibold text-brand">
            {s.picksAll.replace('{n}', formatNumber(rest.length))}
          </summary>
          <ul className="mt-2 grid grid-cols-2 gap-2 lg:grid-cols-4">{rest.map(row)}</ul>
        </details>
      )}
      <p className="mt-2 text-sm text-ink-soft">
        {s.picksTotal}: <span className="num font-semibold text-brand">{formatMoney(picks.total, locale)}</span>
        <AmountWords amount={picks.total} locale={locale} />
      </p>
      {picks.left > 0 && <p className="mt-1 text-xs text-ink-soft">{fillText(s.picksLeft, { n: formatNumber(picks.left) })}</p>}
    </div>
  )
}
