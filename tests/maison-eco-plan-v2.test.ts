// «المنزل الاقتصادي السريع» — design system v3 «Showroom» of the drawings + spec tables (agent 2, 14/12).
// v3: no text under 14 px (only tiny rooms on the plan may shrink, to 12 px at the least), dark-panel spec tables.
// The pure parts (label fitting, spec-table data) are run; the components are checked on their source
// (this vitest setup does not transform JSX).
import { readFileSync } from 'node:fs'
import { ltr } from '@/lib/format'
import { describe, expect, it } from 'vitest'
import * as facts from '@/components/maison-eco/plan/facts'
import { FACT_GROUPS, INCLUDED, designFacts, includedFor, phaseDays } from '@/components/maison-eco/plan/facts'
import { LABEL_SIZES, areaSize, fitLabel } from '@/components/maison-eco/plan/fit'
import { allDesigns, designById } from '@/lib/maison-eco/catalog'

const CATALOG = allDesigns()

const src = (f: string) => readFileSync(`components/maison-eco/plan/${f}`, 'utf8')
const one = designById('100-cube')!
const duplex = designById('100-duplex')!

describe('Maison Éco v3: label fitting (16 px 700 names, 14 px m²)', () => {
  it('16 px when the room is big enough, two lines or turned when narrow, nothing when tiny', () => {
    expect(fitLabel('Chambre 2', 200, 150)).toMatchObject({ fs: 16, areaFs: 14, lines: ['Chambre 2'], area: true })
    expect(fitLabel('Séjour + cuisine ouverte', 130, 120)?.lines.length).toBe(2)
    expect(fitLabel('Couloir', 26, 200)?.rotate).toBe(true)
    expect(fitLabel('Salle de bain', 16, 16)).toBeNull()
    // only tiny rooms shrink: never above 16 px, never below 12 px; m² 14 px, 12 px at the least
    expect(LABEL_SIZES[0]).toBe(16)
    expect(LABEL_SIZES[LABEL_SIZES.length - 1]).toBe(12)
    expect(areaSize(16)).toBe(14)
    expect(areaSize(12)).toBe(12)
    for (const w of [20, 60, 120, 400]) for (const h of [20, 60, 120]) {
      const f = fitLabel('بيت الوالدين', w, h)
      if (f) expect(f.fs).toBeGreaterThanOrEqual(12)
      if (f) expect(f.fs).toBeLessThanOrEqual(16)
      if (f) expect(f.areaFs).toBeGreaterThanOrEqual(12)
    }
  })
})

