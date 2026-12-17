import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { HOUSES, houseById } from '@/components/maison-eco/ui/data'
import { fold, matches } from '@/components/maison-eco/ui/search'

const read = (p: string) => readFileSync(p, 'utf8')

// Saif 15/12/2026: «add a search bar in the page» (/maison-eco, its 84 houses)
describe('/maison-eco: the search box', () => {
  it('a house answers to its name in both languages, its kind, its m², its plot, its rooms and its floors', () => {
    const tab = houseById('tabarka-220')!
    for (const q of ['طبرقة', 'Tabarka', 'tabarka', 'فيلا 220', 'villa', '20x25', '20×25', 'مسبح', 'piscine']) expect(matches(tab, q), q).toBe(true)
    const bab = houseById('100-medina')!
    expect(matches(bab, 'باب البحر')).toBe(true)
    expect(matches(bab, 'bab')).toBe(true)
    // every word must be found
    expect(HOUSES.filter((h) => matches(h, 'قصر')).map((h) => h.id)).toEqual(['ksar-kheireddine-600', 'ksar-el-ouard-900'])
    expect(HOUSES.filter((h) => matches(h, 'R+2')).map((h) => h.id)).toEqual(['mactaris-240', 'utique-270'])
    // a number is found whole: 80 is not 180
    expect(HOUSES.filter((h) => matches(h, '80')).map((h) => h.id)).toEqual(['bab-souika-80'])
    expect(HOUSES.filter((h) => matches(h, '80 م²')).every((h) => h.size === 80)).toBe(true)
    expect(HOUSES.filter((h) => matches(h, 'plain-pied')).every((h) => h.levels === 1)).toBe(true)
    expect(HOUSES.filter((h) => matches(h, 'zzzz')).length).toBe(0)
    expect(HOUSES.filter((h) => matches(h, '   ')).length).toBe(HOUSES.length)
  })

  it('Arabic without short vowels or hamza forms, French without accents', () => {
    expect(fold('أرضي')).toBe(fold('ارضي'))
    expect(fold('إِطار')).toBe(fold('اطار'))
    expect(fold('قبّة')).toBe(fold('قبه'))
    expect(fold('Étage')).toBe('etage')
    expect(HOUSES.filter((h) => matches(h, 'ارضي')).every((h) => h.levels === 1)).toBe(true)
    expect(matches(houseById('kelibia-260')!, 'kelibia')).toBe(true)
  })

  it('the box sits above the chips, keeps ?q= in the address, and «show all» empties it', () => {
    const ui = read('components/maison-eco/ui/MaisonEco.tsx')
    expect(ui).toContain('<label className="mx-search" role="search">')
    expect(ui).toContain('<input id="mx-q" type="search" value={F.q} placeholder={t.searchHint}')
    expect(ui).toContain("if (f.q.trim()) u.searchParams.set('q', f.q.trim())")
    expect(ui).toContain("q: (p.get('q') ?? '').slice(0, 60)")
    expect(ui).toContain("onClick={() => update({ plot: '', type: '', q: '' })}>")
    // the chips count what the search keeps
    expect(ui).toContain('const searched = useMemo(() => ALL.filter((h) => matches(h, F.q)), [F.q])')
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
