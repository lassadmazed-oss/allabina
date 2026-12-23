import { fillText, formatNumber, formatPercent, ltr } from '@/lib/format'

export type BarRow = { key: string; name: React.ReactNode; n: number; note?: string }

/** نسبة قصيرة: «<1 %» موش «0 %» */
export const share = (part: number, whole: number): string => {
  if (!(whole > 0)) return ''
  const p = Math.round((part / whole) * 100)
  return part > 0 && p === 0 ? ltr('<1 %') : formatPercent(p)
}

/** قائمة بأعمدة رقيقة: الأكبر قبل، الرقم مكتوب بجنبو، والباقي مطوي */
export default function Bars({ rows, whole, top = 6, more }: { rows: readonly BarRow[]; whole: number; top?: number; more: string }) {
  const peak = Math.max(1, ...rows.map((r) => r.n))
  const line = (r: BarRow) => (
    <li key={r.key} className="st-bar">
      <span className="st-bar-name">{r.name}</span>
      <b className="num">{formatNumber(r.n)}</b>
      <span className="st-bar-pct num">{r.note ?? share(r.n, whole)}</span>
      <span className="st-track" aria-hidden="true">
        <span style={{ inlineSize: `${Math.max(1.5, (r.n / peak) * 100)}%` }} />
      </span>
    </li>
  )
  const rest = rows.slice(top)
  return (
    <>
      <ol className="st-bars">{rows.slice(0, top).map(line)}</ol>
      {rest.length > 0 && (
        <details className="st-more">
          <summary>{fillText(more, { n: rest.length })}</summary>
          <ol className="st-bars">{rest.slice(0, 60).map(line)}</ol>
        </details>
      )}
    </>
  )
}
