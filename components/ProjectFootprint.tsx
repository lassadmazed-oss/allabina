import { formatNumber, ltr } from '@/lib/format'
import type { Dict } from '@/lib/i18n'
import type { ProjectFootprint as Footprint } from '@/lib/project-trash'

/** شنوّة مربوط بالمشروع، بالأرقام (سلّة المشاريع، 30/11/2026) */
export default function ProjectFootprint({ footprint, t }: { footprint: Footprint; t: Dict }) {
  const x = t.trash.footprint
  const rows: [string, number][] = [
    [x.estimates, footprint.estimates],
    [x.metres, footprint.metres],
    [x.reports, footprint.reports],
    [x.photos, footprint.photos],
    [x.workers, footprint.workers],
    [x.advances, footprint.advances],
    [x.expenses, footprint.expenses],
    [x.orders, footprint.orders],
    [x.documents, footprint.documents],
  ]
  return (
    <dl id="project-footprint" className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
      {rows.map(([label, n]) => (
        <div key={label}>
          <dt className="text-xs text-muted">{label}</dt>
          <dd className="num font-semibold text-ink">{formatNumber(n)}</dd>
        </div>
      ))}
      <div className="col-span-2 sm:col-span-3">
        <dt className="text-xs text-muted">{x.requests}</dt>
        <dd className="num font-semibold text-ink">{footprint.requests.length > 0 ? ltr(footprint.requests.join(' · ')) : '—'}</dd>
      </div>
    </dl>
  )
}
