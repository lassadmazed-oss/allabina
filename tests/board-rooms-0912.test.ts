import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Owner 09/12/2026, point 3: «picks per project, organised by room / category, with count and total». «اختياراتي»
 * already groups his pieces by category (BoardTiles); each category now says how many pieces and what they come to.
 */
const BOARD = readFileSync('components/client/ChoicesBoard.tsx', 'utf8')

describe('«اختياراتي»: each room with its count and its total', () => {
  it('counts the pieces of the category and adds up the ones still on sale, in figures and in words', () => {
    expect(BOARD).toContain('const own = lines.filter((l) => l.category_code === cat.code)')
    expect(BOARD).toContain('own.reduce((total, l) => total + (l.available ? l.amount : 0), 0)')
    expect(BOARD).toContain('<p className="cx-ch-cat-sum">')
    expect(BOARD).toContain("fill(t.v4espaces.cx.fin.line, { n: formatNumber(own.length), total: formatMoney(sum, locale) })")
    expect(BOARD).toContain('<AmountWords amount={sum} locale={locale} />')
    expect(BOARD).toContain('id={`board-cat-${cat.code}`}')
  })
})
