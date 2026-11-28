import { type ItemInput, itemSaleTotals, saleUnit, versionTotals } from '@/lib/calc'
import { type LineStatus, libraryPrices, lineStatus } from '@/lib/price-status'

/**
 * البوردرو في شاشة وحدة (صاحب المشروع، 28/11/2026، مع ملفّو «AL_LABINA_Bordereau_Maison_100m2.xlsx»): كلّ بنود المكتبة
 * في نطاق المشروع، بالكمّية اللي جابها الميتريور من البلان، وبأسوامنا — سوم البيع للوحدة، المبلغ، والمجموع دون أداء
 * وبالأداء. نفس حساب الديفي بالضبط (lib/calc.ts): سوم البيع = (اليد + السلعة) × (1 + الهامش).
 *
 * دالّات صافية: لا قاعدة، لا تاريخ.
 */

export type BordereauItem = {
  id: string
  code: string
  work_category_id: string
  unit: string
  name_ar: string
  name_fr: string
  excludes_ar: string | null
  excludes_fr: string | null
  labor_min: number | null
  labor_max: number | null
  labor_rate: number | null
  supply_min: number | null
  supply_max: number | null
  supply_rate: number | null
  supply_provisional: boolean
}

/** حالة السطر: «OK» (سوم معتمد)، «مؤقّت»، «السوم ناقص»، ولّا بلا كمّية (ما يدخلش للديفي) */
export type BordereauState = LineStatus | 'empty'

export type BordereauRow = {
  item: BordereauItem
  quantity: number
  labor_rate: number | null
  supply_rate: number | null
  /** سوم البيع للوحدة دون أداء؛ null كي ما ثمّاش حتّى سوم */
  unit_price: number | null
  /** المبلغ دون أداء (الكمّية × سوم البيع) */
  amount: number
  state: BordereauState
}

export type BordereauParams = { margin_rate: number; vat_rate: number }

export type BordereauTotals = {
  ht: number
  vat: number
  ttc: number
  /** سطور فيها كمّية */
  lines: number
  /** سطور فيها كمّية وسومها ناقص: البوردرو ما يكملش */
  missing: number
  /** سطور فيها كمّية وسومها مؤقّت */
  provisional: number
}

const inputOf = (row: Pick<BordereauRow, 'item' | 'quantity' | 'labor_rate' | 'supply_rate'>): ItemInput => ({
  work_category_id: row.item.work_category_id,
  labor_quantity: row.quantity,
  labor_rate: row.labor_rate,
  supply_rate: row.supply_rate,
  equipment_quantity: null,
  equipment_rate: null,
  transport_cost: 0,
  materials: [],
})

/** سطر لكلّ بند، بالترتيب اللي جا بيه؛ كمّية فارغة ← 0 */
export function bordereauRows(items: readonly BordereauItem[], quantities: ReadonlyMap<string, number>, params: BordereauParams): BordereauRow[] {
  return items.map((item) => {
    const quantity = Math.max(0, quantities.get(item.id) ?? 0)
    const priced = libraryPrices(item)
    const status = lineStatus(priced)
    const hasPrice = priced.labor_rate !== null || priced.supply_rate !== null
    const unit_price = hasPrice ? saleUnit(priced.labor_rate ?? 0, params.margin_rate) + saleUnit(priced.supply_rate ?? 0, params.margin_rate) : null
    const base = { item, quantity, labor_rate: priced.labor_rate, supply_rate: priced.supply_rate }
    return {
      ...base,
      unit_price,
      amount: quantity > 0 && hasPrice ? itemSaleTotals(inputOf(base), { margin_rate: params.margin_rate }).total : 0,
      state: quantity > 0 ? status : 'empty',
    }
  })
}

/** المجموع كيما الديفي: نفس versionTotals، بلا مصاريف غير مباشرة ولا احتياط */
export function bordereauTotals(rows: readonly BordereauRow[], params: BordereauParams): BordereauTotals {
  const counted = rows.filter((r) => r.quantity > 0)
  const priced = counted.filter((r) => r.unit_price !== null)
  const totals = versionTotals(priced.map(inputOf), { tax_mode: 'HT', vat_rate: params.vat_rate, indirect_rate: 0, reserve_rate: 0, margin_rate: params.margin_rate })
  return {
    ht: totals.ht,
    vat: totals.vat,
    ttc: totals.ttc,
    lines: counted.length,
    missing: counted.filter((r) => r.state === 'missing').length,
    provisional: counted.filter((r) => r.state === 'provisional').length,
  }
}

/** البوردرو كامل كي فيه سطر بكمّية وما فيهش حتّى سطر سومو ناقص */
export const bordereauComplete = (t: BordereauTotals): boolean => t.lines > 0 && t.missing === 0
