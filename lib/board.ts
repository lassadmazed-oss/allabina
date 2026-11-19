import { lineAmount, sumAmounts, type QuantityMode } from '@/lib/choices'
import { simulate, type HousingType, type SimRates } from '@/lib/simulator'

/**
 * «مشروعي» — حساب لوحة الحريف (المرحلة 3 من وجهة صاحب المشروع، 18/11/2026).
 *
 * «الجيني سيفيل ما عندو ما يختار … أمّا مش يختار اللون، الديزاين، الديكور» ·
 * «يشوف السوم ويختار، ويتزادلو ويشوف الأثر على المجموع».
 *
 *   ما لا اختيار فيه  =  الأشغال الكبرى + الثانوية (أسعار المحاكي للمتر، شاملة اليد العاملة)
 *   اختياراته         =  ثمن كلّ قطعة × كمّيتها (أثمان الكاتالوج، دون أداءات)
 *   تقدير داره        =  الأوّل + الثاني
 *
 * التشطيبات لا تُحسب مرّتين: سعر «التشطيبات» القياسي في المحاكي لا يدخل هنا — يُعرض
 * بجانب المجموع للمقارنة فقط.
 */

/** `work_kind`: دار (الأساس من المحاكي) أو تهيئة محلّ (لا أساس: المجموع = الاختيارات). لوحات قديمة بلا نوع = دار */
export type BoardHouse = { housing_type: HousingType; area_m2: number; floors: number; construction_method?: string; work_kind?: 'construction' | 'amenagement'; space_kind?: string | null }

export type BoardLine = {
  article_id: string
  ref: string
  name: string
  category_code: string
  quantity_mode: QuantityMode
  price: number
  quantity: number
  amount: number
  partner_ref: string
  company_name: string
  cover: string | null
  /** القطعة ما زالت معروضة؟ غير المعروضة تبقى في القائمة بلا ثمن، ليبدّلها */
  available: boolean
}

export type BoardTotals = {
  gros_oeuvre: number
  second_oeuvre: number
  base: number
  choices: number
  total: number
  perM2: number
  /** للمقارنة: «تشطيب كامل» بتقدير المحاكي القياسي */
  standardFini: number
}

export type BoardSimParams = { rates: SimRates; typeFactor: number; floorExtraRate: number; methodDiscountRate?: number }

export function boardTotals(house: BoardHouse, lines: readonly Pick<BoardLine, 'amount' | 'available'>[], sim: BoardSimParams): BoardTotals {
  // طريقة البناء تنقص الأشغال الكبرى من الأساس؛ الثانوية والقطع التي اختارها الحريف لا تتبدّل
  const params = { rates: sim.rates, typeFactor: sim.typeFactor, floorExtraRate: sim.floorExtraRate, marginRate: 0, options: [], methodDiscountRate: sim.methodDiscountRate ?? 0 }
  const run = simulate({ area: house.area_m2, floors: house.floors, stage: 'semi_fini', choices: {} }, params)
  // «ما نخرّجوش عندنا جروز أوفر» (20/11/2026): التهيئة بلا أشغال كبرى ولا ثانوية — المجموع اختياراته
  const shop = house.work_kind === 'amenagement'
  const base = shop ? 0 : run.total
  const choices = sumAmounts(lines.filter((l) => l.available).map((l) => l.amount))
  const total = sumAmounts([base, choices])
  return {
    gros_oeuvre: shop ? 0 : run.gros_oeuvre,
    second_oeuvre: shop ? 0 : run.second_oeuvre,
    base,
    choices,
    total,
    perM2: house.area_m2 > 0 ? Math.round((total / house.area_m2) * 1000) / 1000 : 0,
    standardFini: shop ? 0 : (run.stages.find((s) => s.stage === 'fini')?.total ?? 0),
  }
}

/** سطر اختيار من قطعة وكمّية */
export const boardLineAmount = (price: number, quantity: number): number => lineAmount(price, quantity)

/**
 * «يختار برشا حوايج ومن بعد يمشي للانترفاس نتاعو»: السلّة تُفتح بأوّل اختيار، بلا سؤال قبله.
 * هذه معطيات مقترحة تُحسب بها الكمّيات إلى أن يكتب معطيات داره؛ اللوحة تقول له ذلك، ولا تُبعث قبله.
 */
export const BASKET_DEFAULTS = { housing_type: 'maison', area_m2: 120, floors: 1 } as const

/** ما يُنسخ يوم البعث: ما رآه الحريف، بأثمان يومها */
export type BoardSnapshot = {
  /** طريقة البناء ونسبتها يوم البعث (لوحات قديمة لا تحملها: تقليدي) */
  method?: { code: string; name_ar: string; name_fr: string; discount_rate: number } | null
  house: BoardHouse
  lines: BoardLine[]
  totals: BoardTotals
  architect: { ref: string; company_name: string } | null
  model: { slug: string; title_ar: string; title_fr: string } | null
  tax_mode: 'ht' | 'ttc'
}
