import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { countForm } from '@/lib/format'
import { fill } from '@/lib/lbina-text'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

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
    // choices, not «قطعة» (manager 09/12/2026: «1 قطعة» beside «360 م²» read as a contradiction)
    expect(BOARD).toContain('fill(countForm(locale, own.length, t.v4espaces.cx.fin.choices), { n: formatNumber(own.length), total: formatMoney(sum, locale) })')
    expect(BOARD).toContain('<AmountWords amount={sum} locale={locale} />')
    expect(BOARD).toContain('id={`board-cat-${cat.code}`}')
  })
})

describe('a count of choices says «اختيار», in the right form (manager 09/12/2026)', () => {
  const say = (locale: 'ar' | 'fr', n: number) => fill(countForm(locale, n, (locale === 'ar' ? ar : fr).v4espaces.cx.fin.choices), { n, total: 'X' })
  it('Arabic: one, two, 3–10, then the singular again; French: «N choix»', () => {
    expect(say('ar', 1)).toBe('اختيار واحد · X')
    expect(say('ar', 2)).toBe('زوز اختيارات · X')
    expect(say('ar', 3)).toBe('3 اختيارات · X')
    expect(say('ar', 10)).toBe('10 اختيارات · X')
    expect(say('ar', 11)).toBe('11 اختيار · X')
    expect(say('fr', 1)).toBe('1 choix · X')
    expect(say('fr', 3)).toBe('3 choix · X')
  })
  it('the project picker and the request page count the same way', () => {
    expect(readFileSync('components/client/ProjectPicker.tsx', 'utf8')).toContain('fill(countForm(locale, set.pieces, fin.choices), {')
    expect(readFileSync('app/[locale]/citoyen/(espace)/demandes/[id]/page.tsx', 'utf8')).toContain('fill(countForm(locale, finishes.pieces, fin.choices), {')
  })
})
