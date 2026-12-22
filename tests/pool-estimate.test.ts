// Swimming-pool estimate (agent 2, 14/12): the model, the range, the texts, the stored-value parser.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_POOL,
  POOL_FACTORS,
  POOL_INCLUDED,
  POOL_PRICES,
  POOL_SIZES,
  POOL_SPREAD,
  POOL_TAG,
  POOL_TEXT,
  describePool,
  parsePool,
  poolArea,
  poolEstimate,
  poolPerM2Text,
  poolRangeText,
  type PoolChoice,
} from '@/lib/pool/estimate'
import { formatRangeHT } from '@/lib/maison-eco/pricing'
import { POOL_PARAM, poolAdd, poolFromParam, poolMid, poolToParam, poolTotalTag } from '@/lib/pool/estimate'
import { poolPart } from '@/components/maison-eco/ui/data'
import { consultQuery } from '@/lib/consultation'
import { cleanEstimateChoices } from '@/lib/journey'

const nb = (s: string) => s.replace(/ /g, ' ')
const pool = (p: Partial<PoolChoice>): PoolChoice => ({ ...DEFAULT_POOL, ...p })

describe('pool estimate', () => {
  it('three preset sizes + a custom one clamped to 2–15 m', () => {
    expect(POOL_SIZES.map((s) => [s.id, s.w * s.l])).toEqual([
      ['3x6', 18],
      ['4x8', 32],
      ['5x10', 50],
    ])
    expect(poolArea(pool({ size: '5x10', l: 1, w: 1 }))).toBe(50) // a preset ignores stray sides
    expect(poolArea(pool({ size: 'custom', l: 7.5, w: 3.5 }))).toBe(26.3)
    expect(poolArea(pool({ size: 'custom', l: 40, w: 0.5 }))).toBe(30) // 15 × 2
  })

  it('fixed equipment + per m² + options, as POOL_PRICES says', () => {
    // Tunisian market references, Dec 2026 (manager)
    expect(POOL_PRICES).toEqual({ equipment: 9500, perM2: 1450, mosaicPerM2: 150, heating: 8000, overflowPerM2: 450 })
    const base = poolEstimate(pool({ size: '4x8' }))
    expect(base.cost).toBe(55900)
    expect(poolEstimate(pool({ size: '3x6' })).cost).toBe(35600)
    const all = poolEstimate(pool({ size: '4x8', finish: 'mosaic', heating: true, overflow: true }))
    expect(all.cost).toBe(9500 + 32 * (1450 + 150 + 450) + 8000)
    expect(all.parts).toEqual({ equipment: 9500, water: 46400, mosaic: 4800, heating: 8000, overflow: 14400 })
  })

  it('a range of ±12 % (to the 100 DT), and small pools cost more per m²', () => {
    const e = poolEstimate(pool({ size: '3x6' }))
    expect(POOL_SPREAD).toBe(0.12)
    expect(e.low).toBe(Math.round((e.cost * 0.88) / 100) * 100)
    expect(e.high).toBe(Math.round((e.cost * 1.12) / 100) * 100)
    const per = POOL_SIZES.map((s) => poolEstimate(pool({ size: s.id })).perM2)
    expect(per[0]).toBeGreaterThan(per[1])
    expect(per[1]).toBeGreaterThan(per[2])
    // the market reference for a concrete pool: 1 600–2 100 DT per m² of water (3×6 1 978, 4×8 1 747, 5×10 1 640)
    expect(per).toEqual([1978, 1747, 1640])
    for (const p of per) expect(p >= 1600 && p <= 2100).toBe(true)
  })

  it('texts: the range and the per-m² price through formatHT, the HT · no-logistics tag', () => {
    const e = poolEstimate(pool({ size: '4x8' })) // 55 900 → 49 200 … 62 600
    expect(nb(poolRangeText(e, 'ar'))).toBe('من 49 200 إلى 62 600 د.ت HT')
    expect(nb(poolRangeText(e, 'fr'))).toBe('De 49 200 à 62 600 DT HT')
    expect(nb(poolPerM2Text(e, 'fr'))).toBe('≈ 1 747 DT HT le m²')
    expect(POOL_TEXT.market).toEqual({ ar: 'تقدير حسب أسوام السوق في تونس، ديسمبر 2026', fr: 'Estimation selon les prix du marché tunisien, décembre 2026' })
    expect(nb(formatRangeHT(1000, 2000, 'ar'))).toBe('من 1 000 إلى 2 000 د.ت HT')
    expect(POOL_TAG).toEqual({ ar: 'HT · بلا لوجستيك', fr: 'HT · hors logistique' })
    expect(POOL_TEXT.want).toEqual({ ar: 'نحبّ مسبح', fr: 'Je veux une piscine' })
    expect([POOL_TEXT.mosaic.fr, POOL_TEXT.porcelain.fr, POOL_TEXT.heating.fr, POOL_TEXT.overflow.fr]).toEqual(['Mosaïque', 'Grès cérame', 'Chauffage', 'Débordement'])
    expect(POOL_TEXT.note.ar).toContain('كلفة ثابتة')
  })

  it('included items and cost factors (AR / FR)', () => {
    expect(POOL_INCLUDED.map((x) => x.ar)).toEqual([
      'الحفر والحوض بالبيتون المحكم',
      'عزل الماء',
      'التكسية',
      'بيت المعدات (مضخة وفلتر)',
      'التعقيم والمعالجة',
      'الضوء تحت الماء والحواف',
      'الدالة اللي داير بالمسبح',
    ])
    expect(POOL_FACTORS.map((x) => x.ar)).toEqual(['المساحة والعمق والشكل', 'التسخين', 'نوع التكسية', 'الحافة اللامتناهية'])
    for (const x of [...POOL_INCLUDED, ...POOL_FACTORS]) expect(x.fr.length).toBeGreaterThan(3)
  })

  it('describePool for a summary or a request note; parsePool repairs a stored value', () => {
    expect(describePool(null, 'ar')).toBe('بلا مسبح')
    const d = nb(describePool(pool({ size: '4x8', finish: 'mosaic', heating: true }), 'fr'))
    expect(d).toBe('4 × 8 m (32 m²) · Mosaïque · Chauffage · De 60 500 à 76 900 DT HT') // 68 700 ± 12 %
    expect(parsePool(null)).toBeNull()
    expect(parsePool('x')).toBeNull()
    expect(parsePool({ size: 'weird', finish: 'gold', heating: 'yes' })).toEqual(DEFAULT_POOL)
    expect(parsePool({ size: 'custom', l: 99, w: '3', finish: 'mosaic', overflow: true })).toEqual({
      size: 'custom',
      l: 15,
      w: 3,
      finish: 'mosaic',
      heating: false,
      overflow: true,
    })
  })
})

