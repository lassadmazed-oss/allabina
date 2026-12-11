import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { SERVE_DIRECT_ABOVE } from '@/lib/files'

/**
 * «وثائقي» redesign (Saif 11/12/2026: «if he doesn't have any document I don't like the design, make it cleaner and
 * better, and a better design for when they have documents» — plan points 1 and 2).
 */
const root = join(__dirname, '..')
const read = (p: string) => readFileSync(join(root, p), 'utf8')
const VIEW = read('components/espaces/client/DocumentsView.tsx')
const CSS = read('styles/v4/client-space.css')
const NEXT = read('next.config.mjs')

describe('«وثائقي» with no request: one clean card', () => {
  it('a 3D drawing, a title, three points with icons and «ابدا مشروعك» to /commencer', () => {
    expect(VIEW).toContain('<section className="cxd-empty" id="cx-docs-empty" aria-labelledby="cxd-empty-t">')
    expect(VIEW).toContain('<Ai name="upload" size={84} className="cxd-art-main" />')
    expect(VIEW).toContain('{d.emptyPoints.map((p, k) => (')
    expect(VIEW).toContain('<Link href={`/${locale}/commencer`} className="es-btn es-btn-yellow cxd-start" id="cx-docs-start">')
    // the old single grey sentence is gone
    expect(VIEW).not.toContain('<p className="cx-quiet cx-docs-empty" id="cx-docs-empty">{d.empty}</p>')
  })

  it('its words in both languages: three points each, short titles', () => {
    for (const t of [ar, fr]) {
      const d = t.v4espaces.cx.docs
      expect(d.emptyPoints).toHaveLength(3)
      for (const p of d.emptyPoints) expect(p.t.length).toBeLessThanOrEqual(28)
      expect(d.emptyTitle.length).toBeLessThanOrEqual(40)
      expect(d.start.length).toBeGreaterThan(3)
    }
  })
})

describe('«وثائقي» with requests', () => {
  it('four tiles filter the rows with no script: radio buttons + CSS :has', () => {
    expect(VIEW).toContain("const FILTERS = ['all', 'missing', 'waiting', 'accepted'] as const")
    expect(VIEW).toContain('<input type="radio" name="cxd-f" value={f} id={`cxd-f-${f}`} defaultChecked={f === \'all\'} className="sr-only" />')
    expect(CSS).toContain('.cx-docs:has(#cxd-f-missing:checked) .cx-drow:not(.is-open, .is-refused),')
    expect(CSS).toContain('.cx-docs:has(#cxd-f-waiting:checked) .cx-drow:not(.is-sent),')
    expect(CSS).toContain('.cx-docs:has(#cxd-f-accepted:checked) .cx-drow:not(.is-accepted),')
    // a tile keeps a visible focus ring for the keyboard
    expect(CSS).toContain('.cxd-tile:has(input:focus-visible) { outline: 3px solid var(--yellow); outline-offset: 2px; }')
  })

  it('«لازمك تبعث»: every missing paper of every open request, each opening its own sheet', () => {
    expect(VIEW).toContain('const todo = open.flatMap((g) => g.asks.filter(isMissing).map((a) => ({ g, a })))')
    expect(VIEW).toContain('<SheetOpen target={askSheet(a.id)} className="cxd-chip"')
  })

  it('per request: its 3D icon by kind (no photo), and a bar «n of N accepted»', () => {
    expect(VIEW).not.toContain('houseImage')
    expect(VIEW).toContain("const GROUP_AI: Record<string, AiName> = { cloture: 'wall', usine: 'factory'")
    expect(VIEW).toContain('<div className="cxd-bar" id={`bar-${g.ref}`}>')
    expect(VIEW).toContain('fill(d.progress, { n: formatNumber(done), total: formatNumber(total) })')
    for (const t of [ar, fr]) expect(t.v4espaces.cx.docs.progress).toMatch(/\{n\}.*\{total\}/)
  })

  it('the requests with a missing paper come first; the ones with nothing asked are one short row each', () => {
    expect(VIEW).toContain('.sort((a, b) => Number(missingIn(b) > 0) - Number(missingIn(a) > 0))')
    expect(VIEW).toContain('const isQuiet = (g: DocGroup) => g.asks.length === 0 && g.files.length === 0 && !g.legacy && !g.teamNote')
    expect(VIEW).toContain('<section className="cxd-quiet" id="cx-docs-quiet" aria-labelledby="cxd-quiet-t">')
    // a notification link to #req-<ref> still finds a quiet request
    expect(VIEW).toContain('<li key={g.id} id={`req-${g.ref}`}>')
  })

  it('the closed requests are folded at the end', () => {
    expect(VIEW).toContain('<details className="cxd-closed" id="cx-docs-closed" open={open.length === 0}>')
  })
})

describe('«شوف»: a file opens in a window in the page, he does not leave the space', () => {
  it('each file row opens its sheet; the sheet has «open in a full page» in a new tab', () => {
    expect(VIEW).toContain('<SheetOpen target={fileSheet(f.id)} className="cx-file-row"')
    expect(VIEW).toContain('<a href={fileHref(f.id)} target="_blank" rel="noopener" className="es-btn es-btn-line cxd-full" id={`file-full-${f.id}`}>')
    expect(VIEW).toContain('const fileHref = (id: string) => `/api/files/citizen/${id}`')
  })

  it('a picture or a PDF up to the direct limit shows in the page; a bigger or other file only gets the link', () => {
    expect(VIEW).toContain('if (!opensInBrowser(f.mime) || f.size > SERVE_DIRECT_ABOVE) return \'none\'')
    expect(SERVE_DIRECT_ABOVE).toBe(4 * 1024 * 1024)
    expect(VIEW).toContain('<img src={fileHref(f.id)} alt={f.title} loading="lazy" decoding="async" />')
    expect(VIEW).toContain('<iframe src={fileHref(f.id)} title={f.title} loading="lazy" className="cxd-pdf" />')
  })

  it('on a phone the PDF frame hides and a note says it opens in a full page', () => {
    expect(CSS).toMatch(/@media \(max-width: 759px\) \{\n  \.cxd-pdf \{ display: none; \}\n  \.cxd-pdf-phone \{ display: grid; \}/)
  })

  it('the PDF frame is allowed from the site itself even once Turnstile sets frame-src', () => {
    expect(NEXT).toContain("...(turnstile ? [`frame-src 'self'${turnstile}`] : []),")
  })
})
