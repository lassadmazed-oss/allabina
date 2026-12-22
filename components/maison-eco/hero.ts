import { FACILITE_TEXTS } from '@/lib/i18n/facilite'
import { cashTtc, facilitePlan, faciliteToParam, type FaciliteSettings } from '@/lib/facilite'
import { houseById, houseCost } from '@/lib/maison-eco/houses'
import type { EcoRates } from '@/lib/maison-eco/rates'
import { TEXTS, type MeLocale } from './ui/texts'

/** the house of the hero's pictures, and of its instalment example */
export const HERO_HOUSE = '100-medina'

/**
 * The top of the fast house, on its page and on the home page (Saif 22/12/2026: «ابني دارك بالتقسيط تدفع 30 ولا 40%»):
 * the instalments are the title, with the admin's own first two down payments. The example is worked out on the 100 m²
 * house at the second one (40 %) over the longest time: the same sum as its popup. Instalments off in the admin → the
 * name and the speed again.
 */
export function ecoHero(locale: MeLocale, { rates, vat, facilite }: { rates: EcoRates; vat: number; facilite: FaciliteSettings }) {
  const t = TEXTS[locale]
  const ft = FACILITE_TEXTS[locale]
  const plain = { a: t.heroTitleA, b: t.heroTitleB, lead: t.heroLead, example: null }
  const house = houseById(HERO_HOUSE)
  if (!facilite.enabled || !house) return plain
  const choice = { down: facilite.downs[1] ?? facilite.downs[0], years: Math.max(...facilite.years) }
  const plan = facilitePlan(Math.round(cashTtc(houseCost(house, rates), 'ht', vat)), choice, facilite.yearlyRate)
  if (!plan) return plain
  return {
    a: ft.heroA,
    b: ft.heroB,
    lead: ft.heroLead(facilite.downs.slice(0, 2), Math.min(...facilite.years), Math.max(...facilite.years)),
    example: { monthly: plan.monthly, line: ft.heroExample(house.size, choice.down, choice.years), fac: faciliteToParam(choice), query: `d=${HERO_HOUSE}&fac=${faciliteToParam(choice)}&step=plan` },
  }
}
