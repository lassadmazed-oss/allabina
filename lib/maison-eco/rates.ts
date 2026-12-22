// «دار صحيحة»: the price per m² (Saif 22/12/2026: «100 مترو بالاوردينير 91,000 تتكلف في السمي فيني، اما بالبلوك 91,000
// بليس 5% معناها 95,550»). No fixed number (690 is gone): the ordinary semi-finished price per m² of the calculator, the very
// one it shows for the same house (admin rates and choices, hasiba_settings), plus the block's difference on all of it
// (construction_methods, +5 %). Change a rate in the admin and every house follows. Pure: same numbers in the browser and on the server.
import { methodShare } from '@/lib/construction'
import { computeHasiba, type HasibaParams } from '@/lib/hasiba'

/** DT HT per built m², by number of levels (ground floor, one floor, two floors and more). */
export type EcoRates = Readonly<Record<1 | 2 | 3, number>>

/** The block's rate when the methods cannot be read: 5 % dearer on the semi-finished house (a negative discount). */
export const BLOC_RATE = -5

/**
 * The calculator's default choices and region, so that 100 m² costs here what the calculator says for an ordinary house,
 * plus the block. The ordinary price is in whole dinars per m² (910), then the block's 5 % to the millime (955,500).
 * No solar: a fixed amount per house, not a price per m².
 */
export function ecoRates(params: HasibaParams, vat: number, blocRate: number = BLOC_RATE): EcoRates {
  const at = (floors: 1 | 2 | 3): number => {
    const { ht } = computeHasiba({ ...params.defaults, walls: 'blocs', solar: false, area: 1000, floors, wilaya: '' }, params, vat)
    const ordinary = Math.round((ht.p1 + ht.p2) / 1000)
    return Math.round(ordinary * methodShare(blocRate) * 10) / 1000
  }
  return { 1: at(1), 2: at(2), 3: at(3) }
}

/** «955,5»: the price per m² as it is written, the decimals only when there are some. */
export const rateText = (n: number): string => String(Math.round(n * 1000) / 1000).replace('.', ',')

/** The lowest price per m², for «ابتداءً من». */
export const lowestRate = (r: EcoRates): number => Math.min(r[1], r[2], r[3])

/** The same house built the ordinary way (brick): the calculator's own price, without the block's difference. */
export const ordinaryRates = (params: HasibaParams, vat: number): EcoRates => ecoRates(params, vat, 0)

/** What the screens need: the prices per m² (block, and ordinary), the VAT, and the instalment settings. */
export type EcoPricing = { rates: EcoRates; ordinary: EcoRates; vat: number }
