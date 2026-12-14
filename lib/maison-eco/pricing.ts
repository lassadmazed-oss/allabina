// «المنزل الاقتصادي السريع» — price and payment plans (agent 2, 13/12 → 14/12). All amounts are HT (hors taxe).
// ONE config array (PLANS): two plans only (owner 14/12), a 30 % advance with the rest as the works progress, or cash.
import { PHASES } from './delivery'
import type { Design, L } from './types'

/** Base price per gross m² (boss, 13/12), hors taxe. */
export const PRICE_PER_M2 = 690

// Owner 14/12: «all this is HT (hors taxe), highlight it everywhere», and LOGISTICS is NOT in the price at all
// (transport and delivery to the site). Every amount here is before tax and without logistics; screens show «HT»
// right after the currency, PRICE_EXCL_TAG next to the main amounts and the note below near the prices.
export const PRICE_TAX_NOTE: L = {
  ar: 'كلّ الأسوام بدون أداءات (HT) وبدون مصاريف اللوجستيك (النقل والتوصيل للشانطي)',
  fr: 'Tous les prix sont hors taxes (HT) et hors frais de logistique (transport et acheminement jusqu’au chantier)',
}
/** Short tag next to the main amounts. */
export const PRICE_EXCL_TAG: L = { ar: 'HT · بلا لوجستيك', fr: 'HT · hors logistique' }
/** The currency as it must be shown after an amount: «د.ت HT» / «DT HT». */
export const CURRENCY_HT: L = { ar: 'د.ت HT', fr: 'DT HT' }
/** Whole dinars with thin-space thousands: «48 300». */
const groupDT = (amount: number) =>
  Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f')
/** «48 300 د.ت HT» / «48 300 DT HT»: whole dinars, thin-space thousands, the HT mark always on. */
export function formatHT(amount: number, locale: 'ar' | 'fr'): string {
  return `${groupDT(amount)} ${CURRENCY_HT[locale]}`
}
/** A range, the unit once: «من 44 000 إلى 56 000 د.ت HT» / «De 44 000 à 56 000 DT HT». */
export function formatRangeHT(low: number, high: number, locale: 'ar' | 'fr'): string {
  return locale === 'ar'
    ? `من ${groupDT(low)} إلى ${formatHT(high, 'ar')}`
    : `De ${groupDT(low)} à ${formatHT(high, 'fr')}`
}

/** Price of a design, before any plan: gross m² × 690, in dinars HT. */
export const priceOf = (design: Pick<Design, 'size'>): number => design.size * PRICE_PER_M2

/**
 * The plans on offer, in display order (owner 14/12: «30% advance, the rest as the works progress, that's the only one
 * we have, and the full cash option»). EXACTLY two. No monthly plan, no instalments, no fee.
 * - kind: 'progress' = advance at signature, the rest paid as the works progress; 'cash' = everything at signature.
 * - upfrontPct: share paid at signature, as a fraction (0.3 = 30 %, 1 = everything).
 * - discountPct: discount on the whole price (cash).
 */
export type PlanKind = 'progress' | 'cash'
export type PlanId = 'avance-30' | 'cash'
export type MePlan = {
  id: PlanId
  kind: PlanKind
  name: L
  upfrontPct: number
  discountPct: number
  badge?: L
  /** @deprecated always 0: there are no monthly plans any more. Kept only until the configurator drops it. */
  months: 0
  /** @deprecated always 0: no plan has a fee any more. Kept only until the configurator drops it. */
  feePct: 0
}

export const PLANS: MePlan[] = [
  {
    id: 'avance-30',
    kind: 'progress',
    name: { ar: '30% تسبقة والباقي حسب تقدّم الأشغال', fr: '30\u00a0% d’avance, le reste selon l’avancement des travaux' },
    upfrontPct: 0.3,
    discountPct: 0,
    months: 0,
    feePct: 0,
  },
  {
    id: 'cash',
    kind: 'cash',
    name: { ar: 'الكلّ كاش', fr: 'Comptant' },
    upfrontPct: 1,
    discountPct: 0.04,
    badge: { ar: 'تربح 4%', fr: '−4\u00a0%' },
    months: 0,
    feePct: 0,
  },
]

