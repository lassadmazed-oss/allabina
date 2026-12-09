import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * Manager 10/12/2026: «الديفي والعقد» fits one screen at 375 and 1366, AR and FR, nothing the client needs taken away.
 * With an accepted quote and its contract it was 985 / 1029 px on a phone and 878 / 887 on a computer; the same total
 * was said three times with its words (the quote, its only part at 100 %, the contract).
 */
const VIEW = readFileSync('components/espaces/client/DevisView.tsx', 'utf8')
const CSS = readFileSync('styles/v4/client-space.css', 'utf8')

describe('«الديفي والعقد» on one screen', () => {
  it('the duration and the full quote’s link share one row; the answer buttons only when there is an answer to give', () => {
    expect(VIEW).toMatch(/<div className="cx-dv-row">\n\s+\{quote\.months !== null && <p className="text-sm font-semibold">/)
    expect(VIEW.indexOf('<div className="cx-dv-row">')).toBeLessThan(VIEW.indexOf('id="client-offer-full"'))
    expect(VIEW).toMatch(/\{quote\.answerable && \(\n\s+<div className="flex flex-wrap items-center gap-2">\n\s+<SheetOpen id="client-offer-accept"/)
    expect(CSS).toContain('.cx-dv-row { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 12px; }')
    expect(CSS).toContain('.cx-dv-row > p { margin: 0; }')
  })
  it('a part that is the whole quote says its name and share only', () => {
    expect(VIEW).toMatch(/\{quote\.sections\.length > 1 && \(\n\s+<>\n\s+<span className="es-bar" aria-hidden="true">/)
    // the name and the share are always there
    expect(VIEW).toContain('<span className="num es-words">{ltr(`${s.share}%`)}</span>')
  })
  it('a contract signed for the quote’s own total says so in one quiet line, a different amount keeps its gold box', () => {
    expect(VIEW).toContain('const sameAsQuote = quote != null && contract?.ttc != null && Math.round(contract.ttc * 1000) === Math.round(quote.ttc * 1000)')
    expect(VIEW).toContain('<p id="client-contract-same" className="es-words mb-[6px]">')
    expect(VIEW).toContain('{contract.ttc != null && !sameAsQuote && (')
    expect(ar.v4espaces.offer.sameAmount).toBe('بنفس مبلغ الديفي')
    expect(fr.v4espaces.offer.sameAmount).toBe('même montant que le devis')
  })
})
