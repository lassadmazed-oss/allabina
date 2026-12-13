// The ONE door between the screens (agent 1) and agent 2's catalogue + pricing. If a name changes there, fix it here.
import { DESIGNS, designsForSize } from '@/lib/maison-eco/catalog'
import { DEFAULT_PLAN_ID, PLANS, PRICE_PER_M2, priceOf, scheduleOf, type Schedule } from '@/lib/maison-eco/pricing'
import { SIZES, type Design, type PaymentPlan, type Size } from '@/lib/maison-eco/types'

export { DESIGNS, PLANS, PRICE_PER_M2, priceOf, scheduleOf, SIZES }
export type { Design, PaymentPlan, Schedule, Size }

export const designsOf = (size: Size): Design[] => designsForSize(size)

export const designById = (id: string | null | undefined): Design | undefined =>
  id ? DESIGNS.find((d) => d.id === id) : undefined

export const planOf = (id: string | null | undefined): PaymentPlan | undefined =>
  id ? PLANS.find((p) => p.id === id) : undefined

export const defaultPlan = (): PaymentPlan => planOf(DEFAULT_PLAN_ID) ?? PLANS[0]

export const sizeOf = (v: string | null | undefined): Size | undefined => {
  const n = Number(v)
  return (SIZES as readonly number[]).includes(n) ? (n as Size) : undefined
}

/** «من …»: the cheapest design of a size (690 × m² when the catalogue has none yet). */
export const priceFrom = (size: Size): number => {
  const list = designsForSize(size)
  return list.length ? Math.min(...list.map((d) => priceOf(d))) : size * PRICE_PER_M2
}

/** The fastest promise of a size, in days. */
export const daysFrom = (size: Size): number => {
  const list = designsForSize(size)
  return list.length ? Math.min(...list.map((d) => d.buildDays)) : 60
}

/** Most common bedroom count of a size (for «S+N» on the size cards). */
export const bedsOf = (size: Size): number => {
  const list = designsForSize(size)
  if (!list.length) return size <= 70 ? 2 : size <= 110 ? 3 : 4
  const count = new Map<number, number>()
  for (const d of list) count.set(d.bedrooms, (count.get(d.bedrooms) ?? 0) + 1)
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0]
}

/** Surface of a room on the plan, m² (one decimal). */
export const areaOf = (r: { w: number; h: number }): number => Math.round(r.w * r.h * 10) / 10

/** «48 300»: thin spaces, Latin digits in both languages (as on Tunisian price tags). */
export const money = (n: number): string =>
  Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
