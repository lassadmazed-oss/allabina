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
export type BordereauLine = { quantity: number | null; sale_rate: number | null; detail?: string | null; source?: string | null }

/**
 * من وين جات الكمّية (30/11/2026، سيف: «علامة بلان / نسبة على كلّ سطر»): من metre_lines.source.
 * مقيسة ولّا مقروءة من البلان ولّا من مكتب الدراسات = «بلان»؛ تقدير (نسب الديفي التقديري) = «نسبة»؛ افتراض = «افتراض».
 * سطر بلا كمّية ما عندوش علامة.
 */
export type QuantityOrigin = 'plan' | 'ratio' | 'hypothesis'
export const QUANTITY_ORIGINS = ['plan', 'ratio', 'hypothesis'] as const
export function originOf(source: string | null | undefined, quantity: number | null): QuantityOrigin | null {
  if (quantity === null) return null
  if (source === 'mesure' || source === 'lu' || source === 'bet') return 'plan'
  if (source === 'hypothese') return 'hypothesis'
  return 'ratio'
}

/** كم سطر من البلان، كم بالنسبة، كم افتراض (البنود اللي تتحسب برك) */
export function originCounts(rows: readonly { origin: QuantityOrigin | null; state: BordereauState }[]): Record<QuantityOrigin, number> {
  const out: Record<QuantityOrigin, number> = { plan: 0, ratio: 0, hypothesis: 0 }
  for (const r of rows) if (r.origin && r.state !== 'not_needed') out[r.origin]++
  return out
}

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
  /** من وين جات الكمّية — للفريق برك، ما يبانش للحريف */
  origin: QuantityOrigin | null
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

/**
 * نسبة الأداء الافتراضية: كي إعداد الإدارة غايب برك. النسبة الحقيقية في estimate_settings.vat_rate وتتبدّل من الإدارة
 * (30/11/2026، «كلّ شيء باراميترابل»)؛ كلّ إصدار ياخذها كي يتعمل ويحفظها (estimate_versions.vat_rate).
 */
export const DEVIS_VAT_RATE = 19

/** نسبة أداء مقبولة: بين 0 و100 */
export const isVatRate = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100

/** سوم البارام للوحدة: نفس سوم البيع اللي كان الديفي يحسبو من المكتبة */
export function baremePrice(item: BordereauItem, marginRate: number): number | null {
  const p = libraryPrices(item)
  if (p.labor_rate === null && p.supply_rate === null) return null
  return saleUnit(p.labor_rate ?? 0, marginRate) + saleUnit(p.supply_rate ?? 0, marginRate)
}

/** سطر بسوم بيع (نفس سطر الديفي): المبلغ = الكمّية × السوم */
const saleInput = (work_category_id: string, quantity: number, sale_rate: number): ItemInput => ({
  work_category_id,
  labor_quantity: quantity,
  labor_rate: null,
  supply_rate: null,
  sale_rate,
  equipment_quantity: null,
  equipment_rate: null,
  transport_cost: 0,
  materials: [],
})
const inputOf = (row: { item: BordereauItem; quantity: number; sale_rate: number }): ItemInput => saleInput(row.item.work_category_id, row.quantity, row.sale_rate)

export function stateOf(line: BordereauLine | undefined): BordereauState {
  const quantity = line?.quantity ?? null
  if (quantity === null) return 'qty_missing'
  if (quantity === 0) return 'not_needed'
  if (line?.sale_rate === null || line?.sale_rate === undefined) return 'price_missing'
  return 'ready'
}

/** سوم البارام لبند سلعتو جاية من قطعة اختارها الحريف (جليز، دهن…): اليد برك — السلعة في سطر القطعة */
export function laborBaremePrice(item: BordereauItem, marginRate: number): number | null {
  const p = libraryPrices(item)
  return p.labor_rate === null ? null : saleUnit(p.labor_rate, marginRate)
}

export function bordereauRows(
  items: readonly BordereauItem[],
  lines: ReadonlyMap<string, BordereauLine>,
  marginRate: number,
  /** بنود سلعتها في التشطيبات (قطع الحريف): البارام فيها اليد برك */
  laborOnly: ReadonlySet<string> = new Set()
): BordereauRow[] {
  return items.map((item) => {
    const line = lines.get(item.id)
    const state = stateOf(line)
    const quantity = line?.quantity ?? null
    const sale_rate = line?.sale_rate ?? null
    return {
      item,
      quantity,
      sale_rate,
      bareme: laborOnly.has(item.id) ? laborBaremePrice(item, marginRate) : baremePrice(item, marginRate),
      amount: state === 'ready' ? itemSaleTotals(inputOf({ item, quantity: quantity as number, sale_rate: sale_rate as number }), {}).total : 0,
      state,
      detail: line?.detail ?? null,
      origin: originOf(line?.source, quantity),
    }
  })
}

