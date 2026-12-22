import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { HOME_HOUSES, HOUSES, PLOTS, houseById, houseCost, payOf, plotOf, poolOfHouse, poolPart, shownPrice } from '@/components/maison-eco/ui/data'
import { ECO_RATES as RATES } from './eco-rates'
import { TEXTS } from '@/components/maison-eco/ui/texts'
import { MORE_STAGES } from '@/lib/maison-eco/images'
import { planById } from '@/lib/maison-eco/pricing'

const read = (p: string) => readFileSync(p, 'utf8')
/** The eight houses of slice 1, in the order he approved them (the page now sorts every house by kind then size). */
const SLICE_1 = ['100-medina', 'bab-souika-80', 'dougga-160', 'utique-270', 'tabarka-220', 'kelibia-260', 'kerkennah-450', 'ksar-el-ouard-900'].map((id) => houseById(id)!)

// Saif 17/12/2026, the models by plot size: «دونك ديما الريتشوسي والبريمير ايتاج يمشيو ديما بنفس السوم 690 اور تاكس… الاير
// بليس 2 والفيلات والقصور… من 120 ل 180 يوم… الكل بالبورتري لو لونتروفو»; R+2 «نفس السوم 690 HT»; slice 1 = seven houses,
// approved with their pictures the same evening, then the page plan («باهي ابدا»).
describe('the models by plot size, slice 1: the eight houses', () => {
  // 22/12/2026, «البلوك ما عادش 690 دينار، البلوك ولا اغلى ب5%»: the calculator's ordinary semi-finished price by levels (910 · 927 · 948), the block +5 % on all of it
  it('the price table: m² × the price of its levels, the pool structure at 1 250 HT per m², the pool house like the house', () => {
    expect(RATES).toEqual({ 1: 955.5, 2: 973.35, 3: 995.4 })
    const table = SLICE_1.map((h) => ({ id: h.id, size: h.size, plot: `${h.plot.w}x${h.plot.h}`, house: houseCost(h, RATES), pool: poolPart(poolOfHouse(h)) }))
    expect(table).toEqual([
      { id: '100-medina', size: 100, plot: '12x20', house: 95550, pool: 0 },
      { id: 'bab-souika-80', size: 80, plot: '10x18', house: 76440, pool: 0 },
      { id: 'dougga-160', size: 160, plot: '12x20', house: 155736, pool: 0 },
      { id: 'utique-270', size: 270, plot: '12x18', house: 268758, pool: 0 },
      { id: 'tabarka-220', size: 220, plot: '20x25', house: 214137, pool: 40000 },
      { id: 'kelibia-260', size: 260, plot: '20x30', house: 253071, pool: 45000 },
      { id: 'kerkennah-450', size: 450, plot: '25x40', house: 467208, pool: 75000 },
      { id: 'ksar-el-ouard-900', size: 900, plot: '40x50', house: 876015, pool: 112500 },
    ])
    expect(houseById('kerkennah-450')!.annex?.m2).toBe(30)
    expect(shownPrice(houseById('ksar-el-ouard-900')!, RATES)).toBe(876015 + 112500)
  })

  it('30 % then the rest, on house + annex + pool; the pool can be removed', () => {
    const k = houseById('kerkennah-450')!
    const withPool = payOf(k, poolOfHouse(k), planById('avance-30'), RATES)
    expect(withPool.total).toBe(467208 + 75000)
    expect(withPool.upfront).toBe(Math.round(withPool.total * 0.3))
    expect(withPool.upfront + withPool.rest).toBe(withPool.total)
    expect(payOf(k, null, planById('avance-30'), RATES).total).toBe(467208)
  })

  it('delivery by kind: plain-pied 60 days (a plain-pied villa too), one floor 90, R+2 / villa / palace 120 to 180', () => {
    for (const h of HOUSES) {
      const want = h.type === 'rdc' || h.levels === 1 ? [60, 60] : h.type === 'r1' ? [90, 90] : [120, 180]
      expect([h.days.min, h.days.max], h.id).toEqual(want)
    }
    expect(SLICE_1.map((h) => h.type)).toEqual(['rdc', 'rdc', 'r1', 'r2', 'villa', 'villa', 'villa', 'palais'])
  })

  it('each house sits in the plot range of its land', () => {
    // 20×30 = 600 m² is in «من 250 لـ600 م²» (a range includes its top)
    expect(SLICE_1.map((h) => plotOf(h))).toEqual(['p250', 'p250', 'p250', 'p250', 'p600', 'p600', 'p1200', 'pmax'])
    expect(PLOTS.map((p) => p.id)).toEqual(['p250', 'p600', 'p1200', 'pmax'])
  })

  it('every picture is in, in three widths; no house without its steps, its outside and its rooms', () => {
    for (const h of HOUSES) {
      expect(h.steps.length, h.id).toBeGreaterThan(8)
      expect(h.outside.length, h.id).toBeGreaterThanOrEqual(3)
      expect(h.inside.length, h.id).toBeGreaterThanOrEqual(3)
      expect(h.steps.some((s) => s.stage === h.delivered), h.id).toBe(true)
      expect(h.steps.some((s) => s.stage === 'piscine-coque'), h.id).toBe(!!h.pool)
      for (const img of [h.cover, ...(h.plan ? [h.plan] : []), ...h.steps.map((s) => s.img), ...h.outside.map((x) => x.img), ...h.inside.map((x) => x.img)]) {
        for (const src of img.srcSet.split(', ').map((x) => x.split(' ')[0])) expect(existsSync(`public${src}`), src).toBe(true)
      }
    }
    for (const st of MORE_STAGES) for (const w of ['', '-960', '-480']) expect(existsSync(`public/maison-eco/stages/plus/${st}${w}.webp`), `${st}${w}`).toBe(true)
    // the two-floor houses climb in the floor pictures; the R+2 house in its own
    expect(houseById('dougga-160')!.steps.map((s) => s.stage)).toContain('r1-gros-oeuvre')
    expect(houseById('utique-270')!.steps.map((s) => s.stage)).toContain('r2-gros-oeuvre')
  })

  it('every step and every view has its words, the steps say they are an illustration', () => {
    for (const l of ['ar', 'fr'] as const) {
      const t = TEXTS[l]
      for (const h of HOUSES) {
        for (const s of h.steps) expect(t.stageCap[s.stage as keyof typeof t.stageCap], `${l} ${s.stage}`).toMatch(/^(صورة توضيحية|Illustration) · /)
        for (const x of [...h.outside, ...h.inside]) expect(t.view[x.v].length, `${l} ${x.v}`).toBeGreaterThan(2)
        expect(t.types[h.type].length).toBeGreaterThan(1)
      }
    }
  })

  it('names and words in both languages; no arch and no dome promised', () => {
    for (const h of HOUSES) for (const l of ['ar', 'fr'] as const) for (const w of [h.name[l], h.tagline[l], h.look[l], ...h.highlights.map((x) => x[l])]) expect(w.length, h.id).toBeGreaterThan(1)
    const src = read('lib/maison-eco/houses.ts')
    for (const w of ['أقواس', 'قوس', 'قبّة', 'oupole']) expect(src, w).not.toContain(w)
    expect(src).not.toMatch(/\barches?\b/i)
  })
})

