import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { convertTax, versionTotals } from '@/lib/calc'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * زوز أسوام في الديفي — سيف، 28/11/2026: «تعمل زوز أسوام، أسوام تو تاكس وأسوام أور تاكس. دونك تخرج فيها
 * البري معناها أور تاكس والبري تو تاكس، والتوتال يخرج زادا أور تاكس ويخرج تو تاكس».
 */

const read = (file: string) => readFileSync(file, 'utf8')

describe('الحساب: نفس السعر بالزوز، مقرَّب للملّيم', () => {
  it('19 %: 100 ← 119، آجرّة 0,253 ← 0,301، سطر 9 802,200 ← 11 664,618', () => {
    expect(convertTax(100, 'HT', 'TTC', 19)).toBe(119)
    expect(convertTax(0.253, 'HT', 'TTC', 19)).toBe(0.301)
    expect(convertTax(9802.2, 'HT', 'TTC', 19)).toBe(11664.618)
    // الرجوع: من بالأداء لدون أداء
    expect(convertTax(119, 'TTC', 'HT', 19)).toBe(100)
    expect(convertTax(26.5, 'HT', 'HT', 19)).toBe(26.5)
  })

  it('المجموع بالأداء = المجموع دون أداء + الأداء', () => {
    const item = {
      work_category_id: 'lot', labor_quantity: 15.81, labor_rate: 150, supply_rate: 470,
      equipment_quantity: null, equipment_rate: null, transport_cost: 0, materials: [],
    }
    const totals = versionTotals([item] as never, { tax_mode: 'HT', vat_rate: 19, indirect_rate: 0, reserve_rate: 0, margin_rate: 0, choice_margin_rate: 0 } as never)
    expect(totals.ht).toBe(9802.2)
    expect(totals.vat).toBe(1862.418)
    expect(totals.ttc).toBe(11664.618)
    expect(Math.round((totals.ht + totals.vat) * 1000) / 1000).toBe(totals.ttc)
  })
})

describe('ورقة الديفي (الطباعة وحساب الحريف)', () => {
  const doc = read('components/EstimateDocument.tsx')

  it('أربعة أعمدة أسعار: السعر الفردي دون أداء وبالأداء، والمبلغ دون أداء وبالأداء', () => {
    for (const key of ['unitPriceHT', 'unitPriceTTC', 'amountHT', 'amountTTC']) expect(doc, key).toContain(`t.estimates.${key}`)
    expect(doc).not.toContain('{t.estimates.unitPrice}</th>')
    expect(doc).toContain("convertTax(amount, mode, 'HT', version.vat_rate)")
    expect(doc).toContain("convertTax(amount, mode, 'TTC', version.vat_rate)")
  })

  it('كلّ سطر بالزوز: سطر البوردرو، الموادّ، السلعة، اليد العاملة، المعدّات، النقل، والبند', () => {
    expect(doc.split('{unitCells(').length - 1).toBe(5)
    expect(doc.split('{amountCells(').length - 1).toBe(8)
    // عنوان البند والنقل على أربعة أعمدة قبل المبلغين
    expect(doc.split('colSpan={4}').length - 1).toBe(2)
    expect(doc).not.toContain('colSpan={3}')
  })

  it('مجموع كلّ لوط وملخّص اللوطات بالزوز', () => {
    expect(doc).toContain('ht(totals.saleByLot[lot.id]?.total ?? 0)')
    expect(doc).toContain('ttc(totals.saleByLot[lot.id]?.total ?? 0)')
    expect(doc).toContain('{amountCells(totals.saleByLot[lot.id]?.total ?? 0)}')
  })
})

describe('العرض: الحريف يشوف المجموع بالزوز، بحروفو', () => {
  it('في الإدارة وفي حساب الحريف', () => {
    const admin = read('app/[locale]/admin/devis/[id]/offre/page.tsx')
    expect(admin).toContain('formatMoney(totals.ttc, locale)')
    expect(admin).toContain('<AmountWords amount={totals.ttc} locale={locale} />')
    const client = read('app/[locale]/citoyen/(espace)/demandes/[id]/offre/[offre]/page.tsx')
    expect(client).toContain("convertTax(offer.amount_ht, 'HT', 'TTC', loaded.version.vat_rate)")
    // order F (07/12): shown by `OfferView`, on top and in the accept sheet
    const view = read('components/espaces/client/OfferView.tsx')
    expect(view.split('formatMoney(amountTtc, locale)').length - 1).toBe(2)
    expect(view.split('<AmountWords amount={amountTtc}').length - 1).toBe(2)
  })

  it('التسميات بالعربية والفرنسية', () => {
    expect(ar.estimates.unitPriceTTC).toBe('السعر الفردي بالأداء')
    expect(ar.estimates.amountHT).toBe('المبلغ دون أداء')
    expect(ar.clientOffer.amountTTC).toBe('المجموع بالأداء')
    expect(fr.estimates.unitPriceHT).toBe('PU HT')
    expect(fr.clientOffer.amountTTC).toBe('Total TTC')
  })
})

/**
 * الديفي بوردرو — سيف، 28/11/2026: «الدوفي هو اعتباره بوردرو ومفصل فيه لي زارتيكل … كلّ حاجة قدّاش من مترو».
 * البند البسيط سطر واحد: الكمّية، سوم الوحدة (اليد + السلعة، بالربح) والمبلغ.
 */
describe('ورقة الديفي في شكل بوردرو', () => {
  const doc = read('components/EstimateDocument.tsx')

  it('البند البسيط (كمّية شغل، بلا موادّ ولا معدّات ولا نقل) سطر واحد', () => {
    expect(doc).toContain(
      'item.labor_quantity !== null && item.materials.length === 0 && item.equipment_quantity === null && !(item.transport_cost > 0)'
    )
    expect(doc).toContain('<tr data-bordereau="">')
    expect(doc).toContain('{formatQuantity(item.labor_quantity ?? 0)} {laborUnit(item.labor_unit)}')
  })

  it('سوم الوحدة = سوم اليد + سوم السلعة بالربح، والمبلغ هو مجموع البند', () => {
    expect(doc).toContain('sellRate(item.labor_rate) + (item.supply_rate !== null && item.supply_rate !== undefined ? sellRate(item.supply_rate) : 0)')
    expect(doc).toContain('{unitCells(unitPrice)}')
    expect(doc).toContain('{amountCells(parts.total, true)}')
  })

  it('مثال: 15,81 م³ × (128,250 + 485,960) = 9 710,661 (المحرّك) و9 710,660 (سوم × كمّية): ملّيم', () => {
    const item = {
      work_category_id: 'lot', labor_quantity: 15.81, labor_rate: 128.25, supply_rate: 485.96,
      equipment_quantity: null, equipment_rate: null, transport_cost: 0, materials: [],
    }
    const totals = versionTotals([item] as never, { tax_mode: 'HT', vat_rate: 19, indirect_rate: 0, reserve_rate: 0, margin_rate: 0, choice_margin_rate: 0 } as never)
    expect(totals.ht).toBe(9710.661)
    expect(Math.round(15.81 * (128.25 + 485.96) * 1000) / 1000).toBe(9710.66)
  })
})