describe('pool UI block + start form', () => {
  const ui = readFileSync('components/pool/PoolOption.tsx', 'utf8')
  const wz = readFileSync('components/ds/wizard/PlanWizard.tsx', 'utf8')

  it('PoolOption: controlled, page colours, nothing under 14 px', () => {
    expect(ui).toContain('value: PoolChoice | null')
    expect(ui).toContain('compact?: boolean')
    expect(ui).toContain('role="switch"')
    expect(ui).toContain(`<span className="pool-src">{T('market')}</span>`)
    expect(ui).toContain('.pool-src{font-size:14px;color:var(--p-muted)}')
    for (const v of ['--text', '--muted', '--line', '--surface', '--accent']) expect(ui).toContain(`var(${v},`)
    const sizes = [...ui.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]))
    expect(sizes.length).toBeGreaterThan(5)
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(14)
  })

  it('the start form asks for a pool in «القياس» (not for a factory) and carries it to the summary', () => {
    expect(wz).toContain("const POOL_KINDS: PlanWorkKind[] = ['immeuble', 'extension', 'existant']")
    expect(wz).toContain('pool: PoolChoice | null')
    expect(wz).toContain('pool: parsePool(saved.s.pool)')
    expect(wz).toContain("describePool(s.pool, locale)")
    expect(wz).toContain('<PoolOption locale={locale} value={s.pool} onChange={(pool) => set({ pool })} />')
  })
})