describe('the models by plot size: never a flipped number', () => {
  it('a plot «12×20» and a «3 × 2» are left to right; the delivery has a word between its numbers', () => {
    const ui = read('components/maison-eco/ui/MaisonEco.tsx')
    expect(ui).toContain('const Plot = ({ h }: { h: House }) => <bdi dir="ltr">{`${h.plot.w}×${h.plot.h}`}</bdi>')
    expect(ui).toContain('<bdi dir="ltr">{h.units > 1 ?')
    const ar = TEXTS.ar
    expect(JSON.stringify(ar)).not.toMatch(/\d–\d/)
    expect(ar.plots.p600).toBe('من 250 لـ600 م²')
    const home = read('components/ds/home/HomeMaisonEco.tsx')
    expect(home).toContain('<bdi>{money(price)}</bdi>')
    expect(home).toContain('{amountWords(price, locale)}')
  })

  it('every amount on a card has its words', () => {
    const ui = read('components/maison-eco/ui/MaisonEco.tsx')
    expect(ui).toContain('<Money n={price} t={t} />')
    expect(ui).toContain('<span className="ds-words">{words(price)}</span>')
  })
})

describe('the models by plot size: the page, the home, the request', () => {
  it('the bar asks the plot then the kind, and both ride in the address', () => {
    const ui = read('components/maison-eco/ui/MaisonEco.tsx')
    expect(ui).toContain('{t.plotLabel}')
    expect(ui).toContain('{t.typeLabel}')
    expect(ui).toContain("if (f.plot) u.searchParams.set('terrain', f.plot)")
    expect(ui).toContain("if (f.type) u.searchParams.set('type', f.type)")
    expect(TEXTS.ar.plotLabel).toBe('قدّاش قياس أرضك؟')
  })

  it('the home shows four houses, from the small one to the palace, and «see all»', () => {
    expect([...HOME_HOUSES]).toEqual(['bab-souika-80', 'dougga-160', 'tabarka-220', 'ksar-el-ouard-900'])
    for (const id of HOME_HOUSES) expect(houseById(id), id).toBeTruthy()
    const home = read('components/ds/home/HomeMaisonEco.tsx')
    expect(home).toContain('href={`${page}?d=${h.id}`}')
    expect(home).toContain('{t.homeAll}')
    const css = read('styles/v4/home-maison-eco.css')
    expect([...css.matchAll(/font-size:\s*([\d.]+)px/g)].map((m) => Number(m[1])).filter((n) => n < 14)).toEqual([])
  })

  it('the request carries the kind, the plot, the delivery and the annex, read again on the server', () => {
    const act = read('lib/actions/maison-eco.ts')
    expect(act).toContain('const design = houseById(str(form, \'d\'))')
    expect(act).toContain('type: design.type,')
    expect(act).toContain('plot: `${design.plot.w}x${design.plot.h}`,')
    expect(act).toContain('house_amount: houseCost(design, rates),')
    const one = read('app/[locale]/admin/consultations/[id]/page.tsx')
    expect(one).toContain("{locale === 'fr' ? 'Terrain' : 'قياس الأرض'}")
  })
})
