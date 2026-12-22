import { describe, expect, it } from 'vitest'
import { HOUSES, houseById, houseCost, payOf, plotOf, poolOfHouse, poolPart, shownPrice } from '@/components/maison-eco/ui/data'
import { ECO_RATES as RATES } from './eco-rates'
import { formatDays } from '@/lib/maison-eco/houses'
import { planById } from '@/lib/maison-eco/pricing'

// Saif 17/12/2026 evening, slice 2 of the models by plot size: «باهي ابدا، الفيلا الأرضي 60 يوم», then «كمل وسجل وانشر».
// Eleven houses, every one 690 HT per built m² until 22/12/2026, then the price of its levels; the pool structure 1 250 HT per m² of water.
const SLICE_2 = [
  'bab-el-khadra-60',
  'bab-saadoun-70',
  'bab-menara-120',
  'sbeitla-140',
  'bulla-regia-200',
  'mactaris-240',
  'hammamet-150',
  'mahdia-180',
  'bizerte-230',
  'djerba-350',
  'ksar-kheireddine-600',
]

describe('the models by plot size, slice 2: eleven houses', () => {
  it('the price table', () => {
    const table = SLICE_2.map((id) => {
      const h = houseById(id)!
      return { id, type: h.type, plot: `${h.plot.w}x${h.plot.h}`, house: houseCost(h, RATES), pool: poolPart(poolOfHouse(h)) }
    })
    expect(table).toEqual([
      { id: 'bab-el-khadra-60', type: 'rdc', plot: '10x15', house: 57330, pool: 0 },
      { id: 'bab-saadoun-70', type: 'rdc', plot: '10x16', house: 66885, pool: 0 },
      { id: 'bab-menara-120', type: 'rdc', plot: '12x20', house: 114660, pool: 0 },
      { id: 'sbeitla-140', type: 'r1', plot: '10x16', house: 136269, pool: 0 },
      { id: 'bulla-regia-200', type: 'r1', plot: '12x22', house: 194670, pool: 0 },
      { id: 'mactaris-240', type: 'r2', plot: '12x16', house: 238896, pool: 0 },
      { id: 'hammamet-150', type: 'villa', plot: '16x25', house: 143325, pool: 0 },
      { id: 'mahdia-180', type: 'villa', plot: '18x25', house: 171990, pool: 40000 },
      { id: 'bizerte-230', type: 'villa', plot: '18x28', house: 223871, pool: 0 },
      { id: 'djerba-350', type: 'villa', plot: '25x32', house: 340673, pool: 62500 },
      { id: 'ksar-kheireddine-600', type: 'palais', plot: '30x50', house: 584010, pool: 75000 },
    ])
    expect(shownPrice(houseById('ksar-kheireddine-600')!, RATES)).toBe(584010 + 75000)
    const m = houseById('mahdia-180')!
    expect(payOf(m, null, planById('avance-30'), RATES).total).toBe(171990)
    expect(payOf(m, poolOfHouse(m), planById('avance-30'), RATES).total).toBe(171990 + 40000)
  })

  it('a plain-pied villa is delivered in 60 days like any plain-pied house; the villas with a floor in 120 to 180', () => {
    for (const id of ['hammamet-150', 'mahdia-180']) {
      const h = houseById(id)!
      expect(h.levels, id).toBe(1)
      expect(h.days, id).toEqual({ min: 60, max: 60 })
      expect(formatDays(h.days, 'ar'), id).toBe('60 يوم')
      expect(h.highlights.at(-1)?.ar, id).toBe('الهيكل جاهز في 60 يوم')
      // built like a plain-pied house: no floor pictures
      expect(h.steps.map((s) => s.stage), id).not.toContain('r1-etage')
    }
    for (const id of ['bizerte-230', 'djerba-350', 'ksar-kheireddine-600']) expect(houseById(id)!.days, id).toEqual({ min: 120, max: 180 })
    expect(houseById('sbeitla-140')!.days).toEqual({ min: 90, max: 90 })
    expect(houseById('mactaris-240')!.steps.map((s) => s.stage)).toContain('r2-gros-oeuvre')
  })

  it('each sits in its plot range, and the plot holds the house', () => {
    expect(SLICE_2.map((id) => plotOf(houseById(id)!))).toEqual(['p250', 'p250', 'p250', 'p250', 'p600', 'p250', 'p600', 'p600', 'p600', 'p1200', 'pmax'])
    for (const h of HOUSES) {
      const footprint = h.size / h.levels
      expect(footprint, h.id).toBeLessThan(h.plot.w * h.plot.h)
    }
  })

  it('nineteen houses on the site, sorted by kind then size, no id twice', () => {
    expect(HOUSES).toHaveLength(19)
    expect(new Set(HOUSES.map((h) => h.id)).size).toBe(19)
    const order = ['rdc', 'r1', 'r2', 'villa', 'palais']
    const rest = HOUSES.slice(1)
    for (let i = 1; i < rest.length; i++) {
      const a = rest[i - 1]
      const b = rest[i]
      const byKind = order.indexOf(a.type) - order.indexOf(b.type)
      expect(byKind < 0 || (byKind === 0 && a.size <= b.size), `${a.id} before ${b.id}`).toBe(true)
    }
    expect(Math.min(...HOUSES.map((h) => h.size))).toBe(60)
  })
})
