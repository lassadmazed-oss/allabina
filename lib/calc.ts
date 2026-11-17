/**
 * حساب الديفي — كرّاس الشروط §5.5.
 *
 *   مادّة       = الكمّية × (1 + نسبة الضياع) × السعر الفردي
 *   يد عاملة    = كمّية الشغل × التعريفة
 *   معدّات      = الكمّية × التعريفة
 *   بند         = موادّه + يده العاملة + معدّاته + نقله
 *   المشروع     = مجموع البنود + المصاريف غير المباشرة + الاحتياطي
 *
 * «Les calculs doivent être transparents» (§18): كلّ مبلغ يُقرَّب للملّيم عند
 * السطر، والمجاميع جمعُ سطورٍ مقرَّبة — فما يُعرض في السطر هو ما يُجمع.
 * والحساب بأعداد صحيحة (BigInt): لا 0,1 + 0,2 = 0,30000000000000004 في فاتورة.
 * ونفس القاعدة مكتوبة في القاعدة (estimate_version_sums) وتُقارَن بها عند المصادقة.
 */

export type TaxMode = 'HT' | 'TTC'

export type MaterialLine = { quantity: number; waste_rate: number; unit_price: number }

export type ItemInput = {
  work_category_id: string
  labor_quantity: number | null
  labor_rate: number | null
  equipment_quantity: number | null
  equipment_rate: number | null
  transport_cost: number
  materials: readonly MaterialLine[]
}

export type EstimateParams = { tax_mode: TaxMode; vat_rate: number; indirect_rate: number; reserve_rate: number }

export type Parts = { materials: number; labor: number; equipment: number; transport: number; total: number }

export type VersionTotals = {
  materials: number
  labor: number
  equipment: number
  transport: number
  /** مجموع البنود */
  subtotal: number
  indirect: number
  reserve: number
  /** المجموع العامّ، بصيغة الإصدار (HT أو TTC) */
  total: number
  ht: number
  vat: number
  ttc: number
  byLot: Record<string, Parts>
}

/** عدد عشري ← عدد صحيح بـ`decimals` منازل (27,5 ← 27500 بثلاث منازل) */
const scaled = (value: number | null | undefined, decimals: number): bigint =>
  BigInt(Math.round((Number.isFinite(value as number) ? (value as number) : 0) * 10 ** decimals))

/** قسمة عددين موجبين مع تقريب النصف إلى الأعلى */
const divRound = (numerator: bigint, denominator: bigint): bigint => (numerator * 2n + denominator) / (denominator * 2n)

const dinars = (millimes: bigint): number => Number(millimes) / 1000

/** الكمّية × (1 + الضياع٪) × السعر — بالملّيم */
function materialMillimes(line: MaterialLine): bigint {
  // (ك×1000) × (10000 + ض×100) × (س×1000) ÷ (1000 × 10000)
  return divRound(scaled(line.quantity, 3) * (10000n + scaled(line.waste_rate, 2)) * scaled(line.unit_price, 3), 10_000_000n)
}

/** كمّية × تعريفة — بالملّيم */
const productMillimes = (quantity: number | null, rate: number | null): bigint =>
  divRound(scaled(quantity, 3) * scaled(rate, 3), 1000n)

/** نسبة مئوية (بمنزلتين) من مبلغ — بالملّيم */
const percentMillimes = (base: bigint, rate: number): bigint => divRound(base * scaled(rate, 2), 10000n)

/** مبلغ سطر مادّة بالدينار */
export const lineAmount = (line: MaterialLine): number => dinars(materialMillimes(line))

/** الكمّية التي تُشترى فعلاً: الصافية + الضياع */
export function orderedQuantity(quantity: number, wasteRate: number): number {
  return Number(divRound(scaled(quantity, 3) * (10000n + scaled(wasteRate, 2)), 10000n)) / 1000
}

export const laborAmount = (quantity: number | null, rate: number | null): number => dinars(productMillimes(quantity, rate))

type PartsM = { materials: bigint; labor: bigint; equipment: bigint; transport: bigint }

function itemMillimes(item: ItemInput): PartsM {
  return {
    materials: item.materials.reduce((sum, line) => sum + materialMillimes(line), 0n),
    labor: productMillimes(item.labor_quantity, item.labor_rate),
    equipment: productMillimes(item.equipment_quantity, item.equipment_rate),
    transport: scaled(item.transport_cost, 3),
  }
}

