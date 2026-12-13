// «المنزل الاقتصادي السريع» — spec tables of a design, design system v2 (agent 2, 14/12). Server-safe.
// Five collapsible groups (native <details>): rooms, structure, what the price includes, what stays at the client's
// charge (muted: the house is delivered semi-finished), the build phases up to the hand-over of the gros œuvre.
// Rows = muted label · value at the end, 12–13 px, hairline dividers. No boxes, no bars, no icons (a chevron glyph).
// The data comes from ./facts (designFacts), tested on its own.
import { designFacts, type FactGroupId, type FactRow, type FactsDesign } from './facts'
import { NUM, T, type PlanLocale } from './tokens'

export type { FactGroupId } from './facts'

export type DesignFactsProps = {
  design: FactsDesign
  locale: PlanLocale
  /** Groups open at first. Default ['rooms']. */
  open?: FactGroupId[]
  className?: string
}

const CSS = `
.mef{font-size:13px;line-height:1.25;color:${T.ink}}
.mef details{border-top:1px solid ${T.line}}
.mef details:last-child{border-bottom:1px solid ${T.line}}
.mef summary{display:flex;align-items:center;gap:8px;min-height:40px;cursor:pointer;list-style:none;font-weight:600;font-size:13px;user-select:none}
.mef summary::-webkit-details-marker{display:none}
.mef summary:focus-visible{outline:2px solid ${T.ink};outline-offset:2px;border-radius:4px}
.mef .mef-count{margin-inline-start:auto;color:${T.faint};font-weight:400;font-size:12px}
.mef .mef-chev{flex:none;color:${T.muted};transition:transform 180ms cubic-bezier(.2,.7,.2,1)}
.mef details[open] .mef-chev{transform:rotate(180deg)}
.mef .mef-body{padding-block-end:8px}
.mef .mef-row{display:flex;align-items:baseline;justify-content:space-between;gap:12px;padding:6px 0;border-top:1px solid ${T.line2}}
.mef .mef-sub+.mef-row,.mef .mef-body>.mef-row:first-child{border-top:0}
.mef .mef-k{color:${T.muted};font-size:12px}
.mef .mef-v{color:${T.ink};font-size:13px;text-align:end;white-space:nowrap}
.mef .mef-sub{padding:10px 0 2px;color:${T.faint};font-size:11px;font-weight:500}
.mef[lang=fr] .mef-sub{text-transform:uppercase;letter-spacing:.04em}
.mef .mef-total .mef-k{color:${T.ink2};font-weight:500}
.mef .mef-total .mef-v{font-weight:600}
.mef details.mef-muted summary{color:${T.muted};font-weight:500}
.mef details.mef-muted .mef-k,.mef details.mef-muted .mef-v{color:${T.faint}}
.mef details.mef-muted .mef-strong .mef-k{color:${T.ink};font-weight:600}
.mef details.mef-muted .mef-strong .mef-v{color:${T.ink}}
`

function Chevron() {
  return (
    <svg className="mef-chev" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
      <path d="M1.5 3.5 5 7l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function Row({ row }: { row: FactRow }) {
  if (row.sub) return <div className="mef-sub">{row.k}</div>
  return (
    <div className={['mef-row', row.total ? 'mef-total' : '', row.strong ? 'mef-strong' : ''].filter(Boolean).join(' ')}>
      <span className="mef-k">{row.k}</span>
      <bdi className="mef-v" dir={row.ltr ? 'ltr' : undefined} style={NUM}>
        {row.v}
      </bdi>
    </div>
  )
}

export function DesignFacts({ design, locale, open = ['rooms'], className }: DesignFactsProps) {
  const groups = designFacts(design, locale)
  return (
    <div className={className ? `mef ${className}` : 'mef'} lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <style>{CSS}</style>
      {groups.map((g) => (
        <details key={g.id} open={open.includes(g.id)} data-group={g.id} className={g.muted ? 'mef-muted' : undefined}>
          <summary>
            <span>{g.title}</span>
            <span className="mef-count" style={NUM}>
              {g.count ?? ''}
            </span>
            <Chevron />
          </summary>
          <div className="mef-body">
            {g.rows.map((r, i) => (
              <Row key={i} row={r} />
            ))}
          </div>
        </details>
      ))}
    </div>
  )
}

export default DesignFacts