export function bordereauTotals(rows: readonly BordereauRow[], vatRate: number, picks: readonly PickRow[] = []): BordereauTotals {
  const all: { state: BordereauState; quantity: number | null; sale_rate: number | null; work_category_id: string }[] = [
    ...rows.map((r) => ({ state: r.state, quantity: r.quantity, sale_rate: r.sale_rate, work_category_id: r.item.work_category_id })),
    ...picks.map((p) => ({ state: p.state, quantity: p.quantity, sale_rate: p.sale_rate, work_category_id: '' })),
  ]
  const ready = all.filter((r) => r.state === 'ready')
  const counted = all.filter((r) => r.state !== 'not_needed')
  const qtyMissing = all.filter((r) => r.state === 'qty_missing').length
  const priceMissing = counted.filter((r) => r.sale_rate === null).length
  const complete = ready.length > 0 && qtyMissing === 0 && priceMissing === 0
  const t = versionTotals(
    ready.map((r) => saleInput(r.work_category_id, r.quantity as number, r.sale_rate as number)),
    { tax_mode: 'HT', vat_rate: vatRate, indirect_rate: 0, reserve_rate: 0, margin_rate: 0 }
  )
  return { ht: t.ht, vat: complete ? t.vat : null, ttc: complete ? t.ttc : null, ready: ready.length, counted: counted.length, qtyMissing, priceMissing, complete }
}

/**
 * التشطيبات في نفس الجدول (29/11/2026، صاحب المشروع: «وقت اللي نحل التشطيبات نلقى فيها شنو اختار … كل سوم قابل للتعديل»):
 * كلّ قطعة اختارها الحريف في «مشروعي» سطر. الكمّية تبدا من كمّيتو — ولّا من الميتري كي القطعة وحدها بالمتر المربّع
 * وبندها مقيس — وسوم البيع من الكاتالوج بهامش الاختيارات. اللي يتبدّل يتسجّل للمشروع هذا وحدو (metre_choices).
 */
export type PickInput = {
  article_id: string
  ref: string
  name: string
  company_name: string
  category_code: string
  quantity_mode: 'area' | 'count' | 'fixed'
  price: number
  quantity: number
}
export type PickOverride = { quantity: number | null; sale_rate: number | null }
export const PICK_UNIT = { area: 'm2', count: 'u', fixed: 'forfait' } as const
export type PickRow = {
  pick: PickInput
  unit: (typeof PICK_UNIT)[keyof typeof PICK_UNIT]
  quantity: number
  sale_rate: number
  /** كيما اختارها الحريف، قبل أيّ تبديل */
  defaults: { quantity: number; sale_rate: number }
  edited: { quantity: boolean; sale_rate: boolean }
  amount: number
  state: BordereauState
}

export function pickRows(
  picks: readonly PickInput[],
  overrides: ReadonlyMap<string, PickOverride>,
  choiceMarginRate: number,
  /** كمّية الميتري لبند الصنف (الصنف ← كمّية بندو المقيسة) */
  measuredByCategory: ReadonlyMap<string, number> = new Map()
): PickRow[] {
  const perCategory = new Map<string, number>()
  for (const p of picks) perCategory.set(p.category_code, (perCategory.get(p.category_code) ?? 0) + 1)
  return picks.map((pick) => {
    const measured = measuredByCategory.get(pick.category_code)
    const byArea = pick.quantity_mode === 'area' && perCategory.get(pick.category_code) === 1 && measured !== undefined && measured > 0
    const defaults = { quantity: byArea ? (measured as number) : Math.round(pick.quantity * 1000) / 1000, sale_rate: saleUnit(pick.price, choiceMarginRate) }
    const o = overrides.get(pick.article_id)
    const quantity = o?.quantity ?? defaults.quantity
    const sale_rate = o?.sale_rate ?? defaults.sale_rate
    const state: BordereauState = quantity === 0 ? 'not_needed' : 'ready'
    return {
      pick,
      unit: PICK_UNIT[pick.quantity_mode],
      quantity,
      sale_rate,
      defaults,
      edited: { quantity: o?.quantity !== null && o?.quantity !== undefined, sale_rate: o?.sale_rate !== null && o?.sale_rate !== undefined },
      amount: state === 'ready' ? itemSaleTotals(saleInput('', quantity, sale_rate), {}).total : 0,
      state,
    }
  })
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
