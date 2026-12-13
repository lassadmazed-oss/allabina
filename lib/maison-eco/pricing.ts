// «المنزل الاقتصادي السريع» — price and payment plans (agent 2, 13/12).
// ONE config array (PLANS) so the team controls every plan: upfront share, months, fee, discount.
import type { Design, L, PaymentPlan } from './types'

/** Base price per gross m² (boss, 13/12). */
export const PRICE_PER_M2 = 690

/** Price of a design, before any plan: gross m² × 690, in dinars. */
export const priceOf = (design: Pick<Design, 'size'>): number => design.size * PRICE_PER_M2

/**
 * The plans on offer, in display order. Change a number here and every screen follows.
 * - upfrontPct: share paid at signature (1 = everything).
 * - months: instalments after signature (0 = paid in full).
 * - feePct: markup on the financed part only.
 * - discountPct: discount on the whole price (cash).
 */
export const PLANS: PaymentPlan[] = [
  {
    id: 'cash',
    name: { ar: 'الكلّ كاش', fr: 'Comptant' },
    upfrontPct: 1,
    months: 0,
    feePct: 0,
    discountPct: 0.04,
    badge: { ar: 'تربح 4%', fr: '−4 %' },
  },
  {
    id: 'moitie-12',
    name: { ar: 'نصف ونصف', fr: 'Moitié-moitié' },
    upfrontPct: 0.5,
    months: 12,
    feePct: 0,
    discountPct: 0,
    badge: { ar: 'الأكثر طلباً', fr: 'Le plus demandé' },
  },
  {
    id: 'moitie-24',
    name: { ar: 'النصف والباقي على 24 شهر', fr: '50 % + 24 mois' },
    upfrontPct: 0.5,
    months: 24,
    feePct: 0.03,
    discountPct: 0,
  },
  {
    id: 'tiers-36',
    name: { ar: '30% والباقي على 36 شهر', fr: '30 % + 36 mois' },
    upfrontPct: 0.3,
    months: 36,
    feePct: 0.06,
    discountPct: 0,
  },
]

/** The plan shown first / pre-selected. */
export const DEFAULT_PLAN_ID = 'moitie-12'

export const planById = (id: string | null | undefined): PaymentPlan =>
  PLANS.find((p) => p.id === id) ?? PLANS.find((p) => p.id === DEFAULT_PLAN_ID) ?? PLANS[0]

export type ScheduleRow = {
  /** 0 = at signature, 1..months = month n. */
  n: number
  label: L
  amount: number
}

export type Schedule = {
  /** Price before the plan (gross m² × 690 or whatever total was given). */
  base: number
  /** Paid at signature. */
  upfront: number
  /** Each instalment (0 when paid in full). */
  monthly: number
  months: number
  /** What the client pays in all: upfront + monthly × months, exactly. */
  total: number
  /** Saved with the cash discount (0 otherwise). */
  discount: number
  /** Added by the plan's fee (0 when none). */
  fee: number
  rows: ScheduleRow[]
}

/**
 * Payment schedule of a total under a plan, rounded to the dinar.
 * total = upfront + monthly × months holds exactly (rounding goes into the fee, never the client's surprise).
 */
export function scheduleOf(total: number, plan: PaymentPlan): Schedule {
  const base = Math.round(total)
  const discounted = Math.round(base * (1 - plan.discountPct))
  const discount = base - discounted
  if (plan.months <= 0 || plan.upfrontPct >= 1) {
    return {
      base,
      upfront: discounted,
      monthly: 0,
      months: 0,
      total: discounted,
      discount,
      fee: 0,
      rows: [{ n: 0, label: { ar: 'عند الإمضاء', fr: 'À la signature' }, amount: discounted }],
    }
  }
  const upfront = Math.round(discounted * plan.upfrontPct)
  const financed = (discounted - upfront) * (1 + plan.feePct)
  const monthly = Math.round(financed / plan.months)
  const grand = upfront + monthly * plan.months
  const rows: ScheduleRow[] = [{ n: 0, label: { ar: 'عند الإمضاء', fr: 'À la signature' }, amount: upfront }]
  for (let n = 1; n <= plan.months; n++) {
    rows.push({ n, label: { ar: `الشهر ${n}`, fr: `Mois ${n}` }, amount: monthly })
  }
  return {
    base,
    upfront,
    monthly,
    months: plan.months,
    total: grand,
    discount,
    fee: grand - discounted,
    rows,
  }
}

/** Shortcut: schedule of a design under a plan id. */
export const scheduleFor = (design: Pick<Design, 'size'>, planId?: string | null): Schedule =>
  scheduleOf(priceOf(design), planById(planId))
