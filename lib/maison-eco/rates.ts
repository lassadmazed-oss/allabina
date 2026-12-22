// «المنزل الاقتصادي السريع»: the price per m² (Saif 22/12/2026: «البلوك ما عادش 690 دينار، البلوك ولا اغلى ب5% بالطريقه
// العاديه … نحيه 690 دينار»). No fixed number any more: the ordinary semi-finished price of the calculator (admin rates,
// hasiba_settings) with the block's difference on the gros œuvre (construction_methods, +5 %). Change a rate in the admin
// and every house follows. Pure: the same numbers in the browser and on the server.
import { computeHasiba, type HasibaParams } from '@/lib/hasiba'

/** DT HT per built m², by number of levels (ground floor, one floor, two floors and more). */
export type EcoRates = Readonly<Record<1 | 2 | 3, number>>

/** The block's rate when the methods cannot be read: 5 % dearer on the gros œuvre (a negative discount). */
export const BLOC_RATE = -5

/**
 * The same house the page describes (plan/facts.ts INCLUDED): blocks, strip footings, ready-mix concrete, standard
 * pre-installations and the roof's waterproofing; no shutters, no air conditioning, no solar, no finishes. Priced in the
 * default region, whole dinars per m².
 */
export function ecoRates(params: HasibaParams, vat: number, blocRate: number = BLOC_RATE): EcoRates {
  const at = (floors: 1 | 2 | 3): number => {
    const { ht } = computeHasiba(
      { ...params.defaults, walls: 'blocs', foundation: 'semelles', sanitary: 'std', bpe: true, etanch: true, somfy: false, clim: false, solar: false, area: 1000, floors, wilaya: '' },
      params,
      vat,
      blocRate
    )
    return Math.round((ht.p1 + ht.p2) / 1000)
  }
  return { 1: at(1), 2: at(2), 3: at(3) }
}

/** The lowest price per m², for «ابتداءً من». */
export const lowestRate = (r: EcoRates): number => Math.min(r[1], r[2], r[3])

/** What the screens need: the prices per m², the VAT, and the instalment settings. */
export type EcoPricing = { rates: EcoRates; vat: number }
