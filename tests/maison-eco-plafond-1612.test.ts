import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { TEXTS } from '@/components/maison-eco/ui/texts'
import { CEILING_EXCLUDED } from '@/components/maison-eco/plan/facts'

const read = (p: string) => readFileSync(p, 'utf8')

// Saif 16/12/2026: «السقف تخليه مش مكحل، السقف تخدم بالجبس… اكتبها… ماهوش داخل في السوم، مش داخل في السوم»
describe('/maison-eco: the plaster ceiling is said NOT in the price', () => {
  it('one line in both languages, and the last row of the house table', () => {
    expect(TEXTS.ar.ceilingNote).toBe('السقف بالجبس موش داخل في السوم: ما يتليّقش، ويتعمل بالجبس في التشطيب.')
    expect(TEXTS.fr.ceilingNote).toContain('pas compris dans le prix')
    expect(CEILING_EXCLUDED).toEqual([
      { ar: 'السقف بالجبس', fr: 'Plafond en plâtre' },
      { ar: 'موش داخل', fr: 'Non compris' },
    ])
  })

  it('on the page: inside «شنوّة داخل في السوم؟», after the included lines, with a ✗ not a ✓', () => {
    const page = read('app/[locale]/maison-eco/page.tsx')
    const note = page.indexOf('{me.ceilingNote}')
    expect(note).toBeGreaterThan(page.indexOf('{includedFor(1).map((it) => ('))
    expect(note).toBeLessThan(page.indexOf('<div className="mx-finish">'))
    expect(page).toContain("<li className=\"mx-incl-no\">\n                    <svg className=\"i\" aria-hidden=\"true\">\n                      <use href={iconHref('close')} />")
    const css = read('components/maison-eco/ui/maison-eco.css')
    expect(css).toContain(':where(.ds-c-mx) .mx-incl-list .mx-incl-no { grid-column: 1 / -1;')
  })
})
