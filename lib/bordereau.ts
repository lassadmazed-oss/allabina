import { type ItemInput, itemSaleTotals, saleUnit, versionTotals } from '@/lib/calc'
import { libraryPrices } from '@/lib/price-status'

/**
 * «حضّر الديفي» في جدول واحد (صاحب المشروع، 28/11/2026، مع ماكيت الشاشة وملفّ AL_LABINA_Bordereau_Maison_100m2.xlsx):
 * - نفس الجدول، كلّ واحد في اختصاصو: التقني يعمّر الكمّية، المالية تعمّر سوم البيع HT (يدوياً ولّا من البارام).
 * - سوم البيع يخصّ المشروع هذا وحدو (سطر الميتري)، وما يتزادش فوقو هامش.
 * - كلّ بند في الشطر يقعد ظاهر بحالتو: «جاهز»، «كمّية ناقصة»، «سوم ناقص»؛ 0 في الكمّية = «ما يلزمش» في هالمشروع.
 * - المجموع «جزئي» حتّى يكمل الجدول؛ الأداء والـTTC يتحسبو كي يكمل برك.
 *
 * دالّات صافية؛ نفس حساب الديفي بالملّيم (lib/calc.ts: سطر عندو sale_rate = الكمّية × السوم).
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

/** سطر الميتري متاع المشروع: الكمّية (null = ناقصة، 0 = ما يلزمش) وسوم البيع (null = ناقص) */
export type BordereauLine = { quantity: number | null; sale_rate: number | null; detail?: string | null }

export type BordereauState = 'ready' | 'qty_missing' | 'price_missing' | 'not_needed'

export type BordereauRow = {
  item: BordereauItem
  quantity: number | null
  sale_rate: number | null
  /** سوم البارام: (اليد + السلعة) × (1 + الهامش) من مكتبة الإدارة؛ null كي البند ما عندوش سوم */
  bareme: number | null
  /** المبلغ دون أداء — للسطر الجاهز برك */
  amount: number
  state: BordereauState
  detail: string | null
}

export type BordereauTotals = {
  /** مجموع السطور الجاهزة دون أداء («جزئي» ما دام الجدول ما كملش) */
  ht: number
  /** الأداء والمجموع بالأداء: كي يكمل الجدول برك */
  vat: number | null
  ttc: number | null
  ready: number
  /** البنود اللي تتحسب (موش «ما يلزمش») */
  counted: number
  qtyMissing: number
  priceMissing: number
  complete: boolean
}

/** سوم البارام للوحدة: نفس سوم البيع اللي كان الديفي يحسبو من المكتبة */
export function baremePrice(item: BordereauItem, marginRate: number): number | null {
  const p = libraryPrices(item)
  if (p.labor_rate === null && p.supply_rate === null) return null
  return saleUnit(p.labor_rate ?? 0, marginRate) + saleUnit(p.supply_rate ?? 0, marginRate)
}

const inputOf = (row: { item: BordereauItem; quantity: number; sale_rate: number }): ItemInput => ({
  work_category_id: row.item.work_category_id,
  labor_quantity: row.quantity,
  labor_rate: null,
  supply_rate: null,
  sale_rate: row.sale_rate,
  equipment_quantity: null,
  equipment_rate: null,
  transport_cost: 0,
  materials: [],
})

export function stateOf(line: BordereauLine | undefined): BordereauState {
  const quantity = line?.quantity ?? null
  if (quantity === null) return 'qty_missing'
  if (quantity === 0) return 'not_needed'
  if (line?.sale_rate === null || line?.sale_rate === undefined) return 'price_missing'
  return 'ready'
}

export function bordereauRows(items: readonly BordereauItem[], lines: ReadonlyMap<string, BordereauLine>, marginRate: number): BordereauRow[] {
  return items.map((item) => {
    const line = lines.get(item.id)
    const state = stateOf(line)
    const quantity = line?.quantity ?? null
    const sale_rate = line?.sale_rate ?? null
    return {
      item,
      quantity,
      sale_rate,
      bareme: baremePrice(item, marginRate),
      amount: state === 'ready' ? itemSaleTotals(inputOf({ item, quantity: quantity as number, sale_rate: sale_rate as number }), {}).total : 0,
      state,
      detail: line?.detail ?? null,
    }
  })
}

export function bordereauTotals(rows: readonly BordereauRow[], vatRate: number): BordereauTotals {
  const ready = rows.filter((r) => r.state === 'ready')
  const counted = rows.filter((r) => r.state !== 'not_needed')
  const qtyMissing = rows.filter((r) => r.state === 'qty_missing').length
  const priceMissing = counted.filter((r) => r.sale_rate === null).length
  const complete = ready.length > 0 && qtyMissing === 0 && priceMissing === 0
  const t = versionTotals(
    ready.map((r) => inputOf({ item: r.item, quantity: r.quantity as number, sale_rate: r.sale_rate as number })),
    { tax_mode: 'HT', vat_rate: vatRate, indirect_rate: 0, reserve_rate: 0, margin_rate: 0 }
  )
  return { ht: t.ht, vat: complete ? t.vat : null, ttc: complete ? t.ttc : null, ready: ready.length, counted: counted.length, qtyMissing, priceMissing, complete }
}

/** أوّل سطر ناقص (لـ«كمّل الناقص») */
export const firstMissing = (rows: readonly BordereauRow[]): BordereauRow | undefined => rows.find((r) => r.state === 'qty_missing' || r.state === 'price_missing')

/**
 * شطر الأشغال (projects.work_scope) كما يتختار من «حضّر الديفي»: نفس مراحل المطلب (lib/price-status.ts scopeFromRequest).
 * مشروع بلا شطر: الشاشة تطلب الاختيار قبل الجدول.
 */
export const SCOPE_CHOICES = {
  gros_oeuvre: ['gros_oeuvre'],
  semi_fini: ['gros_oeuvre', 'second_oeuvre'],
  fini: ['gros_oeuvre', 'second_oeuvre', 'finitions'],
  amenagement: ['second_oeuvre', 'finitions'],
  cloture: ['exterieurs'],
} as const satisfies Record<string, readonly string[]>
export type ScopeChoice = keyof typeof SCOPE_CHOICES
export const isScopeChoice = (v: string): v is ScopeChoice => Object.prototype.hasOwnProperty.call(SCOPE_CHOICES, v)

/** الشطر المختار من أشطر المشروع؛ تركيبة أخرى ولّا فارغ ← null */
export function scopeChoiceOf(scope: readonly string[] | null): ScopeChoice | null {
  if (!scope || scope.length === 0) return null
  const key = [...scope].sort().join('|')
  const hit = (Object.keys(SCOPE_CHOICES) as ScopeChoice[]).find((c) => [...SCOPE_CHOICES[c]].sort().join('|') === key)
  return hit ?? null
}
