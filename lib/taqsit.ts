import { cashTtc, facilitePlan, faciliteToParam, firstChoice, fullCash, offerLeft, type FacilitePlan, type FaciliteSettings } from '@/lib/facilite'
import { OFFER_BLOC } from '@/lib/ds/offer'
import { HASIBA_KEYS } from '@/lib/hasiba'
import type { Locale } from '@/lib/i18n'
import { FACILITE_TEXTS } from '@/lib/i18n/facilite'
import { TAQSIT_TEXTS } from '@/lib/i18n/taqsit'
import { houseById, houseCost } from '@/lib/maison-eco/houses'
import type { EcoPricing } from '@/lib/maison-eco/rates'

/**
 * «ابني دارك بالتقسيط»: أهمّ حاجة في المنصّة (سيف 22/12/2026: «أكثر حاجة باش نركزوا عليها في البلاتفورم هذيا هي تبني
 * بالتقسيط … في الطريقة الأوردينير ولا في البلوك»). نفس المثال في الصفحة الأولى وفي /taqsit: دار 100 م² نصف جاهزة،
 * بالطريقتين، وبكلّ دفعة أولى تعرضها الإدارة. الأرقام من نفس المحرّك (lib/facilite.ts) ونفس أسوام الحاسبة.
 */
/** الوعد في الواجهة: «ابني دارك بالتقسيط: تدفع 30 % ولّا 40 % في الأوّل، والباقي على 18 شهر، بلا زيادة.» */
export function heroTaqsit(locale: Locale, facilite: FaciliteSettings): { chip: string; title: string; line: string } {
  const t = TAQSIT_TEXTS[locale]
  const { months } = firstChoice(facilite)
  return {
    chip: offerLeft(facilite) > 0 ? t.offer(facilite.offer.total) : t.chip,
    title: t.hero,
    line: FACILITE_TEXTS[locale].promise(facilite.downs.slice(0, 2), months, months, facilite.yearlyRate === 0).replace(/^V/, 'v'),
  }
}

export type TaqsitWay = 'traditionnel' | 'bloc'

/** الدار متاع المثال: 100 م²، نفسها اللي في رأس «دار صحيحة» */
const EXAMPLE = '100-medina'

export type TaqsitCard = {
  way: TaqsitWay
  size: number
  /** السوم العادي، وهو مجموع الأقساط، TTC بالدينار */
  cash: number
  /** كي يخلّص الكلّ كاش: السوم ناقص التنقيص؛ null = بلا تنقيص */
  full: number | null
  plans: FacilitePlan[]
  /** الحساب متاع داركم: المحاكي للزوز؛ البلوك بعرض «دار صحيحة» (lib/ds/offer.ts)، من السؤال 1 */
  href: string
}

export function taqsitCards({ rates, ordinary, vat, facilite }: EcoPricing & { facilite: FaciliteSettings }): TaqsitCard[] {
  const house = houseById(EXAMPLE)
  if (!facilite.enabled || !house) return []
  const first = firstChoice(facilite)
  const fac = faciliteToParam(first)
  const card = (way: TaqsitWay): TaqsitCard => {
    const cash = Math.round(cashTtc(houseCost(house, way === 'bloc' ? rates : ordinary), 'ht', vat))
    const plans = facilite.downs
      .slice(0, 2)
      .map((down) => facilitePlan(cash, { down, months: first.months }, facilite.yearlyRate))
      .filter((p): p is FacilitePlan => !!p)
    const sim = new URLSearchParams({ kind: 'construction', type: 'maison', area: String(house.size), floors: '1', stage: 'semi_fini', method: 'traditionnel', [HASIBA_KEYS.walls]: 'briques', h_fac: fac, edit: '1' })
    return { way, size: house.size, cash, full: fullCash(cash, facilite), plans, href: way === 'bloc' ? OFFER_BLOC : `/simulateur?${sim.toString()}#main` }
  }
  return [card('traditionnel'), card('bloc')].filter((c) => c.plans.length > 0)
}
