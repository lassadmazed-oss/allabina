import { describe, expect, it } from 'vitest'
import { gapToReference, isDecidable, readPriceForm } from '@/lib/prices'
import { convertQuantity, unitAllowedFor, type Conversion } from '@/lib/units'

const form = (fields: Record<string, string>) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}
const TODAY = '2026-11-17'

describe('قراءة سعر كتبه إنسان (§3.5)', () => {
  it('يقبل الفاصلة والنقطة والأرقام العربية', () => {
    for (const amount of ['29,5', '29.500', '٢٩٫٥', ' 29,500 ']) {
      const r = readPriceForm(form({ amount, unit: 'SAC', tax: 'TTC' }), TODAY)
      expect(r.ok && r.value.amount, amount).toBe(29.5)
    }
  })

  it('يرفض الفارغ والصفر والسالب والنصّ', () => {
    expect(readPriceForm(form({ amount: '', unit: 'U', tax: 'HT' }), TODAY)).toEqual({ ok: false, error: 'amount_required' })
    for (const amount of ['0', '-5', 'abc', '1.250,500']) {
      expect(readPriceForm(form({ amount, unit: 'U', tax: 'HT' }), TODAY), amount).toEqual({ ok: false, error: 'amount_invalid' })
    }
  })

  it('السعر بلا أداء مصرَّح به لا يُخزَّن: HT أو TTC إجباري', () => {
    expect(readPriceForm(form({ amount: '10', unit: 'U', tax: '' }), TODAY)).toEqual({ ok: false, error: 'tax_required' })
    expect(readPriceForm(form({ amount: '10', unit: 'U', tax: 'TVA' }), TODAY)).toEqual({ ok: false, error: 'tax_required' })
  })

  it('المدى يحيط بالسعر، وإلّا يُرفض', () => {
    const ok = readPriceForm(form({ amount: '29,5', amount_min: '27', amount_max: '32', unit: 'SAC', tax: 'TTC' }), TODAY)
    expect(ok.ok && [ok.value.amountMin, ok.value.amountMax]).toEqual([27, 32])
    for (const [min, max] of [['32', '27'], ['30', '32'], ['20', '25']]) {
      expect(readPriceForm(form({ amount: '29,5', amount_min: min, amount_max: max, unit: 'SAC', tax: 'TTC' }), TODAY)).toEqual({
        ok: false,
        error: 'range_invalid',
      })
    }
  })

  it('تاريخ صلاحية فات يُرفض', () => {
    expect(readPriceForm(form({ amount: '10', unit: 'U', tax: 'HT', valid_to: '2026-11-01' }), TODAY)).toEqual({ ok: false, error: 'date_invalid' })
    const r = readPriceForm(form({ amount: '10', unit: 'U', tax: 'HT', valid_to: '2026-12-31' }), TODAY)
    expect(r.ok && r.value.validTo).toBe('2026-12-31')
  })

  it('المنطقة الفارغة تعني «كامل البلاد»', () => {
    const r = readPriceForm(form({ amount: '10', unit: 'U', tax: 'HT', governorate: '' }), TODAY)
    expect(r.ok && r.value.governorate).toBeNull()
  })
})

describe('قرار العرض', () => {
  it('وحده عرض المزوّد المعلَّق يُصادَق عليه أو يُرفض', () => {
    expect(isDecidable({ price_type: 'fournisseur', status: 'pending' })).toBe(true)
    expect(isDecidable({ price_type: 'fournisseur', status: 'validated' })).toBe(false)
    expect(isDecidable({ price_type: 'fournisseur', status: 'refused' })).toBe(false)
    expect(isDecidable({ price_type: 'verifie', status: 'pending' })).toBe(false)
  })

  it('الفرق عن المرجعي يُحسب بين متماثلين فقط', () => {
    const ref = { amount: 30, unit_code: 'SAC', tax_mode: 'TTC' }
    expect(gapToReference({ amount: 28.5, unit_code: 'SAC', tax_mode: 'TTC' }, ref)).toBe(-5)
    expect(gapToReference({ amount: 33, unit_code: 'SAC', tax_mode: 'TTC' }, ref)).toBe(10)
    // وحدة أخرى أو أداء آخر: لا مقارنة — رقمٌ مضلِّل أسوأ من غياب الرقم
    expect(gapToReference({ amount: 28.5, unit_code: 'T', tax_mode: 'TTC' }, ref)).toBeNull()
    expect(gapToReference({ amount: 28.5, unit_code: 'SAC', tax_mode: 'HT' }, ref)).toBeNull()
    expect(gapToReference({ amount: 28.5, unit_code: 'SAC', tax_mode: 'TTC' }, null)).toBeNull()
  })
})

describe('تحويل الوحدات (§3.4): لا تحويل بلا معامل مصادَق عليه', () => {
  const CEMENT = 'mat-cement'
  const conversions: Conversion[] = [
    { materialId: null, fromUnit: 'T', toUnit: 'KG', factor: 1000, validated: true },
    { materialId: CEMENT, fromUnit: 'SAC', toUnit: 'KG', factor: 50, validated: true },
    { materialId: 'mat-plaster', fromUnit: 'SAC', toUnit: 'KG', factor: 40, validated: false },
  ]

  it('نفس الوحدة: لا تحويل', () => {
    expect(convertQuantity(12, 'M2', 'M2', [], null)).toEqual({ ok: true, value: 12, via: 'same' })
  })

  it('العامّ في الاتّجاهين: طنّ ↔ كغ', () => {
    expect(convertQuantity(5.2, 'T', 'KG', conversions, null)).toEqual({ ok: true, value: 5200, via: 'general' })
    expect(convertQuantity(2500, 'KG', 'T', conversions, null)).toEqual({ ok: true, value: 2.5, via: 'general' })
  })

  it('الخاصّ بالمادّة: 650 كيس إسمنت = 32 500 كغ', () => {
    expect(convertQuantity(650, 'SAC', 'KG', conversions, CEMENT)).toEqual({ ok: true, value: 32500, via: 'material' })
  })

  it('كيس مادّةٍ أخرى لا يستعير معامل الإسمنت', () => {
    expect(convertQuantity(10, 'SAC', 'KG', conversions, 'mat-other')).toEqual({ ok: false, reason: 'no_conversion' })
  })

  it('المعامل غير المصادَق عليه لا يُستعمل', () => {
    expect(convertQuantity(10, 'SAC', 'KG', conversions, 'mat-plaster')).toEqual({ ok: false, reason: 'no_conversion' })
  })

  it('وحدتان متنافرتان بلا معامل: رفضٌ لا تخمين (م² ← م³)', () => {
    expect(convertQuantity(100, 'M2', 'M3', conversions, CEMENT)).toEqual({ ok: false, reason: 'no_conversion' })
  })

  it('لا سلسلة تحويلات ضمنية: كيس ← طنّ يلزمه معامله', () => {
    expect(convertQuantity(20, 'SAC', 'T', conversions, CEMENT)).toEqual({ ok: false, reason: 'no_conversion' })
  })

  it('الكمّية السالبة تُرفض', () => {
    expect(convertQuantity(-1, 'T', 'KG', conversions, null)).toEqual({ ok: false, reason: 'invalid_quantity' })
  })

  it('وحدة السعر: وحدة المادّة أو ما له تحويل مصادَق عليه إليها', () => {
    expect(unitAllowedFor('SAC', 'SAC', conversions, CEMENT)).toBe(true)
    expect(unitAllowedFor('SAC', 'KG', conversions, CEMENT)).toBe(true)
    expect(unitAllowedFor('SAC', 'M3', conversions, CEMENT)).toBe(false)
  })
})
