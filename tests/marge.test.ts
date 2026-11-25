import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { itemSaleTotals, itemTotals, saleUnit, supplyAmount, versionTotals, type ItemInput } from '@/lib/calc'
import { supplyAsPrice, suggestedRate, validPrice } from '@/lib/work-items'

/**
 * السلعة واليد في كلّ بند، وربح الشركة — صاحب المشروع (20/11/2026): «كل فصل فيه سلعة ويد عاملة» ·
 * «نسبة ربح الشركة 35% … نسبة للديفي كلّه» · اختيارات الحريف «1 ولا 2% وكاو» (اختار 1) ·
 * وللحريف الربح «داخل أسوام السطور».
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20261211090000_fourniture_marge.sql')

const item = (over: Partial<ItemInput> = {}): ItemInput => ({
  work_category_id: 'lot',
  labor_quantity: null,
  labor_rate: null,
  supply_rate: null,
  equipment_quantity: null,
  equipment_rate: null,
  transport_cost: 0,
  materials: [],
  ...over,
})
const params = { tax_mode: 'HT' as const, vat_rate: 19, indirect_rate: 0, reserve_rate: 0, margin_rate: 35, choice_margin_rate: 1 }

describe('السلعة في البند', () => {
  it('كمّية الشغل × سوم السلعة تدخل مجموع الموادّ، واليد وحدها', () => {
    const p = itemTotals(item({ labor_quantity: 10, labor_rate: 20, supply_rate: 15 }))
    expect(p).toEqual({ materials: 150, labor: 200, equipment: 0, transport: 0, total: 350 })
    expect(supplyAmount(10, 15)).toBe(150)
    expect(supplyAmount(null, 15)).toBe(0)
  })

  it('المكتبة: مدى السلعة ومعتمدها بنفس قواعد اليد', () => {
    expect(suggestedRate(supplyAsPrice({ supply_min: 350, supply_max: 1200, supply_rate: null }))).toEqual({ rate: 775, origin: 'mid' })
    expect(suggestedRate(supplyAsPrice({ supply_min: 350, supply_max: 1200, supply_rate: 500 }))).toEqual({ rate: 500, origin: 'retained' })
    expect(validPrice(supplyAsPrice({ supply_min: 50, supply_max: 10, supply_rate: null }))).toBe(false)
  })
})

describe('ربح الشركة', () => {
  it('سعر البيع: السعر × (1 + النسبة)، مقرَّب للملّيم', () => {
    expect(saleUnit(20, 35)).toBe(27)
    expect(saleUnit(15, 35)).toBe(20.25)
    expect(saleUnit(0.333, 35)).toBe(0.45)
    expect(saleUnit(100, 1)).toBe(101)
    expect(saleUnit(null, 35)).toBe(0)
  })

  it('35 % على اليد والسلعة والمعدّات والنقل، و1 % على قطعة اختارها الحريف', () => {
    const items = [
      item({ labor_quantity: 10, labor_rate: 20, supply_rate: 15, transport_cost: 40 }),
      item({ materials: [{ quantity: 2, waste_rate: 0, unit_price: 100, price_origin: 'choice' }] }),
    ]
    const tot = versionTotals(items, params)
    expect(tot.subtotal).toBe(590)
    // (270 + 202,5 + 54) − 390 = 136,5 على الأشغال، و(202 − 200) = 2 على الاختيار
    expect(tot.margin).toBe(138.5)
    expect(tot.total).toBe(728.5)
    expect(tot.sale.total).toBe(tot.subtotal + tot.margin)
    expect(itemSaleTotals(items[0], params)).toEqual({ materials: 202.5, labor: 270, equipment: 0, transport: 54, total: 526.5 })
  })

  it('المجموع = الكلفة + غير المباشرة + الاحتياطي + الربح، ومجاميع اللوط بالبيع للطباعة', () => {
    const tot = versionTotals([item({ labor_quantity: 3, labor_rate: 33.333 })], { ...params, indirect_rate: 5, reserve_rate: 3 })
    expect(tot.total).toBeCloseTo(tot.subtotal + tot.indirect + tot.reserve + tot.margin, 3)
    expect(tot.saleByLot.lot.total).toBe(tot.sale.total)
    expect(tot.byLot.lot.total).toBe(tot.subtotal)
  })

  it('ديفي قديم بلا نسب: لا ربح، والمجموع كما كان', () => {
    const tot = versionTotals([item({ labor_quantity: 10, labor_rate: 20 })], { tax_mode: 'HT', vat_rate: 19, indirect_rate: 0, reserve_rate: 0 })
    expect(tot.margin).toBe(0)
    expect(tot.total).toBe(200)
  })
})

describe('القاعدة: نفس القاعدة ونفس التجميد', () => {
  it('الخانة: 35 % و1 %، تُنسخ في الإصدار الأوّل، والتالي ينسخ سابقه', () => {
    expect(SQL).toContain('margin_rate numeric(5, 2) not null default 35')
    expect(SQL).toContain('choice_margin_rate numeric(5, 2) not null default 1')
    expect(SQL).toContain('insert into estimate_settings (id, margin_rate, choice_margin_rate) values (true, 35, 1)')
    expect(SQL).toContain('if new.version_no = 1 then')
    expect(SQL).toContain("src.margin_rate, src.choice_margin_rate, src.notes, p_actor")
    expect(SQL).toContain('r.labor_rate, r.supply_rate,')
  })

  it('سعر البيع وسطور البيع في القاعدة مثل lib/calc.ts، والمصادقة تجمّد الربح', () => {
    expect(SQL).toContain('select round(coalesce(p_price, 0) * (1 + coalesce(p_rate, 0) / 100), 3)')
    expect(SQL).toContain("case when m.price_origin = 'choice' then p_choice_rate else p_rate end")
    expect(SQL).toContain('margin_amount = v_margin,')
    expect(SQL).toContain('total = v_subtotal + v_indirect + v_reserve + v_margin,')
    expect(SQL).toContain('+ estimate_version_margin(v.id, v.margin_rate, v.choice_margin_rate) as total')
  })

  it('الميزانية تبقى كلفة وتحسب السلعة؛ ولا شيء يتبدّل في ديفي موجود', () => {
    const budget = SQL.slice(SQL.indexOf('create or replace function adopt_project_budget'))
    expect(budget).toContain('round(coalesce(i.labor_quantity, 0) * coalesce(i.supply_rate, 0), 3)')
    expect(budget).not.toContain('margin')
    expect(SQL).toContain('add column margin_rate numeric(5, 2) not null default 0')
  })
})

describe('الشاشات', () => {
  it('للحريف: أسعار البيع في السطور، بلا سطر ربح', () => {
    const print = read('components/EstimateDocument.tsx')
    expect(read('app/[locale]/admin/devis/[id]/imprimer/page.tsx')).toContain('<EstimateDocument loaded={loaded}')
    expect(print).toContain('itemSaleTotals(item, version)')
    expect(print).toContain('saleUnit(m.unit_price, lineMarginRate(m, version))')
    expect(print).toContain('totals.saleByLot[lot.id]')
    expect(print).toMatch(/reserveRate=\{version\.reserve_rate\}\s+sale\s/)
  })

  it('للفريق: الكلفة، ثمّ الربح سطراً، والنسبتان في إعدادات كلّ ديفي وفي قائمة الديفيات', () => {
    const parts = read('components/EstimateParts.tsx')
    expect(parts).toContain('t.estimates.margin')
    expect(parts).toContain('name="supply_rate"')
    expect(read('app/[locale]/admin/devis/[id]/page.tsx')).toContain('name="choice_margin_rate"')
    const list = read('app/[locale]/admin/devis/page.tsx')
    expect(list).toContain('action={saveEstimateSettingsAction}')
    expect(list).toContain("session.permissions.has('rates.margin')")
    expect(read('app/[locale]/admin/postes/page.tsx')).toContain('name={`srate_${r.id}`}')
  })
})
