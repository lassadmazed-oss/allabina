// The ONE door between the screens and the houses (lib/maison-eco/houses.ts) + the pricing. If a name changes there, fix it here.
import { ALL_DAYS, DAYS, HOME_HOUSES, HOUSE_TYPES, HOUSES, PLOTS, formatDays, houseById, houseCost, plotArea, plotOf, type Days, type House, type HouseType, type PlotId } from '@/lib/maison-eco/houses'
import { DEFAULT_PLAN_ID, PLANS, PRICE_PER_M2, planById, scheduleOf, type MePlan, type Schedule } from '@/lib/maison-eco/pricing'
import { poolShellCost, type PoolChoice } from '@/lib/pool/estimate'

export { ALL_DAYS, DAYS, HOME_HOUSES, HOUSE_TYPES, HOUSES, PLANS, PLOTS, PRICE_PER_M2, formatDays, houseById, houseCost, plotArea, plotOf, scheduleOf }
/** One plan since 16/12/2026: «30% تسبقة والباقي حسب تقدّم الأشغال» (the cash −4 % is gone). */
export type PaymentPlan = MePlan
export type { Days, House, HouseType, PlotId, Schedule }

/** The plan of the address: none when absent; an old or unknown id (moitie-12, tiers-36…) → 'avance-30'. */
export const planOf = (id: string | null | undefined): PaymentPlan | undefined => (id ? planById(id) : undefined)

export const defaultPlan = (): PaymentPlan => planById(DEFAULT_PLAN_ID)

/** 30 for «30 %»: the share paid at signature. */
export const pctOf = (plan: PaymentPlan): number => Math.round(plan.upfrontPct * 100)

/** The pool's part of the price: its concrete structure only, 1 250 DT HT per m² of water (Saif 16/12); 0 without. */
export function poolPart(pool: PoolChoice | null): number {
  return pool ? poolShellCost(pool) : 0
}

/** The pool a house shows in its pictures, as the picker's choice (a preset size when it is one), or null. */
export function poolOfHouse(h: Pick<House, 'pool'>): PoolChoice | null {
  if (!h.pool) return null
  const { l, w } = h.pool
  const preset = l === 8 && w === 4 ? '4x8' : l === 6 && w === 3 ? '3x6' : l === 10 && w === 5 ? '5x10' : 'custom'
  return { size: preset, l, w, finish: 'porcelain', heating: false, overflow: false }
}

/**
 * What the client pays for a house (its m² and its annex × 690, + the pool's structure) under the plan: the 30 %
 * advance and the rest, on the sum. A plan discount (none today; the cash −4 % went 16/12) would be on the house only.
 */
export function payOf(house: Pick<House, 'size' | 'annex'>, pool: PoolChoice | null, plan: PaymentPlan): Schedule {
  const own = scheduleOf(houseCost(house), plan)
  const pay = scheduleOf(own.total + poolPart(pool), { ...plan, discountPct: 0 })
  return { ...pay, base: houseCost(house) + poolPart(pool), discount: own.discount }
}

/** The price of a house as its pictures show it (with its pool when it has one), for its card. */
export const shownPrice = (h: House): number => houseCost(h) + poolPart(poolOfHouse(h))

/** Surface of a room on the plan, m² (one decimal). */
export const areaOf = (r: { w: number; h: number }): number => Math.round(r.w * r.h * 10) / 10

/** «48 300»: thin spaces, Latin digits in both languages (as on Tunisian price tags). */
export const money = (n: number): string =>
  Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ')

/** Is it one of our house kinds (for reading ?type= from the address)? */
export const isHouseType = (v: string | null | undefined): v is HouseType => !!v && (HOUSE_TYPES as readonly string[]).includes(v)

/** Is it one of the plot ranges (for reading ?terrain= from the address)? */
export const isPlotId = (v: string | null | undefined): v is PlotId => !!v && PLOTS.some((p) => p.id === v)
