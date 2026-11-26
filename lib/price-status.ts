import { suggestedRate, supplyAsPrice } from '@/lib/work-items'

/**
 * الديفي يطابق الأشغال المطلوبة، والسوم الناقص يوقف الإرسال (26/11/2026).
 *
 * مراجعة صاحب المشروع للكرّاس: «مطلب اختار الأشغال الكبرى فقط، لكن الديفي خرج فيه الـlots الكل.
 * هذي أول حالة نصلحوها» · «كل بند عنده كمية، وحدة، مصدر السعر وتاريخه، وحالته: معتمد / مؤقت /
 * ناقص. إذا بند داخل في العرض مازال ناقص أو مؤقت، يتمنع الإرسال». دوال صافية: القاعدة تعاود نفس
 * الفحص قبل الإرسال (estimate_unconfirmed_lines).
 */

// ───────────────────────────────────────────────── الأشطر

/** أشطر الأشغال: لكلّ لوط شطرو (work_categories.stage_part)، ولكلّ مشروع الأشطر الداخلة فيه */
export const SCOPE_PARTS = ['gros_oeuvre', 'second_oeuvre', 'finitions', 'exterieurs'] as const
export type ScopePart = (typeof SCOPE_PARTS)[number]
export const isScopePart = (v: string): v is ScopePart => (SCOPE_PARTS as readonly string[]).includes(v)

/** مرحلة المحاكي ← الأشطر: كلّ مرحلة تحمل اللي قبلها (نفس STAGE_PARTS في المحاكي) */
const STAGE_SCOPE: Record<string, readonly ScopePart[]> = {
  gros_oeuvre: ['gros_oeuvre'],
  semi_fini: ['gros_oeuvre', 'second_oeuvre'],
  fini: ['gros_oeuvre', 'second_oeuvre', 'finitions'],
}

/**
 * الأشطر من المطلب: السياج «الخارج» وحدو، تهيئة المحلّ بلا أشغال كبرى، والدار حسب المرحلة اللي
 * اختارها. بلا مرحلة (أشغال على البلان) ← null: الفريق يحدّدها في بطاقة المشروع.
 */
export function scopeFromRequest(workKind: string | null, stage: string | null): ScopePart[] | null {
  if (workKind === 'cloture') return ['exterieurs']
  if (workKind === 'amenagement') return ['second_oeuvre', 'finitions']
  const scope = stage ? STAGE_SCOPE[stage] : undefined
  return scope ? [...scope] : null
}

/** الأشطر كما تجي من استمارة ولّا من القاعدة: المعروفة برك، بالترتيب، وبلاها null */
export function cleanScope(values: readonly string[] | null | undefined): ScopePart[] | null {
  if (!values) return null
  const picked = SCOPE_PARTS.filter((p) => values.includes(p))
  return picked.length > 0 ? picked : null
}

/** اللوط داخل في المشروع؟ مشروع ما تحدّدتش أشطرو: الكلّ داخل */
export const inScope = (part: string | null | undefined, scope: readonly string[] | null | undefined): boolean =>
  !scope || scope.length === 0 || (!!part && scope.includes(part))

// ───────────────────────────────────────────────── حالة السوم

export const PRICE_STATUSES = ['confirmed', 'provisional', 'missing', 'none'] as const
export type PriceStatus = (typeof PRICE_STATUSES)[number]
export const isPriceStatus = (v: unknown): v is PriceStatus => typeof v === 'string' && (PRICE_STATUSES as readonly string[]).includes(v)

/** حالة السطر للعرض: أضعف الزوز. «none» في الزوز = ما عندوش سوم إلّا من موادّو ولّا معدّاتو */
export type LineStatus = 'confirmed' | 'provisional' | 'missing'

type LibraryPrice = {
  labor_min: number | null
  labor_max: number | null
  labor_rate: number | null
  supply_min: number | null
  supply_max: number | null
  supply_rate: number | null
  supply_provisional: boolean
}

export type PricedLine = {
  labor_rate: number | null
  supply_rate: number | null
  labor_price_status: PriceStatus
  supply_price_status: PriceStatus
}

