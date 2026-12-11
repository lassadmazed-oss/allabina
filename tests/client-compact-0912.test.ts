import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Client compact, batch of 09/12/2026 (manager: «the remaining client pages … under the faster rules», one screen at
 * 375×812 and 1366×768): the request page, «وثائقي», «صور الورشة» and the new house request. Measured with the test
 * client (DEM-00001 new, DEM-00002 in progress) and with an empty client (no request, no choices, no documents).
 */

const read = (file: string) => readFileSync(file, 'utf8')
const CSS = read('styles/v4/client-space.css')
const REQUEST = read('app/[locale]/citoyen/(espace)/demandes/[id]/page.tsx')
const DOCS = read('components/espaces/client/DocumentsView.tsx')
const SITE = read('app/[locale]/citoyen/(espace)/chantier/page.tsx')
const SEND = read('components/espaces/client/SendView.tsx')

describe('the request page', () => {
  it('«معطيات المطلب» of a new request: folded on a phone, always open from 1024px', () => {
    expect(REQUEST).toContain("data-wide-open={props.wide ? '' : undefined}")
    expect(REQUEST).toContain("wide: fresh && !askFinishes, children: details")
    expect(CSS).toContain('.cx-fold[data-wide-open]::details-content { display: block; content-visibility: visible; }')
    expect(CSS).toContain('.cx-fold[data-wide-open] > summary { pointer-events: none; }')
  })

  it('a row keeps its button beside its text on a phone; the site card says «شوف» there, its full words its name', () => {
    expect(CSS).not.toContain('.cx-rq .cx-rq-row > .es-btn { grid-column: 1 / -1; justify-self: stretch; }')
    expect(CSS).not.toContain('.cx-rq .cx-rq-row > .cx-rq-pick { grid-column: 1 / -1; }')
    expect(REQUEST).toContain('<span className="sr-only sm:not-sr-only">{t.clientSite.cardCta}</span>')
    expect(REQUEST).toContain('<span className="sm:hidden" aria-hidden="true">\n                  {t.v4espaces.home.see}\n                </span>')
  })

  it('on a phone: closer boxes, 44px fold lines', () => {
    expect(CSS).toContain('.cx-rq, .cx-rq-grid, .cx-rq-main, .cx-rq-side { gap: 8px; }')
    expect(CSS).toContain('.cx-fold > summary { min-height: 44px; }')
  })
})

describe('«وثائقي»', () => {
  it('the files he sent fold under their count; none sent keeps its quiet line', () => {
    // Saif 11/12/2026 («make it cleaner and better»): open while they are three or fewer, folded beyond
    expect(DOCS).toContain('<details className="cx-dfold" id={`files-${g.ref}`} open={g.files.length <= 3}>')
    expect(DOCS).toContain('{d.sentFiles} <span className="cx-fold-n num">{g.files.length}</span>')
    expect(DOCS).toContain('<p className="cx-dquiet">{d.noFiles}</p>')
    expect(CSS).toContain('.cx-dfold > summary {')
  })
})

describe('«صور الورشة»', () => {
  it('the call and mail buttons stay in the lead row; «شوف ↗» beside the reports title; the contract state in the corner', () => {
    expect(CSS).not.toContain('.cx-lead-acts { grid-column: 1 / -1; }')
    expect(SITE).toContain('<span className="max-sm:sr-only">{d.allReports}</span>')
    expect(SITE).toContain('id="client-reports-all"')
    expect(CSS).toContain('.cx-kpi.is-budget > .cx-state { grid-column: 2; grid-row: 1 / span 2;')
  })
})

describe('«مطلب جديد · بناء دار»', () => {
  it('two fields to a row (type and area, governorate and start), inputs level by a subgrid', () => {
    expect(SEND).toContain('<div className="cx-pair">\n                    {typeField}\n                    {areaField}')
    expect(SEND).toContain('<div className="cx-pair">\n              {asks.gov && governorateField}\n              {asks.start && startField}')
    expect(CSS).toContain('.cx-pair label { display: grid; grid-row: span 3; grid-template-rows: subgrid;')
    expect(CSS).toContain('.cx-pair > label:only-child, .cx-pair > div:only-child > label { grid-column: 1 / -1; }')
    expect(CSS).toContain('#nr-house > div:empty { display: none; }')
  })

  it('the two answers side by side on a phone; the area has its unit in the placeholder; the contact line a 3D phone', () => {
    expect(SEND.match(/<fieldset id="nr-has-(plan|architect)" className="cx-yn sm:col-span-2">/g)).toHaveLength(2)
    expect(SEND.match(/<div className="grid grid-cols-2 gap-2">/g)).toHaveLength(2)
    // «م²» in a left-to-right number field reads «²م»: the Latin unit, in both languages
    expect(SEND).toContain('placeholder="120 m²"')
    expect(SEND).toContain('<Ai name={callIcon} size={20} />')
    expect(SEND).toContain('<span className="text-ink-soft max-sm:sr-only">{s.contact}</span>')
    expect(CSS).toContain('#nr-contact > .es-ai { display: none; }')
  })
})