describe('Maison Éco v2: spec tables (DesignFacts data)', () => {
  it('four groups in order, AR and FR titles: no «على حسابك» group (owner, 14/12)', () => {
    expect(FACT_GROUPS).toEqual(['rooms', 'structure', 'included', 'phases'])
    expect(designFacts(one, 'ar').map((g) => g.id)).toEqual(FACT_GROUPS)
    expect(designFacts(one, 'ar').map((g) => g.title)).toEqual(['البيوت والمساحات', 'الهيكل', 'شنوّة داخل في السوم', 'المراحل'])
    expect(designFacts(one, 'fr').map((g) => g.title)).toEqual(['Pièces', 'Structure', 'Inclus', 'Étapes'])
    expect('AT_CHARGE' in facts).toBe(false) // the «على حسابك» list is gone (14/12)
  })

  it('semi-finished (owner 14/12, corrected): the package is his exact list, render included, no plans/study', () => {
    const g = Object.fromEntries(designFacts(one, 'fr').map((x) => [x.id, x]))
    const words = (id: string) => g[id].rows.map((r: { k: string }) => r.k)
    // the owner's exact technical scope, in his order; one is single-storey, so the acrotère is in.
    // Saif 19/12/2026: no footing depth («لا 60 لا 40»), الليقة = التلبيس (one line, «Enduits»), précadres before the boxes
    expect(one.levels).toBe(1)
    expect(words('included')).toEqual([
      'Fondations : semelle filante',
      'Soubassement en blocs creux 20×20×50',
      'Poteaux et murs',
      'Plancher en poutrelles et entrevous',
      'Acrotère',
      'Étanchéité de la toiture',
      'Enduits',
      'Pré-installation électricité et fluides',
      'Précadres des portes et fenêtres',
      'Boîtiers électriques (caissons)',
      // Saif 16/12/2026: «السقف بالجبس… ماهوش داخل في السوم», the last row, marked «Non compris»
      'Plafond en plâtre',
    ])
    expect(g.included.rows.at(-1)).toEqual({ k: 'Plafond en plâtre', v: 'Non compris' })
    const inc = words('included').slice(0, -1).join(' ')
    for (const notIn of ['Plans', 'étude', 'Carrelage', 'Peinture', 'Menuiseries', 'logistique', 'équipée']) expect(inc).not.toContain(notIn)
    const ar = Object.fromEntries(designFacts(duplex, 'ar').map((x) => [x.id, x]))
    // AR keeps the Tunisian site words; a duplex has no acrotère in the package
    expect(ar.included.rows.map((r: { k: string }) => r.k)).toEqual([
      'المايدة: سمال فيلانت',
      `الساس بالبلوك كرو ${ltr('20×20×50')}`,
      'العرص والحيوط',
      'الصبّة بالبوترال والأونتروفو',
      'العزل متاع السطح',
      'الليقة',
      'تمديدات الكهرباء والماء (préinstallation)',
      'البريكادر متاع الأبواب والشبابك',
      'الكيسونات',
      'السقف بالجبس',
    ])
    expect(ar.included.rows.at(-1)).toEqual({ k: 'السقف بالجبس', v: 'موش داخل' })
    const all = designFacts(duplex, 'ar').flatMap((x) => x.rows.map((r) => r.k)).join(' ')
    expect(all).not.toContain('على حسابك')
    expect(all).not.toContain('البلان')
    // Saif 19/12/2026: the footing depth is never written, and «التلبيس» is not a second line next to «الليقة»
    expect(all).not.toMatch(/60 صم في الأرض|سمال فيلانت \d|التلبيس/)
    expect(designFacts(one, 'fr').flatMap((x) => x.rows.map((r) => r.k + ' ' + ('v' in r ? r.v : ''))).join(' ')).not.toMatch(/filante (de )?\d|liga/)
    // phases: pre-installations before the render, then the hand-over; no other finishing, no keys
    const ph = words('phases')
    expect(ph.slice(-5, -1)).toEqual(['Plancher et étanchéité', 'Pré-installations', 'Enduits', 'Livraison'])
    expect(ph.join(' ')).not.toMatch(/Finitions|clés/)
    expect(designFacts(one, 'ar').find((x) => x.id === 'phases')!.rows.map((r) => r.k)).toContain('الاستلام')
  })

  it('single source: INCLUDED has the 10 lines (19/12: الليقة = التلبيس), includedFor() drops the acrotère on two-storey designs', () => {
    expect(INCLUDED).toHaveLength(10)
    expect(INCLUDED.filter((x) => x.plainPiedOnly).map((x) => x.fr)).toEqual(['Acrotère'])
    expect(includedFor(1)).toHaveLength(10)
    expect(includedFor(2)).toHaveLength(9)
    expect(includedFor(2).some((x) => x.ar === 'الأكروتير')).toBe(false)
    for (const d of CATALOG) {
      const inc = designFacts(d, 'fr').find((g) => g.id === 'included')!.rows.map((r) => r.k)
      expect(inc.includes('Acrotère'), d.id).toBe(d.levels === 1)
    }
  })

  it('structure group: the owner\'s system, the roof row with the acrotère on plain-pied only', () => {
    const rows = (d: typeof one) => Object.fromEntries(designFacts(d, 'fr')[1].rows.map((r) => [r.k, 'v' in r ? r.v : '']))
    const p = rows(one)
    expect(p['Fondations']).toBe('Semelle filante')
    expect(p['Soubassement']).toBe('Blocs creux 20×20×50')
    expect(p['Ossature']).toBe('Poteaux + murs')
    expect(p['Plancher']).toBe('Poutrelles + entrevous')
    expect(p['Toiture']).toBe('Étanchée + acrotère')
    expect(rows(duplex)['Toiture']).toBe('Étanchée')
  })

  it('one row per room (per floor for a duplex) + built and net area', () => {
    for (const d of CATALOG) {
      const rows = designFacts(d, 'fr')[0].rows
      const named = rows.filter((r) => !r.sub)
      expect(named.length, d.id).toBeGreaterThanOrEqual(d.rooms.length + 2)
      expect(named.some((r) => !r.sub && r.v === `${d.size} m²`), d.id).toBe(true)
      expect(rows.filter((r) => r.sub).length, d.id).toBe(d.levels === 2 ? 3 : 1)
    }
    const subs = designFacts(duplex, 'ar')[0].rows.filter((r) => r.sub).map((r) => r.k)
    expect(subs).toEqual(['الطابق الأرضي', 'الطابق', 'المجموع'])
  })

  it('structure says 25 cm walls, 10 cm partitions, poutrelles + entrevous, 3.00 m; phases from day 1 to 90, shown as a 60–90 range', () => {
    const st = designFacts(one, 'fr')[1].rows.map((r) => (r.sub ? r.k : `${r.k}: ${r.v}`))
    expect(st).toEqual(expect.arrayContaining(['Murs porteurs: 25 cm', 'Cloisons: 10 cm', 'Plancher: Poutrelles + entrevous', 'Hauteur sous plafond: 3,00 m', 'Niveaux: Plain-pied']))
    expect(designFacts(duplex, 'fr')[1].rows.some((r) => !r.sub && r.v === 'RDC + étage')).toBe(true)
    for (const d of CATALOG) {
      const p = phaseDays(d.buildDays)
      expect(p[0].from).toBe(1)
      expect(p[p.length - 1].to).toBe(d.buildDays)
      expect(d.buildDays).toBe(90)
      p.slice(1).forEach((x, i) => expect(x.from).toBe(p[i].to + 1))
      p.forEach((x) => expect(x.to).toBeGreaterThanOrEqual(x.from))
    }
    expect(phaseDays()).toEqual(phaseDays(90))
    const ph = designFacts(one, 'fr').find((x) => x.id === 'phases')!
    expect(ph.count).toBe('60–90 j')
    expect(ph.rows[ph.rows.length - 1]).toMatchObject({ k: 'Durée totale', v: '60 à 90 jours', total: true })
    const phAr = designFacts(duplex, 'ar').find((x) => x.id === 'phases')!
    expect(phAr.count).toBe('60 لـ90 يوم')
    expect(phAr.rows[phAr.rows.length - 1]).toMatchObject({ v: 'بين 60 و90 يوم' })
  })
})