const toParts = (p: PartsM): Parts => ({
  materials: dinars(p.materials),
  labor: dinars(p.labor),
  equipment: dinars(p.equipment),
  transport: dinars(p.transport),
  total: dinars(p.materials + p.labor + p.equipment + p.transport),
})

export const itemTotals = (item: ItemInput): Parts => toParts(itemMillimes(item))

export function versionTotals(items: readonly ItemInput[], params: EstimateParams): VersionTotals {
  const sum: PartsM = { materials: 0n, labor: 0n, equipment: 0n, transport: 0n }
  const lots = new Map<string, PartsM>()

  for (const item of items) {
    const p = itemMillimes(item)
    const lot = lots.get(item.work_category_id) ?? { materials: 0n, labor: 0n, equipment: 0n, transport: 0n }
    for (const key of ['materials', 'labor', 'equipment', 'transport'] as const) {
      sum[key] += p[key]
      lot[key] += p[key]
    }
    lots.set(item.work_category_id, lot)
  }

  const subtotal = sum.materials + sum.labor + sum.equipment + sum.transport
  const indirect = percentMillimes(subtotal, params.indirect_rate)
  const reserve = percentMillimes(subtotal, params.reserve_rate)
  const total = subtotal + indirect + reserve

  // الأداء: يُضاف على مجموعٍ بلا أداء، ويُستخرج من مجموعٍ به
  const vatBp = scaled(params.vat_rate, 2)
  const ht = params.tax_mode === 'HT' ? total : divRound(total * 10000n, 10000n + vatBp)
  const ttc = params.tax_mode === 'HT' ? total + percentMillimes(total, params.vat_rate) : total

  return {
    materials: dinars(sum.materials),
    labor: dinars(sum.labor),
    equipment: dinars(sum.equipment),
    transport: dinars(sum.transport),
    subtotal: dinars(subtotal),
    indirect: dinars(indirect),
    reserve: dinars(reserve),
    total: dinars(total),
    ht: dinars(ht),
    vat: dinars(ttc - ht),
    ttc: dinars(ttc),
    byLot: Object.fromEntries([...lots].map(([id, p]) => [id, toParts(p)])),
  }
}

/**
 * سعرٌ بصيغة أداء ← نفس السعر بالصيغة الأخرى، بنسبة أداء الإصدار.
 * يُستعمل عند جلب السعر المرجعي لسطر: المرجعي قد يكون بالأداء والديفي بلاه.
 */
export function convertTax(amount: number, from: TaxMode, to: TaxMode, vatRate: number): number {
  if (from === to) return amount
  const m = scaled(amount, 3)
  const vatBp = scaled(vatRate, 2)
  return dinars(from === 'HT' ? divRound(m * (10000n + vatBp), 10000n) : divRound(m * 10000n, 10000n + vatBp))
}

/** سعر وحدةٍ ← سعر وحدة أخرى: كم من الأولى في واحدة من الثانية */
export const scalePrice = (amount: number, factor: number): number => dinars(divRound(scaled(amount, 3) * scaled(factor, 6), 1_000_000n))

// ───────────────────────────────────────────────── الطلبيات (المرحلة 3)

export type OrderLine = { quantity: number; unit_price: number }

/**
 * مجموع طلبية: الكمّية × السعر لكلّ سطر (مقرَّبة للملّيم)، ثمّ الأداء.
 * نفس قاعدة purchase_order_totals في القاعدة.
 */
export function orderTotals(lines: readonly OrderLine[], params: { tax_mode: TaxMode; vat_rate: number }): { lines: number; ht: number; vat: number; ttc: number } {
  const sum = lines.reduce((total, line) => total + productMillimes(line.quantity, line.unit_price), 0n)
  const vatBp = scaled(params.vat_rate, 2)
  const ht = params.tax_mode === 'HT' ? sum : divRound(sum * 10000n, 10000n + vatBp)
  const ttc = params.tax_mode === 'HT' ? sum + percentMillimes(sum, params.vat_rate) : sum
  return { lines: dinars(sum), ht: dinars(ht), vat: dinars(ttc - ht), ttc: dinars(ttc) }
}

/** مبلغ سطر طلبية */
export const orderLineAmount = (line: OrderLine): number => dinars(productMillimes(line.quantity, line.unit_price))
