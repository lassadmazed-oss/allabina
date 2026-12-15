// The ONE door between the screens (agent 1) and agent 2's catalogue + pricing. If a name changes there, fix it here.
import { DESIGNS, designsForSize } from '@/lib/maison-eco/catalog'
import { DEFAULT_PLAN_ID, PLANS, PRICE_PER_M2, planById, priceOf, scheduleOf, type MePlan, type Schedule } from '@/lib/maison-eco/pricing'
import { SIZES, type Design, type Size } from '@/lib/maison-eco/types'
import { poolEstimate, type PoolChoice } from '@/lib/pool/estimate'

export { DESIGNS, PLANS, PRICE_PER_M2, priceOf, scheduleOf, SIZES }
/** Owner 14/12: 2 plans only, «30% تسبقة والباقي حسب تقدّم الأشغال» (default) and «الكلّ كاش». */
export type PaymentPlan = MePlan
export type { Design, Schedule, Size }

export const designsOf = (size: Size): Design[] => designsForSize(size)

export const designById = (id: string | null | undefined): Design | undefined =>
  id ? DESIGNS.find((d) => d.id === id) : undefined

/** The plan of the address: none when absent; an old or unknown id (moitie-12, tiers-36…) → 'avance-30'. */
export const planOf = (id: string | null | undefined): PaymentPlan | undefined => (id ? planById(id) : undefined)

export const defaultPlan = (): PaymentPlan => planById(DEFAULT_PLAN_ID)

/** 30 for «30 %»: the share paid at signature. */
export const pctOf = (plan: PaymentPlan): number => Math.round(plan.upfrontPct * 100)

/** The pool's part of the price: the midpoint of its estimate range (owner 14/12); 0 without a pool. */
export function poolPart(pool: PoolChoice | null): number {
  if (!pool) return 0
  const e = poolEstimate(pool)
  return Math.round((e.low + e.high) / 2)
}

/**
 * What the client pays for a design (+ the pool) under a plan. The plan's discount (cash −4 %) is on the HOUSE only:
 * the pool is an estimate, not a fixed price (manager 14/12). The 30 % advance / the rest are on the sum.
 * base = house + pool before discount; discount = the house's saving.
 */
export function payOf(design: Design, pool: PoolChoice | null, plan: PaymentPlan): Schedule {
  const house = scheduleOf(priceOf(design), plan)
  const pay = scheduleOf(house.total + poolPart(pool), { ...plan, discountPct: 0 })
  return { ...pay, base: priceOf(design) + poolPart(pool), discount: house.discount }
}

export const sizeOf = (v: string | null | undefined): Size | undefined => {
  const n = Number(v)
  return (SIZES as readonly number[]).includes(n) ? (n as Size) : undefined
}

/** «من …»: the cheapest design of a size (690 × m² when the catalogue has none yet). */
export const priceFrom = (size: Size): number => {
  const list = designsForSize(size)
  return list.length ? Math.min(...list.map((d) => priceOf(d))) : size * PRICE_PER_M2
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

/** The houses on the home page (HomeMaisonEco): four sizes, four looks, one with a floor; a tap opens it here (?d=). */
export const HOME_HOUSES = ['100-medina', '120-djerba', '85-cube', '200-duplex'] as const
