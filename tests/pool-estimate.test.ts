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
import { POOL_PARAM, poolFromParam, poolToParam } from '@/lib/pool/estimate'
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
    expect(POOL_PRICES).toEqual({ equipment: 9000, perM2: 1100, mosaicPerM2: 150, heating: 7500, overflowPerM2: 350 })
    const base = poolEstimate(pool({ size: '4x8' }))
    expect(base.cost).toBe(9000 + 1100 * 32)
    const all = poolEstimate(pool({ size: '4x8', finish: 'mosaic', heating: true, overflow: true }))
    expect(all.cost).toBe(9000 + 32 * (1100 + 150 + 350) + 7500)
    expect(all.parts).toEqual({ equipment: 9000, water: 35200, mosaic: 4800, heating: 7500, overflow: 11200 })
  })

  it('a range of ±12 % (to the 100 DT), and small pools cost more per m²', () => {
    const e = poolEstimate(pool({ size: '3x6' }))
    expect(POOL_SPREAD).toBe(0.12)
    expect(e.low).toBe(Math.round((e.cost * 0.88) / 100) * 100)
    expect(e.high).toBe(Math.round((e.cost * 1.12) / 100) * 100)
    const per = POOL_SIZES.map((s) => poolEstimate(pool({ size: s.id })).perM2)
    expect(per[0]).toBeGreaterThan(per[1])
    expect(per[1]).toBeGreaterThan(per[2])
  })

  it('texts: the range and the per-m² price through formatHT, the HT · no-logistics tag', () => {
    const e = poolEstimate(pool({ size: '4x8' })) // 44 200 → 38 900 … 49 500
    expect(nb(poolRangeText(e, 'ar'))).toBe('من 38 900 إلى 49 500 د.ت HT')
    expect(nb(poolRangeText(e, 'fr'))).toBe('De 38 900 à 49 500 DT HT')
    expect(nb(poolPerM2Text(e, 'fr'))).toBe('≈ 1 381 DT HT le m²')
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
    expect(d).toBe('4 × 8 m (32 m²) · Mosaïque · Chauffage · De 49 700 à 63 300 DT HT') // 56 500 ± 12 %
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

  it('asked in «السباكة والزيادات», carried in the link, a line of its own in the result, print and consultation', () => {
    expect(sim).toContain('<PoolOption locale={locale} value={pool} onChange={setPool} />')
    expect(sim).toContain("if (kind === 'construction' && pool) q.set(POOL_PARAM, poolToParam(pool))")
    expect(sim).toContain('pool }')
    expect(view).toContain('if (pool) query.set(POOL_PARAM, poolToParam(pool))')
    expect(view).toContain('id="sim-pool"')
    expect(view).toContain('POOL_TEXT.separate[locale]')
    expect(view).toContain('pool={pool}')
    expect(print).toContain('id="h-print-pool"')
    expect(consult).toContain('id="consult-pool"')
    // never mixed into the house: no pool amount in the totals or the per-m² price
    expect(view).not.toMatch(/total\s*\+\s*pool|perM2[^\n]*pool|pool[^\n]*result\.total/)
  })
})
