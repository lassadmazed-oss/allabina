// «المنزل الاقتصادي السريع» — delivery time (agent 2, 14/12). Pure, tiny: safe to import anywhere.
// Owner 14/12: «the time BETWEEN 60–90 days, not "in 60"». The semi-finished shell is delivered in a RANGE,
// the same for every design and size. Design.buildDays = the max (phases and timeline run over it).
// The build phases live here too: the spec tables (plan/facts.ts) and the payment schedule (pricing.ts) share them.

import type { L } from './types'

export const BUILD_RANGE = { min: 60, max: 90 } as const

/**
 * «بين 60 و90 يوم» / «60 à 90 jours»; short: «60 لـ90 يوم» / «60–90 j». In Arabic never «60–90»: in a right-to-left
 * line the dash range shows as «90–60» (Saif 15/12/2026: «never a flipped number»), a word between them never flips.
 */
export function formatBuildRange(locale: 'ar' | 'fr', short = false): string {
  const { min, max } = BUILD_RANGE
  if (short) return locale === 'ar' ? `${min} لـ${max} يوم` : `${min}–${max} j`
  return locale === 'ar' ? `بين ${min} و${max} يوم` : `${min} à ${max} jours`
}

/** Share of the build time per phase, up to the hand-over (pre-installations before the render, as on site). */
export const PHASES: { share: number; name: L }[] = [
  { share: 0.18, name: { ar: 'المايدة والساس', fr: 'Fondations et soubassement' } },
  { share: 0.32, name: { ar: 'العرص والحيوط', fr: 'Poteaux et murs' } },
  { share: 0.18, name: { ar: 'الصبّة والعزل', fr: 'Plancher et étanchéité' } },
  { share: 0.12, name: { ar: 'التمديدات المسبقة', fr: 'Pré-installations' } },
  { share: 0.15, name: { ar: 'التلبيس', fr: 'Enduits' } },
  { share: 0.05, name: { ar: 'الاستلام', fr: 'Livraison' } },
]

/** Day ranges of the phases: contiguous, from day 1 to buildDays (the max of the delivery range, 90). */
export function phaseDays(buildDays: number = BUILD_RANGE.max): { from: number; to: number }[] {
  let day = 0
  return PHASES.map((p, i) => {
    const from = day + 1
    day = i === PHASES.length - 1 ? buildDays : Math.max(from, Math.round(day + p.share * buildDays))
    return { from, to: day }
  })
}
