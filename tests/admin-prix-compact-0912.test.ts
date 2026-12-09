import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * /admin/prix on one screen (manager 09/12, «admin compact»; measured before: empty it fit, but 3 offers and 20
 * decisions made it 1948 px at 1366 and 4273 px at 375, with both tables scrolling sideways). Look only: the queries,
 * the action and the decision form's fields are the ones it had.
 */
const src = readFileSync('app/[locale]/admin/prix/page.tsx', 'utf8')

describe('the prices page fits one screen', () => {
  it('the kit head without a lede, a link to each list with its count', () => {
    expect(src).toContain('<PageHead title={t.prices.title}>')
    expect(src).not.toContain('t.prices.lede')
    expect(src).not.toMatch(/<PageHeader|<Card|<Flash/)
    expect(src).toContain("{ href: '#prix-queue', label: t.prices.queueTitle, count: pending.length }")
    expect(src).toContain("{ href: '#prix-recent', label: t.prices.recentTitle, count: recent.length }")
    expect(src).toContain('<Notice ok={sp.ok} err={sp.err} t={t} />')
  })

  it('both lists in one box that scrolls, each a kit Table (cards on a phone)', () => {
    expect(src).toMatch(/<Fit className="ak-fit--card aa-panes" label=\{t\.prices\.title\}>\s*<section id="prix-queue"/)
    expect(src).toMatch(/<section id="prix-recent"[^>]*>\s*<h2 className="aa-pane-h">/)
    expect(src.match(/<Table\b/g)).toHaveLength(2)
    expect(src).not.toContain('table-wrap')
  })

  it('the same queries and the same decision form', () => {
    expect(src).toContain(".eq('status', 'pending')")
    expect(src).toContain('.limit(200)')
    expect(src).toContain('.limit(20)')
    expect(src).toContain('<form action={decidePriceAction}')
    for (const field of ['name="locale"', 'name="price_id"', 'name="back"', 'name="note"', 'value="validate"', 'value="refuse"'])
      expect(src, field).toContain(field)
    expect(src).toContain('actions: canDecide ? (')
  })
})
