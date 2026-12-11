import Link from 'next/link'

/**
 * The compact list of the admin: a real table on wide screens, one card per row on phones (no sideways scrolling).
 *
 * - `cols[].phone`: what a cell becomes on a phone — `title` (bold, first line), `sub` (second line), `meta` (small, inline,
 *   with its column name), `hide`.
 * - `rows[].href`: the whole row opens it (the title cell holds the link; inline actions stay clickable above it).
 * - `rows[].actions`: inline buttons at the end of the row (keep it to one or two).
 * - `rows[].select`: a checkbox `name="ids"` for bulk actions (wrap the table in <BulkForm>).
 */
/**
 * Only the attributes that have a value (speed, 11/12/2026): this table is drawn on the server, and every attribute
 * left `undefined` still travels to the browser as `"$undefined"`, on every cell of every row (about 20 KB on the
 * partners board). The page's HTML is the same: React never writes an `undefined` attribute.
 */
function set<T extends Record<string, unknown>>(attrs: T): Partial<T> {
  const out: Partial<T> = {}
  for (const k in attrs) if (attrs[k] !== undefined) out[k] = attrs[k]
  return out
}

export type Col = {
  key: string
  label: React.ReactNode
  align?: 'start' | 'end' | 'center'
  /** CSS width on wide screens, e.g. '8rem' */
  width?: string
  phone?: 'title' | 'sub' | 'meta' | 'hide'
  /** numbers and amounts: no wrapping, tabular digits */
  num?: boolean
}
export type Row = {
  key: string
  href?: string
  cells: Record<string, React.ReactNode>
  actions?: React.ReactNode
  tone?: 'warn' | 'bad' | 'ok' | 'dim' | 'gold'
  select?: string
}

export default function Table({
  cols,
  rows,
  caption,
  empty,
  selectLabel,
  actionsLabel,
  dense = false,
}: {
  cols: readonly Col[]
  rows: readonly Row[]
  /** read by screen readers only */
  caption?: string
  /** shown instead of the table when there is no row (use <Empty>) */
  empty?: React.ReactNode
  selectLabel?: string
  actionsLabel?: string
  dense?: boolean
}) {
  if (rows.length === 0) return <>{empty ?? null}</>
  const titleKey = cols.find((c) => c.phone === 'title')?.key ?? cols[0]?.key
  const hasActions = rows.some((r) => r.actions)
  const hasSelect = rows.some((r) => r.select)
  return (
    <div className={`ak-table-wrap${dense ? ' ak-table--dense' : ''}`}>
      <table className="ak-table">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          <tr>
            {hasSelect ? (
              <th scope="col" className="ak-td-sel">
                <span className="sr-only">{selectLabel}</span>
              </th>
            ) : null}
            {cols.map((c) => (
              <th key={c.key} scope="col" {...set({ style: c.width ? { width: c.width } : undefined, 'data-align': c.align })}>
                {c.label}
              </th>
            ))}
            {hasActions ? (
              <th scope="col" className="ak-td-act">
                <span className="sr-only">{actionsLabel}</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} {...set({ 'data-tone': r.tone, 'data-link': r.href ? '' : undefined })}>
              {hasSelect ? (
                <td className="ak-td-sel">
                  {r.select ? (
                    <label className="ak-check">
                      <input type="checkbox" name="ids" value={r.select} data-ak-bulk="" />
                      <span className="sr-only">{selectLabel}</span>
                    </label>
                  ) : null}
                </td>
              ) : null}
              {cols.map((c) => {
                const v = r.cells[c.key]
                const isTitle = c.key === titleKey
                return (
                  <td
                    key={c.key}
                    data-phone={c.phone ?? (isTitle ? 'title' : 'meta')}
                    {...set({ 'data-align': c.align, 'data-num': c.num ? '' : undefined, 'data-label': typeof c.label === 'string' ? c.label : undefined })}
                  >
                    {isTitle && r.href ? (
                      <Link href={r.href} className="ak-row-link">
                        {v}
                      </Link>
                    ) : (
                      v
                    )}
                  </td>
                )
              })}
              {hasActions ? <td className="ak-td-act">{r.actions ? <div className="ak-row-act">{r.actions}</div> : null}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
