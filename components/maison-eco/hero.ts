import { FACILITE_TEXTS } from '@/lib/i18n/facilite'
import { cashTtc, facilitePlan, faciliteToParam, fullCash, type FaciliteSettings } from '@/lib/facilite'
import { houseById, houseCost } from '@/lib/maison-eco/houses'
import type { EcoRates } from '@/lib/maison-eco/rates'
import { money } from './ui/data'
import { TEXTS, type MeLocale } from './ui/texts'

/** the house of the hero's pictures, and of its instalment example */
export const HERO_HOUSE = '100-medina'

/**
 * The top of the fast house, on its page and on the home page (Saif 22/12/2026: «ابني دارك بالتقسيط تدفع 30 ولا 40%»):
 * the instalments are the title, with the admin's own first two down payments, over 18 months and with nothing added. The
 * example is worked out on the 100 m² house at the second one when there is one (from 24/12/2026 only 30 %) over the longest time: the same sum as its popup,
 * and it names the price, cash and by instalments (law 98-39, art. 12). Instalments off in the admin → the
 * name and the speed again.
 */
export function ecoHero(locale: MeLocale, { rates, vat, facilite }: { rates: EcoRates; vat: number; facilite: FaciliteSettings }) {
  const t = TEXTS[locale]
  const ft = FACILITE_TEXTS[locale]
  // `house`: the name and the speed. The home page keeps them, since «بالتقسيط» has its own section above (22/12/2026)
  const named = { a: t.heroTitleA, b: t.heroTitleB, lead: t.heroLead }
  const plain = { ...named, house: named, example: null }
  const house = houseById(HERO_HOUSE)
  if (!facilite.enabled || !house) return plain
  const choice = { down: facilite.downs[1] ?? facilite.downs[0], months: Math.max(...facilite.months) }
  const plan = facilitePlan(Math.round(cashTtc(houseCost(house, rates), 'ht', vat)), choice, facilite.yearlyRate)
  if (!plan) return plain
  const full = fullCash(plan.cash, facilite)
  return {
    a: ft.heroA,
    b: ft.heroB,
    house: named,
    lead: ft.heroLead(facilite.downs.slice(0, 2), Math.min(...facilite.months), Math.max(...facilite.months), plan.extra === 0),
    example: { monthly: plan.monthly, line: ft.heroExample({ size: house.size, ...choice, cash: money(plan.cash), total: money(plan.total), free: plan.extra === 0, full: full === null ? null : money(full), off: facilite.cashOff }), fac: faciliteToParam(choice), query: `d=${HERO_HOUSE}&fac=${faciliteToParam(choice)}&step=plan` },
  }
}