describe('pool in the house calculator (/simulateur)', () => {
  const view = readFileSync('app/[locale]/simulateur/simulateur-view.tsx', 'utf8')
  const sim = readFileSync('components/ds/wizard/SimWizard.tsx', 'utf8')
  const print = readFileSync('app/[locale]/simulateur/imprimer/page.tsx', 'utf8')
  const consult = readFileSync('app/[locale]/simulateur/consultation/page.tsx', 'utf8')

  it('h_pool round-trips, and survives the consultation and «ابعثلنا» filters', () => {
    expect(POOL_PARAM).toBe('h_pool')
    const all = pool({ size: '4x8', finish: 'mosaic', heating: true, overflow: true })
    expect(poolToParam(all)).toBe('4x8-m-h-o')
    expect(poolToParam(pool({ size: '3x6' }))).toBe('3x6-p')
    expect(poolFromParam('4x8-m-h-o')).toEqual(all)
    expect(poolFromParam('7.5x3.5-p-o')).toEqual({ size: 'custom', l: 3.5, w: 7.5, finish: 'porcelain', heating: false, overflow: true })
    expect(poolFromParam('5x10-p')?.size).toBe('5x10')
    for (const bad of ['', '4x8', '4x8-x', '4x8-m-z', '4x8-m-h-h-h', '100x8-m', '4x8-m;drop']) expect(poolFromParam(bad)).toBeNull()
    const q = consultQuery('kind=construction&area=120&h_pool=4x8-m-h-o&junk=1')
    expect(new URLSearchParams(q).get('h_pool')).toBe('4x8-m-h-o')
    expect(cleanEstimateChoices({ h_pool: '7.5x3.5-p-o', h_wil: '51' })).toEqual({ h_pool: '7.5x3.5-p-o', h_wil: '51' })
  })

  it('a question of its own (Saif 22/12/2026), optional, carried in the link, a line of its own in the result, print and consultation', () => {
    expect(sim).toContain('<PoolOption locale={locale} value={pool} onChange={setPool} />')
    expect(sim).toContain("if (kind === 'construction' && pool) q.set(POOL_PARAM, poolToParam(pool))")
    expect(sim).toContain('step, pool, pay,')
    const own = sim.slice(sim.indexOf("id: 'pool',"), sim.indexOf("id: 'finish',"))
    expect(own).toContain('<PoolOption locale={locale} value={pool} onChange={setPool} />')
    expect(own).toContain('free: true,')
    expect(sim.slice(sim.indexOf("id: 'equip',"), sim.indexOf("id: 'pool',"))).not.toContain('PoolOption')
    expect(view).toContain('if (pool) query.set(POOL_PARAM, poolToParam(pool))')
    expect(view).toContain('id="sim-pool"')
    expect(view).toContain('POOL_TEXT.inTotal[locale]')
    expect(view).toContain('pool={pool}')
    expect(print).toContain('id="h-print-pool"')
    expect(consult).toContain('id="consult-pool"')
    // the per-m² price stays the house's (owner 14/12: the pool is in the totals, not in the m² price)
    expect(view).toContain('<Dt v={run.result.perM2} locale={locale} />')
    expect(view).not.toMatch(/perM2\s*\+\s*pool/)
  })
})

