// «المنزل الاقتصادي السريع» — delivery time (agent 2, 14/12). Pure, tiny: safe to import anywhere.
// Owner 14/12: «the time BETWEEN 60–90 days, not "in 60"». The semi-finished shell is delivered in a RANGE,
// the same for every design and size. Design.buildDays = the max (phases and timeline run over it).

export const BUILD_RANGE = { min: 60, max: 90 } as const

/** «بين 60 و90 يوم» / «60 à 90 jours»; short: «60–90 يوم» / «60–90 j». */
export function formatBuildRange(locale: 'ar' | 'fr', short = false): string {
  const { min, max } = BUILD_RANGE
  if (short) return locale === 'ar' ? `${min}–${max} يوم` : `${min}–${max} j`
  return locale === 'ar' ? `بين ${min} و${max} يوم` : `${min} à ${max} jours`
}
