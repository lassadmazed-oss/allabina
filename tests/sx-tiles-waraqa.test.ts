import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * «تحبّ تشوف زادة؟» on the phone (owner 23/12/2026: «when I click these on the mobile there is a glitch, the page shows under
 * the main page… cropped… they should guide them to the pages they lead to»).
 *
 * Cause: the detailed-estimate card is `<article className="wz-card sheet">`, and the design popup («الورقة», lib/ds/runtime.ts)
 * is `div.sheet` styled by `:where(.ds) .sheet { position: fixed; inset: 0; z-index: 200 }`. The card took z-index 200 and,
 * coming later in the page, painted over the popup: the popup's bar (title, close) hid behind the card, the page inside it
 * showed only below the card, and the card's «ابعث مطلبك» bar stayed on top.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const wizardCss = read('styles/ds/wizard.css')
const styleCss = read('styles/ds/style.css')
const runtime = read('lib/ds/runtime.ts')
const sim = read('app/[locale]/simulateur/simulateur-view.tsx')

describe('the estimate card never takes the popup layer', () => {
  it('the popup rule is still the one that matches any .sheet (that is why the card needs its own reset)', () => {
    expect(styleCss).toContain(':where(.ds) .sheet { position: fixed; inset: 0; z-index: 200; }')
  })

  it('wizard.css puts the card back to a plain card: relative, no inset, no layer — and stronger than .sheet', () => {
    expect(wizardCss).toContain(':where(body:has(.ds-c-wizard) .ds) .wz-card.sheet { position: relative; inset: auto; z-index: auto; }')
  })

  it('the cards that carry «sheet» are all wz-card (so the reset reaches every one of them)', () => {
    const cards = sim.match(/<article className="[^"]*\bsheet\b[^"]*"/g) ?? []
    expect(cards.length).toBeGreaterThanOrEqual(4)
    for (const c of cards) expect(c).toMatch(/\bwz-card\b/)
  })
})

describe('the popup title has its own id', () => {
  it('the popup is labelled by #alb-sheet-title, not by the card heading #sheet-title', () => {
    expect(runtime).toContain('aria-modal="true" aria-labelledby="alb-sheet-title">')
    expect(runtime).toContain('<b id="alb-sheet-title" data-sheet-title></b>')
    expect(runtime).not.toMatch(/id="sheet-title"|aria-labelledby="sheet-title"/)
  })

  it('the card keeps its own heading id', () => {
    expect(sim).toContain('<h2 id="sheet-title">{title}</h2>')
  })
})

describe('«تحبّ تشوف زادة؟» tiles go to their page', () => {
  it('the tiles list opts out of the popup (the runtime skips links inside [data-no-peek])', () => {
    expect(sim).toContain('<ul className="sx-tiles" data-no-peek="">')
    expect(runtime).toContain("a.closest('[data-no-peek]')")
  })

  it('it still holds the five tiles: the steps, brick by brick, the other stages and another kind', () => {
    const list = sim.slice(sim.indexOf('<ul className="sx-tiles"'), sim.indexOf('</ul>', sim.indexOf('<ul className="sx-tiles"')))
    expect(list).toContain("tile('etapes', `/${locale}/etapes`")
    expect(list).toContain("tile('lbina', `/${locale}/brique-par-brique`")
    expect(list).toContain('stageHref(x)')
    expect(list).toContain("tile('kind', startNew")
  })

  it('a stage tile lands on #resultat with the card title below the fixed header', () => {
    expect(sim).toContain('return `${path}?${other.toString()}#resultat`')
    expect(wizardCss).toContain(':where(.ds-c-wizard) #resultat { scroll-margin-top: calc(var(--header-h) + 14px); }')
  })
})

describe('no install prompt over the page (Saif 28/12/2026: «نحّي شريط ثبّت»)', () => {
  it('the floating strip and the automatic sheet are gone; the app is a tile after the estimate, on phones only', () => {
    expect(read('components/InstallApp.tsx')).not.toMatch(/install-banner|install-sheet/)
    expect(styleCss).not.toMatch(/install-banner|install-sheet/)
    expect(sim).toContain('<Link className="sx-tile" id="sim-app" href={`/${locale}/application`}>')
    const css = read('styles/v4/sim-steps.css')
    expect(css).toContain('.sx-tile-app { display: none; }')
    expect(css).toContain('html.in-app .sx-tile-app { display: none; }')
  })
})