describe('the pool adds INTO every total, on its own line (owner 14/12: «the swimming pool is not getting into the calculations»)', () => {
  const sim = readFileSync('components/ds/wizard/SimWizard.tsx', 'utf8')
  const view = readFileSync('app/[locale]/simulateur/simulateur-view.tsx', 'utf8')
  const print = readFileSync('app/[locale]/simulateur/imprimer/page.tsx', 'utf8')
  const consult = readFileSync('app/[locale]/simulateur/consultation/page.tsx', 'utf8')
  const send = readFileSync('app/[locale]/client/(espace)/demandes/nouvelle/page.tsx', 'utf8')
  const answers = readFileSync('components/espaces/client/send-answers.ts', 'utf8')
  const answersUi = readFileSync('components/espaces/client/SendAnswers.tsx', 'utf8')

  it('total = house + the pool\'s midpoint; the range = min + min, max + max; HT or TTC like the house', () => {
    expect(poolAdd(null, 'ht', 19)).toEqual({ mid: 0, low: 0, high: 0 })
    const c = pool({ size: '4x8' }) // 55 900 → 49 200 … 62 600
    expect(poolMid(poolEstimate(c))).toBe(55900)
    expect(poolAdd(c, 'ht', 19)).toEqual({ mid: 55900, low: 49200, high: 62600 })
    expect(poolAdd(c, 'ttc', 19)).toEqual({ mid: 66521, low: 58548, high: 74494 })
    // Maison Éco is no longer the same pool (Saif 16/12): there it is the concrete structure only, 1 250 HT per m²,
    // whatever finish or option a link carries; the calculator keeps the full pool
    for (const size of ['3x6', '4x8', '5x10'] as const)
      for (const finish of ['mosaic', 'porcelain'] as const)
        for (const heating of [true, false]) {
          const x = pool({ size, finish, heating, overflow: !heating })
          expect(poolPart(x)).toBe(1250 * poolArea(x))
          expect(poolPart(x)).toBeLessThan(poolAdd(x, 'ht', 19).mid)
        }
    // a house of 159 531,429 HT with a 4×8 pool: 215 431,429 HT
    const house = 159531.429
    expect(Math.round((house + poolAdd(c, 'ht', 19).mid) * 1000) / 1000).toBe(215431.429)
  })

  it('the calculator\'s live estimate: house + pool, the m² price and the shares stay the house\'s', () => {
    expect(sim).toContain('const total = houseTotal + poolIn.mid')
    expect(sim).toContain('const totalOther = houseOther + poolOut.mid')
    expect(sim).toContain('const low = houseTotal - margin + poolIn.low')
    expect(sim).toContain('const high = houseTotal + margin + poolIn.high')
    expect(sim).toContain('const unit = qty > 0 ? Math.round((houseTotal / qty) * 1000) / 1000 : 0')
    expect(sim).toContain('const share = (n: number) => (houseTotal > 0 ? Math.round((n / houseTotal) * 100) : 0)')
    expect(sim).toContain('data-e="pool"')
  })

  it('the result: «الدار X + المسبح Y = المجموع Z», the range, the other tax, the payment plan and the WhatsApp text', () => {
    expect(view).toContain('const total = house + poolIn.mid')
    expect(view).toContain('id="sim-house-pool"')
    expect(view).toContain('{POOL_TEXT.house[locale]} <Dt v={house} locale={locale} /> + {POOL_TEXT.title[locale]} <Dt v={poolIn.mid} locale={locale} /> = {POOL_TEXT.total[locale]} <Dt v={total} locale={locale} />')
    expect(view).toContain('<Dt v={run.result.low + poolIn.low} locale={locale} /> – <Dt v={run.result.high + poolIn.high} locale={locale} />')
    expect(view).toContain('const otherAmount = (exactOther ?? otherTax(house, mode, vat)) + poolOther.mid')
    expect(view).toContain('extras: run.result.extras + poolIn.mid')
    expect(view).toContain('total: run.result.total + poolIn.mid')
    expect(view).toContain('{pool ? POOL_TEXT.perM2House[locale] : t.sim.perM2}')
    // the lots' shares are of the house
    expect(view).toContain("parts.includes(x.part) ? x.amount : null, house, x.lines")
  })

  it('print, consultation and «ابعثلنا»: the same total', () => {
    expect(print).toContain('const totalHt = sum(snap.ht) + poolHt.mid')
    expect(print).toContain('const totalTtc = sum(snap.ttc) + poolTtc.mid')
    expect(print).toContain('id="h-print-pool-row"')
    expect(print).toContain('formatMoney(run.result.low + poolIn.low, locale)')
    expect(print).toContain('extras: run.result.extras + poolIn.mid')
    expect(consult).toContain('formatMoney(ok.result.low + poolIn.low, locale)')
    expect(consult).toContain('formatMoney(ok.result.high + poolIn.high, locale)')
    // «ابعثلنا»: runQuery drops h_pool, so the page carries it itself; the money adds it; one line shows the split
    expect(send).toContain('...(pool ? ([[POOL_PARAM, poolToParam(pool)]] as [string, string][]) : []),')
    expect(send).toContain('estimate.result.low + poolIn.low')
    expect(answers).toContain('low: run.result.low + poolIn.low,')
    expect(answers).toContain('ht: Math.round((ht + poolHt.mid) * 1000) / 1000,')
    expect(answers).toContain('ttc: Math.round((ttc + poolTtc.mid) * 1000) / 1000,')
    expect(answersUi).toContain('id="send-pool"')
    // «HT · بلا لوجستيك» after each house + pool line (the manager 14/12), TTC when the site shows TTC
    expect(poolTotalTag('ht', 'ar')).toBe('HT · بلا لوجستيك')
    expect(poolTotalTag('ttc', 'fr')).toBe('TTC · hors logistique')
    expect(sim).toContain('· {poolTotalTag(main, locale)}')
    expect(view).toContain('· {poolTotalTag(mode, locale)}')
    expect(answersUi).toContain('· {poolTotalTag(money.mode, locale)}')
  })
})
