// «المنزل الاقتصادي السريع» — spec tables of a design, design system v2 (agent 2, 14/12). Server-safe.
// Five collapsible groups (native <details>): rooms, structure, what the price includes, what stays at the client's
// charge (muted: the house is delivered semi-finished), the build phases up to the hand-over of the gros œuvre.
// v3 «Showroom»: rows 16 px / 52 px tall on a dark panel, headers 18 px 700, colours from CSS vars (--text, --text-2,
// --muted, --line, --accent). No boxes, no bars, no icons (a chevron glyph).
// The data comes from ./facts (designFacts), tested on its own.
import { designFacts, type FactGroupId, type FactRow, type FactsDesign } from './facts'
import { NUM, type PlanLocale } from './tokens'

export type { FactGroupId } from './facts'

export type DesignFactsProps = {
  design: FactsDesign
  locale: PlanLocale
  /** Groups open at first. Default ['rooms']. */
  open?: FactGroupId[]
  className?: string
}

// Design system v3 «Showroom» (dark panel): colours come from the page's CSS variables (agent 1 sets them on .me2),
// with the spec's dark values as fallbacks. 16 px rows, 52 px tall; group headers 18 px 700; no text under 14 px.
const V = {
  text: 'var(--text, #FAFAFA)',
  text2: 'var(--text-2, #D4D4D8)',
  muted: 'var(--muted, #A1A1AA)',
  line: 'var(--line, #2A2A30)',
  accent: 'var(--accent, #F6C324)',
}
const CSS = `
.mef{font-size:16px;line-height:1.5;color:${V.text}}
.mef details{border-top:1px solid ${V.line}}
.mef details:last-child{border-bottom:1px solid ${V.line}}
.mef summary{display:flex;align-items:center;gap:12px;min-height:56px;cursor:pointer;list-style:none;font-weight:700;font-size:18px;line-height:1.25;color:${V.text};user-select:none}
.mef summary::-webkit-details-marker{display:none}
.mef summary:focus-visible{outline:2px solid ${V.accent};outline-offset:2px;border-radius:8px}
.mef .mef-count{margin-inline-start:auto;color:${V.muted};font-weight:600;font-size:14px}
.mef .mef-chev{flex:none;color:${V.muted};transition:transform 180ms cubic-bezier(.2,.7,.2,1)}
.mef details[open] .mef-chev{transform:rotate(180deg)}
.mef .mef-body{padding-block-end:12px}
.mef .mef-row{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:52px;padding:8px 0;border-top:1px solid ${V.line}}
.mef .mef-sub+.mef-row,.mef .mef-body>.mef-row:first-child{border-top:0}
.mef .mef-k{color:${V.text2};font-size:16px}
.mef .mef-v{color:${V.text};font-size:16px;font-weight:600;text-align:end;white-space:nowrap}
.mef .mef-sub{padding:16px 0 4px;color:${V.muted};font-size:14px;font-weight:600}
.mef[lang=fr] .mef-sub{text-transform:uppercase;letter-spacing:.04em}
.mef .mef-total .mef-k{color:${V.text};font-weight:600}
.mef .mef-total .mef-v{font-weight:800}
.mef details.mef-muted summary{color:${V.muted}}
.mef details.mef-muted .mef-k,.mef details.mef-muted .mef-v{color:${V.muted};font-weight:400}
/* logistics, not in the price: the one line in the grey group that must be seen (owner 14/12) → yellow 600 */
.mef details.mef-muted .mef-strong .mef-k,.mef details.mef-muted .mef-strong .mef-v{color:${V.accent};font-weight:600}
`

function Chevron() {
  return (
    <svg className="mef-chev" width="16" height="16" viewBox="0 0 10 10" aria-hidden="true">
      <path d="M1.5 3.5 5 7l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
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