/**
 * الأسوام من مكتبة البنود: المعتمد فيها «معتمد»، منتصف المدى «مؤقّت»، والفارغ «ناقص».
 * سوم السلعة اللي جا من الإنترنت (supply_provisional) «مؤقّت» حتّى ولو كان معتمد في المكتبة.
 */
export function libraryPrices(w: LibraryPrice): PricedLine {
  const labor = suggestedRate(w)
  const supply = suggestedRate(supplyAsPrice(w))
  return {
    labor_rate: labor?.rate ?? null,
    supply_rate: supply?.rate ?? null,
    labor_price_status: !labor ? 'missing' : labor.origin === 'retained' ? 'confirmed' : 'provisional',
    supply_price_status: !supply ? 'missing' : supply.origin === 'retained' && !w.supply_provisional ? 'confirmed' : 'provisional',
  }
}

type StatusLine = {
  labor_price_status: string
  supply_price_status: string
  equipment_rate?: number | null
  transport_cost?: number | null
  materials?: readonly unknown[]
}

/** نفس estimate_unconfirmed_lines في القاعدة: مؤقّت، ناقص، ولّا سطر بلا حتّى سوم */
export function lineStatus(line: StatusLine): LineStatus {
  const both = [line.labor_price_status, line.supply_price_status]
  if (both.includes('missing')) return 'missing'
  const priceless =
    line.labor_price_status === 'none' &&
    line.supply_price_status === 'none' &&
    (line.equipment_rate === null || line.equipment_rate === undefined) &&
    !Number(line.transport_cost ?? 0) &&
    (line.materials?.length ?? 0) === 0
  if (priceless) return 'missing'
  if (both.includes('provisional')) return 'provisional'
  return 'confirmed'
}

/** كم سطر يمنع الإرسال، وكم منهم ناقص */
export function unconfirmedCount(lines: readonly StatusLine[]): { provisional: number; missing: number } {
  let provisional = 0
  let missing = 0
  for (const line of lines) {
    const s = lineStatus(line)
    if (s === 'missing') missing++
    else if (s === 'provisional') provisional++
  }
  return { provisional, missing }
}

/**
 * سوم كتبو شخص في سطر: كي يتبدّل (ولّا كان ناقص ولّا ما فماش) يولّي «معتمد» لمن عندو صلاحية
 * اعتماد الأسوام، و«مؤقّت» لغيرو حتّى يراجعو. ما تبدّلش ← حالتو تقعد. فارغ ← «ناقص» إذا كان ناقص
 * من قبل، وإلّا «ما فماش».
 */
export function typedStatus(before: { rate: number | null; status: string }, next: number | null, canConfirm: boolean): PriceStatus {
  if (next === null) return before.status === 'missing' ? 'missing' : 'none'
  const unchanged = before.rate !== null && Math.round(before.rate * 1000) === Math.round(next * 1000)
  if (unchanged && isPriceStatus(before.status) && before.status !== 'none' && before.status !== 'missing') return before.status
  return canConfirm ? 'confirmed' : 'provisional'
}

/** «اعتمد السوم»: المؤقّت يولّي معتمد؛ الناقص يستنّى سوم يتكتب */
export const confirmStatus = (status: string): PriceStatus => (status === 'provisional' ? 'confirmed' : isPriceStatus(status) ? status : 'none')

// ───────────────────────────────────────────────── «حدّث الأسوام»

export type RefreshRow = {
  id: string
  labor_rate: number | null
  supply_rate: number | null
  labor_price_status: string
  supply_price_status: string
}

/** فرق بين سطر وبين المكتبة اليوم: السوم ولّا الحالة */
export function refreshDiff(line: RefreshRow, fresh: PricedLine): boolean {
  const same = (a: number | null, b: number | null) => (a === null ? b === null : b !== null && Math.round(a * 1000) === Math.round(b * 1000))
  return (
    !same(line.labor_rate, fresh.labor_rate) ||
    !same(line.supply_rate, fresh.supply_rate) ||
    line.labor_price_status !== fresh.labor_price_status ||
    line.supply_price_status !== fresh.supply_price_status
  )
}
