// «المنزل الاقتصادي السريع» — design system v2 of the drawings + spec tables (agent 2, 14/12).
// The pure parts (label fitting, spec-table data) are run; the components are checked on their source
// (this vitest setup does not transform JSX).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FACT_GROUPS, designFacts, phaseDays } from '@/components/maison-eco/plan/facts'
import { fitLabel } from '@/components/maison-eco/plan/fit'
import { DESIGNS, designById } from '@/lib/maison-eco/catalog'

const src = (f: string) => readFileSync(`components/maison-eco/plan/${f}`, 'utf8')
const one = designById('100-cube')!
const duplex = designById('100-duplex')!

describe('Maison Éco v2: label fitting (12 px names, 11 px m²)', () => {
  it('12 px when the room is big enough, two lines or turned when narrow, nothing when tiny', () => {
    expect(fitLabel('Chambre 2', 200, 150)).toMatchObject({ fs: 12, lines: ['Chambre 2'], area: true })
    expect(fitLabel('Séjour + cuisine ouverte', 90, 80)?.lines.length).toBe(2)
    expect(fitLabel('Couloir', 18, 200)?.rotate).toBe(true)
    expect(fitLabel('Salle de bain', 12, 12)).toBeNull()
    // never above 12 px, never below 9 px
    for (const w of [20, 60, 120, 400]) for (const h of [20, 60, 120]) {
      const f = fitLabel('بيت الوالدين', w, h)
      if (f) expect(f.fs).toBeGreaterThanOrEqual(9)
      if (f) expect(f.fs).toBeLessThanOrEqual(12)
    }
  })
})

describe('Maison Éco v2: spec tables (DesignFacts data)', () => {
  it('five groups in order, AR and FR titles', () => {
    expect(designFacts(one, 'ar').map((g) => g.id)).toEqual(FACT_GROUPS)
    expect(designFacts(one, 'ar').map((g) => g.title)).toEqual(['البيوت والمساحات', 'الهيكل', 'شنوّة داخل في السوم', 'على حسابك', 'المراحل'])
    expect(designFacts(one, 'fr').map((g) => g.title)).toEqual(['Pièces', 'Structure', 'Inclus', 'À votre charge', 'Étapes'])
  })

  it('semi-finished (owner 14/12): the price has structure + pre-installation, the finishing is at the client\'s charge', () => {
    const g = Object.fromEntries(designFacts(one, 'fr').map((x) => [x.id, x]))
    const words = (id: string) => g[id].rows.map((r: { k: string }) => r.k)
    expect(words('included')).toEqual([
      'Plans et étude de structure',
      'Fondations et ossature en béton armé',
      'Murs porteurs et cloisons en brique',
      'Dalle et étanchéité de la toiture',
      'Pré-installation électrique (gaines et boîtiers)',
      'Pré-installation eau et évacuations',
    ])
    expect(words('charge')).toEqual([
      'Frais de logistique et transport jusqu’au chantier',
      'Enduits',
      'Carrelage',
      'Peinture',
      'Menuiseries',
      'Cuisine et sanitaires',
      'Appareillage électrique',
    ])
    // logistics: first, and stands out in the grey group
    expect(g.charge.rows[0]).toMatchObject({ strong: true })
    expect(g.charge.rows.slice(1).some((r) => !r.sub && r.strong)).toBe(false)
    expect(g.charge.muted).toBe(true)
    const inc = words('included').join(' ')
    for (const finish of ['Carrelage', 'Peinture', 'Enduits', 'Menuiseries', 'équipée']) expect(inc).not.toContain(finish)
    const ar = Object.fromEntries(designFacts(duplex, 'ar').map((x) => [x.id, x]))
    expect(ar.charge.rows.map((r: { k: string }) => r.k)).toContain('الكاريلاج')
    expect(ar.charge.rows[0].k).toBe('مصاريف اللوجستيك والنقل للشانطي')
    // phases end at the hand-over of the gros œuvre: no finishing, no keys
    const ph = words('phases')
    expect(ph[ph.length - 2]).toBe('Livraison du gros œuvre')
    expect(ph.join(' ')).not.toMatch(/Finitions|clés/)
    expect(designFacts(one, 'ar').find((x) => x.id === 'phases')!.rows.map((r) => r.k)).toContain('استلام الهيكل')
  })

  it('one row per room (per floor for a duplex) + built and net area', () => {
    for (const d of DESIGNS) {
      const rows = designFacts(d, 'fr')[0].rows
      const named = rows.filter((r) => !r.sub)
      expect(named.length, d.id).toBeGreaterThanOrEqual(d.rooms.length + 2)
      expect(named.some((r) => !r.sub && r.v === `${d.size} m²`), d.id).toBe(true)
      expect(rows.filter((r) => r.sub).length, d.id).toBe(d.levels === 2 ? 3 : 1)
    }
    const subs = designFacts(duplex, 'ar')[0].rows.filter((r) => r.sub).map((r) => r.k)
    expect(subs).toEqual(['الطابق الأرضي', 'الطابق', 'المجموع'])
  })

  it('structure says 25 cm walls, 10 cm partitions, 16+4, 3.00 m; phases from day 1 to 90, shown as a 60–90 range', () => {
    const st = designFacts(one, 'fr')[1].rows.map((r) => (r.sub ? r.k : `${r.k}: ${r.v}`))
    expect(st).toEqual(expect.arrayContaining(['Murs porteurs: 25 cm', 'Cloisons: 10 cm', 'Plancher: 16+4 hourdis', 'Hauteur sous plafond: 3,00 m', 'Niveaux: Plain-pied']))
    expect(designFacts(duplex, 'fr')[1].rows.some((r) => !r.sub && r.v === 'RDC + étage')).toBe(true)
    for (const d of DESIGNS) {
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
    expect(phAr.count).toBe('60–90 يوم')
    expect(phAr.rows[phAr.rows.length - 1]).toMatchObject({ v: 'بين 60 و90 يوم' })
  })
})

describe('Maison Éco v2: components follow the design system', () => {
  it("FloorPlan + SectionCut: variant 'stage' | 'inline', the stage fills its parent on --bg-2, centred", () => {
    const frame = src('drawing.tsx')
    expect(frame).toContain("width: '100%', height: '100%'")
    expect(frame).toContain('background: T.bg2')
    expect(src('tokens.ts')).toContain("bg2: '#F6F6F7'")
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
    for (const old of ['#f7efe1', '#eaf0f6', '#e8a317', '#ffd84d']) expect(s.toLowerCase()).not.toContain(old)
  })

  it('SectionCut names no finish layer (semi-finished) and shows the gaines en attente', () => {
    const s = src('SectionCut.tsx')
    expect(s).toContain("gaine: { ar: 'تمديدات مسبقة', fr: 'Gaines en attente' }")
    for (const finish of ['isolé', 'عازل حراري', 'Carrelage', 'peinture', 'كاريلاج']) expect(s).not.toContain(finish)
  })

  it('PlanLegend is one 11 px row; DesignFacts uses native <details>, 12–13 px rows', () => {
    expect(src('PlanLegend.tsx')).toContain('fontSize: 11')
    const f = src('DesignFacts.tsx')
    expect(f).toContain('<details')
    expect(f).toContain("open = ['rooms']")
    expect(f).toContain('font-size:12px')
    expect(f).toContain('font-size:13px')
    expect(f).not.toContain("'use client'")
  })
})
