import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CATALOG as DESIGNS, designById } from '@/lib/maison-eco/catalog'
import { fold, matches } from '@/components/maison-eco/ui/search'

const read = (p: string) => readFileSync(p, 'utf8')

// Saif 15/12/2026: «add a search bar in the page» (/maison-eco, its 84 houses)
describe('/maison-eco: the search box', () => {
  it('a house answers to its name in both languages, its m², its rooms and its floors', () => {
    const carthage = DESIGNS.filter((d) => matches(d, 'قرطاج'))
    expect(carthage.length).toBeGreaterThan(0)
    for (const d of carthage) expect(matches(d, d.name.fr)).toBe(true)
    const bab = designById('100-medina')!
    expect(matches(bab, 'باب البحر')).toBe(true)
    expect(matches(bab, 'bab')).toBe(true)
    // every word must be found: 100 m² and three bedrooms
    for (const d of DESIGNS.filter((x) => matches(x, '100 S+3'))) {
      expect(d.size).toBe(100)
      expect(d.bedrooms).toBe(3)
    }
    expect(DESIGNS.filter((d) => matches(d, '100 م²')).every((d) => d.size === 100)).toBe(true)
    expect(DESIGNS.filter((d) => matches(d, 'plain-pied')).every((d) => d.levels === 1)).toBe(true)
    expect(DESIGNS.filter((d) => matches(d, 'zzzz')).length).toBe(0)
    expect(DESIGNS.filter((d) => matches(d, '   ')).length).toBe(DESIGNS.length)
  })

  it('Arabic without short vowels or hamza forms, French without accents', () => {
    expect(fold('أرضي')).toBe(fold('ارضي'))
    expect(fold('إِطار')).toBe(fold('اطار'))
    expect(fold('قبّة')).toBe(fold('قبه'))
    expect(fold('Étage')).toBe('etage')
    expect(DESIGNS.filter((d) => matches(d, 'ارضي')).every((d) => d.levels === 1)).toBe(true)
  })

  it('the box sits above the chips, keeps ?q= in the address, and «show all» empties it', () => {
    const ui = read('components/maison-eco/ui/MaisonEco.tsx')
    expect(ui).toContain('<label className="mx-search" role="search">')
    expect(ui).toContain('<input id="mx-q" type="search" value={F.q} placeholder={t.searchHint}')
    expect(ui).toContain("if (f.q.trim()) u.searchParams.set('q', f.q.trim())")
    expect(ui).toContain("q: (p.get('q') ?? '').slice(0, 60)")
    expect(ui).toContain("onClick={() => update({ size: '', lv: '', style: '', q: '' })}>")
    // the chips count what the search keeps
    expect(ui).toContain('&& matches(d, F.q)), [F.lv, F.style, F.q])')
    const css = read('components/maison-eco/ui/maison-eco.css')
    expect(css).toContain(':where(.ds-c-mx) .mx-search {')
  })
})

// Saif 15/12/2026: «anything that has a curve, الأقواس, remove it completely»
describe('/maison-eco: no arch, no dome in the words', () => {
  it('the looks do not promise arches or a dome', () => {
    const cat = read('lib/maison-eco/catalog.ts')
    for (const w of ['أقواس', 'قبّة', 'arches', 'oupole']) expect(cat, w).not.toContain(w)
  })
})
