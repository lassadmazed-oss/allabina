import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { countForm } from '@/lib/format'
import { fill } from '@/lib/lbina-text'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * Manager 10/12/2026: the client's offer page fits one screen. The full quote (about 3700px on a phone) is folded under
 * the answer; its title says what is inside («العرض بالتفصيل · N سطر · X د.ت»), «اطبع» beside it opens it before
 * printing (and the browser's own print does too), and while the offer waits, one quiet line says the detail can be
 * opened. The answer buttons stay in the first screen at 1366 and 375.
 */
const PAGE = readFileSync('app/[locale]/citoyen/(espace)/demandes/[id]/offre/[offre]/page.tsx', 'utf8')
const VIEW = readFileSync('components/espaces/client/OfferView.tsx', 'utf8')
const PRINT = readFileSync('components/PrintButton.tsx', 'utf8')
const CSS = readFileSync('styles/v4/client-space.css', 'utf8')

describe('the offer page: the full quote folded under the answer', () => {
  it('a closed fold whose title says the lines and the total', () => {
    expect(PAGE).toContain('<details id="offer-detail" className="cx-fold">')
    expect(PAGE).not.toContain('<details id="offer-detail" className="cx-fold" open')
    expect(PAGE).toContain('<summary className="no-print">')
    expect(PAGE).toContain('const lines = loaded.items.filter((i) => loaded.lots.some((l) => l.id === i.work_category_id)).length')
    expect(PAGE).toContain('fill(countForm(locale, lines, t.v4espaces.offer.lines), { n: formatNumber(lines) })')
    expect(PAGE).toContain('{formatMoney(offer.amount_ht, locale)}')
    // the total with its words under it, as every amount the client sees
    expect(PAGE).toContain('<AmountWords amount={offer.amount_ht} locale={locale} />')
    // the answer first, the document under it
    expect(PAGE.indexOf('<OfferView')).toBeLessThan(PAGE.indexOf('<details id="offer-detail"'))
    expect(PAGE.indexOf('<details id="offer-detail"')).toBeLessThan(PAGE.indexOf('<EstimateDocument'))
  })
  it('«اطبع» beside the title opens the fold before printing', () => {
    expect(PAGE).toContain('<PrintButton label={t.v4espaces.offer.print} opens="offer-detail" className="es-btn es-btn-line es-btn-sm cx-od-print no-print" />')
    expect(PRINT).toContain('if (fold instanceof HTMLDetailsElement) fold.open = true')
    expect(PRINT).toContain("window.addEventListener('beforeprint', before)")
    expect(PRINT).toMatch(/openFold\(opens\)\n\s+window\.print\(\)/)
  })
  it('while the offer waits, one quiet line above the answer buttons', () => {
    expect(VIEW).toContain('<p id="offer-hint" className="es-words">')
    expect(VIEW.indexOf('id="offer-hint"')).toBeLessThan(VIEW.indexOf('id="offer-accept"'))
    expect(VIEW).toMatch(/\{answerable && \(\n\s+<p id="offer-hint"/)
  })
})

describe('the fold’s words', () => {
  const say = (locale: 'ar' | 'fr', n: number) => fill(countForm(locale, n, (locale === 'ar' ? ar : fr).v4espaces.offer.lines), { n })
  it('Arabic: one line, two, 3–10, then the singular; French: «N ligne(s)»', () => {
    expect(say('ar', 1)).toBe('سطر واحد')
    expect(say('ar', 2)).toBe('سطرين')
    expect(say('ar', 3)).toBe('3 أسطر')
    expect(say('ar', 13)).toBe('13 سطر')
    expect(say('fr', 1)).toBe('1 ligne')
    expect(say('fr', 13)).toBe('13 lignes')
  })
  it('the title, the button and the hint', () => {
    expect(ar.v4espaces.offer.detail).toBe('العرض بالتفصيل')
    expect(fr.v4espaces.offer.detail).toBe('L’offre en détail')
    expect(ar.v4espaces.offer.print).toBe('اطبع')
    expect(fr.v4espaces.offer.print).toBe('Imprimer')
    expect(ar.v4espaces.offer.detailHint).toBe('قبل ما تجاوب، تنجم تحلّ التفصيل')
    expect(fr.v4espaces.offer.detailHint).toBe('Avant de répondre, vous pouvez ouvrir le détail')
  })
})

describe('the fold’s look and its paper', () => {
  it('the button sits in the title’s row, room made for it in each language', () => {
    expect(CSS).toContain('.cx-od { position: relative; --od-print: 92px; }')
    expect(CSS).toContain('.cx-od:lang(fr) { --od-print: 120px; }')
    expect(CSS).toContain('.cx-od-print { position: absolute; inset-block-start: 7px; inset-inline-end: 10px; }')
    // the fold is the document's card: no card in a card
    expect(CSS).toContain('.cx-od > .cx-fold > .print-doc { border: 0; }')
    // a phone: the lines and the total on their own line, without the leading dot
    expect(CSS).toMatch(/@media \(max-width: 520px\) \{\n\s+\.cx-od-t > span \{ display: block; \}\n\s+\.cx-od-sep \{ display: none; \}/)
  })
  it('on paper: no fold border, no top bar, no tabs', () => {
    expect(CSS).toContain('.cx-od > .cx-fold { border: 0; border-radius: 0; background: none; }')
    expect(CSS).toContain('.cx-top, .cx-tabs { display: none !important; }')
  })
})
