import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Manager 10/12/2026: the client's request page fits one screen at 375 and 1366, AR and FR — measured with an accepted
 * offer, its signed contract, the site and the choices (1055 / 1119 px on a phone, 782 / 808 on a computer). The deal
 * is said once: once signed, the offer it came from is one line in the contract's row (`#offre`, so the notifications'
 * links still land on it); «follow your site» is the site's own row; the state and «where · when» share a line.
 */
const PAGE = readFileSync('app/[locale]/citoyen/(espace)/demandes/[id]/page.tsx', 'utf8')
const CSS = readFileSync('styles/v4/client-space.css', 'utf8')

describe('the request page on one screen', () => {
  it('a signed contract carries the offer it came from in one line; a «sent» offer or one with no contract keeps its box', () => {
    expect(PAGE).toContain("const offerInContract = Boolean(card?.contract && latest && latest.status !== 'sent')")
    expect(PAGE).toContain('{latest && !offerInContract && (')
    expect(PAGE).toContain('<small id="offre" className="cx-rq-from">')
    expect(PAGE).toMatch(/<Link id="offer-see" href=\{offerPage\(latest\.id\)\} className="cx-inline-link num">/)
    // the line sits in the contract's row, before its «شوف»
    const row = PAGE.slice(PAGE.indexOf('id="rq-contract"'), PAGE.indexOf('id="rq-contract-link"'))
    expect(row).toContain('id="offre"')
    expect(row).toContain('<OfferDuration days={latest.duration_days} advance={latest.advance_percent} t={t} inline />')
  })
  it('the earlier offers stay folded under the latest, in its box or in the contract’s row', () => {
    expect(PAGE).toContain('const previousOffers =')
    expect(PAGE.split('{previousOffers}').length - 1).toBe(1)
    expect(PAGE).toContain('{offerInContract && previousOffers}')
    expect(CSS).toContain('.cx-rq-row > details { grid-column: 1 / -1; }')
  })
  it('«follow your site» is said by the site’s row, not twice', () => {
    expect(PAGE).toContain("{!fresh && words && !(journey?.next === 'site' && siteSummary) && (")
  })
  it('the state and «where · when» share a line', () => {
    expect(CSS).toContain('.cx-rq-head .cx-rq-meta { flex-basis: auto; }')
  })
})
