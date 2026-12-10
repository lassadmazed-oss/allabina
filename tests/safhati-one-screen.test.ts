import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (p: string) => readFileSync(p, 'utf8')
const PAGE = read('app/[locale]/fournisseur/(portal)/vitrine/page.tsx')
const CSS = read('styles/v4/company-space.css')

// «صفحتي» (manager 10/12/2026): the banner on the card had made it 110 px taller than one screen at 1366×768 and 375×812
describe('«صفحتي» on one screen', () => {
  it('the work photos are one row that scrolls sideways (6 in view on a computer, 2 and a half on a phone)', () => {
    expect(PAGE).toContain('<ul id="my-photos" className="es-grid">')
    expect(CSS).toContain('.es-company #photos > #my-photos.es-grid {\n  grid-template-columns: none;\n  grid-auto-flow: column;\n  grid-auto-columns: calc((100% - 5 * 12px) / 6);')
    expect(CSS).toContain('    grid-auto-columns: calc((100% - 16px) / 2.5);')
    expect(CSS).toMatch(/#my-photos\.es-grid > li \{\s+scroll-snap-align: start;/)
  })

  it('a lower banner, the count beside the title, and on a phone the rows two by two', () => {
    expect(CSS).toMatch(/\.es-company #page-card \.cs-face-cover \.cs-pick-face \{\s+height: 112px;/)
    expect(CSS).toMatch(/\.es-company #page-card \.cs-face-cover \.cs-pick-face \{\s+height: 88px;/)
    expect(CSS).toMatch(/\.es-company #photos-title \.es-words \{\s+display: inline;/)
    expect(PAGE).toContain('<div className="es-rows mt-3" id="page-more">')
    expect(CSS).toMatch(/@media \(max-width: 899px\) \{[\s\S]*\.es-company #page-more \{\s+grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/)
  })
})
