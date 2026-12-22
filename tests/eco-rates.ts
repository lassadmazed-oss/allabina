import { HASIBA_DEFAULTS } from '@/lib/hasiba'
import { ecoRates } from '@/lib/maison-eco/rates'

/** «دار صحيحة»: the prices per m² with the calculator's own rates and the block +5 % (Saif 22/12/2026) */
export const ECO_RATES = ecoRates(HASIBA_DEFAULTS, 19, -5)