describe('Maison Éco v2: components follow the design system', () => {
  it("FloorPlan + SectionCut: variant 'stage' | 'inline', the stage fills its parent on the light paper, centred", () => {
    const frame = src('drawing.tsx')
    expect(frame).toContain("width: '100%', height: '100%'")
    expect(frame).toContain('background: T.paper')
    expect(src('tokens.ts')).toContain("paper: '#F4F4F5'")
    for (const f of ['FloorPlan.tsx', 'SectionCut.tsx']) {
      const s = src(f)
      expect(s, f).toContain("variant = 'inline'")
      expect(s, f).toContain('preserveAspectRatio="xMidYMid meet"')
      expect(s, f).toContain('useDrawingScale(')
    }
  })

  it('FloorPlan: ink poché, accent only for the murs porteurs, hairlines, floor toggle for duplexes', () => {
    const s = src('FloorPlan.tsx')
    expect(s).toContain("fill={showBearing ? T.accent : T.ink}")
    expect(s).toContain("vectorEffect: 'non-scaling-stroke'")
    expect(s).toContain("LEVEL_LABEL = { ar: ['الأرضي', 'الطابق'], fr: ['RDC', 'Étage'] }")
    expect(s).toContain('twoLevels && levelToggle')
    expect(s).toContain('height: 44,')
    expect(s).toContain('fontSize: 15,')
    for (const old of ['#f7efe1', '#eaf0f6', '#e8a317', '#ffd84d']) expect(s.toLowerCase()).not.toContain(old)
  })

  it('SectionCut draws the owner\'s system with the same words, the render, and no other finish (semi-finished)', () => {
    const s = src('SectionCut.tsx')
    for (const label of [
      "semelle: { ar: 'المايدة: سمال فيلانت', fr: 'Semelle filante' }",
      "soubassement: { ar: `الساس: بلوك كرو ${ltr('20×20×50')}`, fr: 'Soubassement 20×20×50' }",
      "poteau: { ar: 'العرصة', fr: 'Poteau' }",
      "plancher: { ar: 'الصبّة: بوترال وأونتروفو', fr: 'Poutrelles + entrevous' }",
      "etancheite: { ar: 'العزل متاع السطح', fr: 'Étanchéité de la toiture' }",
      "acrotere: { ar: 'الأكروتير', fr: 'Acrotère' }",
      "precadre: { ar: 'البريكادر', fr: 'Précadre' }",
      "boitiers: { ar: 'الكيسونات والتمديدات', fr: 'Boîtiers + gaines' }",
      "enduit: { ar: 'الليقة', fr: 'Enduit' }",
    ])
      expect(s).toContain(label)
    // the render on the inside and outside faces
    expect(s).toContain("render(-RD, -top - acro, FLOOR, openings, 'ro')")
    expect(s).toContain('render(TW, under, base, openings')
    // the acrotère only on single-storey houses
    expect(s).toContain("...(plainPied ? [[span - TW / 2, -top - acro / 2, -top - acro - 0.1, 'acrotere']")
    expect(s).toContain('const acro = plainPied ? 0.6 : 0')
    for (const finish of ['isolé', 'عازل حراري', 'Carrelage', 'peinture', 'كاريلاج']) expect(s).not.toContain(finish)
  })

  it('no drawing text under 14 px (tiny-room names aside): cotes, levels, callouts, scale, street, north', () => {
    for (const f of ['FloorPlan.tsx', 'SectionCut.tsx']) {
      const s = src(f)
      const sizes = [...s.matchAll(/fontSize=\{px\((\d+)\)\}/g)].map((m) => Number(m[1]))
      expect(sizes.length, f).toBeGreaterThan(0)
      sizes.forEach((n) => expect(n, f).toBeGreaterThanOrEqual(14))
    }
    expect(src('SectionCut.tsx')).toContain('fontSize={px(16)} fontWeight={700}') // title
  })

  it('PlanLegend is one 14 px row; DesignFacts: native <details>, 16 px rows 52 px tall, 18 px 700 headers, CSS vars', () => {
    expect(src('PlanLegend.tsx')).toContain('fontSize: 14')
    const f = src('DesignFacts.tsx')
    expect(f).toContain('<details')
    expect(f).toContain("open = ['rooms']")
    expect(f).toContain('min-height:52px')
    expect(f).toContain('font-weight:700;font-size:18px')
    expect(f).toContain('font-size:16px')
    for (const v of ['--text', '--text-2', '--muted', '--line']) expect(f).toContain(`var(${v},`)
    // no text under 14 px, and no hard-coded light greys (the panel is dark)
    const px = [...f.matchAll(/font-size:(\d+)px/g)].map((m) => Number(m[1]))
    px.forEach((n) => expect(n).toBeGreaterThanOrEqual(14))
    expect(f).not.toContain('T.faint')
    // no «على حسابك» group any more, so no muted / highlighted rows
    expect(f).not.toContain('mef-muted')
    expect(f).not.toContain('mef-strong')
    expect(f).not.toContain("'use client'")
  })
})