/** The plan shown first / pre-selected. */
export const DEFAULT_PLAN_ID: PlanId = 'avance-30'

/** A plan by id; an unknown or old id (moitie-12, tiers-36…) falls back to the default, 'avance-30'. */
export const planById = (id: string | null | undefined): MePlan =>
  PLANS.find((p) => p.id === id) ?? (PLANS.find((p) => p.id === DEFAULT_PLAN_ID) as MePlan)

/** «حسب تقدّم الأشغال / selon l’avancement des travaux». */
export const AS_WORKS_PROGRESS: L = { ar: 'حسب تقدّم الأشغال', fr: 'selon l’avancement des travaux' }

/**
 * A row of the schedule:
 * - 'signature': paid at signature (the 30 % advance, or everything in cash);
 * - 'rest': the remaining 70 %, one amount, paid as the works progress (when = AS_WORKS_PROGRESS);
 * - 'milestone': a build phase the rest follows, by name only (no per-phase share or amount: none is agreed).
 * The milestones end at «الاستلام / Livraison».
 */
export type ScheduleRow =
  | { kind: 'signature'; label: L; amount: number }
  | { kind: 'rest'; label: L; amount: number; when: L }
  | { kind: 'milestone'; label: L }

/** What scheduleOf needs from a plan (any plan object with these fields; kind is read from upfrontPct when absent). */
export type PlanLike = { id: string; kind?: PlanKind; upfrontPct: number; discountPct: number }

export type Schedule = {
  plan: string
  kind: PlanKind
  /** Price before the plan (gross m² × 690 or whatever total was given). */
  base: number
  /** Paid at signature. */
  upfront: number
  /** Paid as the works progress (0 in cash). */
  rest: number
  /** What the client pays in all: upfront + rest, exactly. */
  total: number
  /** Saved with the cash discount (0 otherwise). */
  discount: number
  rows: ScheduleRow[]
  /** @deprecated always 0 (no monthly plans). Kept only until the configurator drops it. */
  months: 0
  /** @deprecated always 0 (no monthly plans). Kept only until the configurator drops it. */
  monthly: 0
  /** @deprecated always 0 (no fees). Kept only until the configurator drops it. */
  fee: 0
}

const pct = (f: number) => Math.round(f * 100)

/**
 * Payment schedule of a design (or of a total in dinars HT) under a plan, rounded to the dinar.
 * total = upfront + rest exactly.
 */
export function scheduleOf(designOrTotal: Pick<Design, 'size'> | number, plan: PlanLike): Schedule {
  const base = Math.round(typeof designOrTotal === 'number' ? designOrTotal : priceOf(designOrTotal))
  const total = Math.round(base * (1 - plan.discountPct))
  const discount = base - total
  const legacy = { months: 0, monthly: 0, fee: 0 } as const
  const kind: PlanKind = plan.kind ?? (plan.upfrontPct >= 1 ? 'cash' : 'progress')
  if (kind === 'cash') {
    return {
      plan: plan.id,
      kind,
      base,
      upfront: total,
      rest: 0,
      total,
      discount,
      rows: [{ kind: 'signature', label: { ar: 'الكلّ عند الإمضاء', fr: 'Tout à la signature' }, amount: total }],
      ...legacy,
    }
  }
  const upfront = Math.round(total * plan.upfrontPct)
  const rest = total - upfront
  const up = pct(plan.upfrontPct)
  const left = 100 - up
  return {
    plan: plan.id,
    kind,
    base,
    upfront,
    rest,
    total,
    discount,
    rows: [
      { kind: 'signature', label: { ar: `التسبقة ${up}% عند الإمضاء`, fr: `Avance de ${up}\u00a0% à la signature` }, amount: upfront },
      { kind: 'rest', label: { ar: `الباقي ${left}%`, fr: `Le reste, ${left}\u00a0%` }, amount: rest, when: AS_WORKS_PROGRESS },
      ...PHASES.map((ph): ScheduleRow => ({ kind: 'milestone', label: ph.name })),
    ],
    ...legacy,
  }
}

/** Shortcut: schedule of a design under a plan id. */
export const scheduleFor = (design: Pick<Design, 'size'>, planId?: string | null): Schedule =>
  scheduleOf(design, planById(planId))
