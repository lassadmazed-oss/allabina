import { formatNumber, ltr } from '@/lib/format'
import type { Dict } from '@/lib/i18n'

/**
 * «مدّة الإنجاز» متاع عرض (29/11/2026، صاحب المشروع: «بالأيّام، الفريق يكتبها، تبدا بعد العقد والـ30 %»).
 * عرض قديم بلا مدّة ← ما يبان شيء. `inline`: كلمتين في سطر المعلومات (القوائم)؛ وإلّا خانة فيها من وقتاش تبدا.
 */
export default function OfferDuration({
  days,
  advance,
  t,
  id,
  inline = false,
}: {
  days: number | null
  advance: number | null
  t: Dict
  id?: string
  inline?: boolean
}) {
  if (days === null) return null
  const o = t.clientOffer
  const value = (
    <>
      <span className="num font-bold">{formatNumber(days)}</span> {o.days}
    </>
  )
  if (inline) {
    return (
      <span id={id}>
        {o.duration} {value}
      </span>
    )
  }
  return (
    <div id={id} className="rounded-lg border border-line bg-canvas px-3 py-2">
      <p className="text-xs font-semibold text-muted">{o.duration}</p>
      <p className="text-lg text-brand">{value}</p>
      <p className="text-xs leading-6 text-muted">
        {o.durationStart}
        {advance !== null && (
          <>
            {' '}
            (<span className="num">{ltr(`${String(advance).replace('.', ',')} %`)}</span>)
          </>
        )}
      </p>
    </div>
  )
}
