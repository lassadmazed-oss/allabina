/**
 * مكتبة البنود (§5.3) — بنود الأشغال الجاهزة وأسعار يدها العاملة.
 *
 * مصدرها قائمة صاحب المشروع: لكلّ بند مدى السوق (أدنى – أقصى) لليد
 * العاملة وحدها. «السعر المعتمَد» تكتبه الإدارة؛ وما دام فارغاً يُقترح
 * منتصف المدى — ويُعرض المدى دائماً بجانبه، حتّى لا يُحسب الاقتراح قراراً.
 */

export const WORK_ITEM_UNITS = ['m2', 'm3', 'ml', 'u', 'forfait', 'jour', 'heure'] as const
export type WorkItemUnit = (typeof WORK_ITEM_UNITS)[number]
export const isWorkItemUnit = (v: string): v is WorkItemUnit => (WORK_ITEM_UNITS as readonly string[]).includes(v)

export const WORK_ITEM_CODE = /^[A-Za-z0-9]+([.-][A-Za-z0-9]+)*$/

export type WorkItemPrice = { labor_min: number | null; labor_max: number | null; labor_rate: number | null }

/** منتصف المدى، بالملّيم؛ null إن لم يُكتب المدى كاملاً */
export function midRange(item: Pick<WorkItemPrice, 'labor_min' | 'labor_max'>): number | null {
  if (item.labor_min === null || item.labor_max === null) return null
  return Math.round((Number(item.labor_min) + Number(item.labor_max)) * 500) / 1000
}

/** السعر الذي يدخل الديفي: المعتمَد إن كُتب، وإلّا منتصف المدى */
export function suggestedRate(item: WorkItemPrice): { rate: number; origin: 'retained' | 'mid' } | null {
  if (item.labor_rate !== null) return { rate: Number(item.labor_rate), origin: 'retained' }
  const mid = midRange(item)
  return mid === null ? null : { rate: mid, origin: 'mid' }
}

/** السلعة في المكتبة بنفس القواعد: مدى ومعتمد، وما دام المعتمد فارغاً يُقترح منتصف المدى */
export type WorkItemSupply = { supply_min: number | null; supply_max: number | null; supply_rate: number | null }
export const supplyAsPrice = (item: WorkItemSupply): WorkItemPrice => ({ labor_min: item.supply_min, labor_max: item.supply_max, labor_rate: item.supply_rate })

/** المدى متناسق؟ الأدنى ≤ الأقصى، والمعتمَد — إن كُتب — موجب */
export function validPrice(item: WorkItemPrice): boolean {
  const ok = (n: number | null) => n === null || (Number.isFinite(n) && n >= 0)
  if (!ok(item.labor_min) || !ok(item.labor_max) || !ok(item.labor_rate)) return false
  return item.labor_min === null || item.labor_max === null || item.labor_max >= item.labor_min
}
