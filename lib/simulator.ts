/**
 * المحاكي — كرّاس الشروط §6.
 *
 * تقدير أوّلي لكلفة البناء من خمس خطوات: نوع السكن، المساحة والطوابق،
 * مستوى التشطيب، الخيارات، ثمّ النتيجة مفصَّلة (أشغال كبرى، ثانوية، تشطيبات،
 * يد عاملة، مصاريف تكميلية، المجموع).
 *
 * «Le résultat du simulateur est indicatif» (§6.3): النتيجة تُعرض مدىً
 * («بين … و…») لا رقماً واحداً، وكلّ سطر فيها من رقم في إعدادات المحاكي —
 * لا معامل مخفيّ. والحساب بالملّيم بأعداد صحيحة، كالديفي.
 */

export const HOUSING_TYPES = ['maison', 'appartement', 'autre'] as const
export type HousingType = (typeof HOUSING_TYPES)[number]

export const AREA_MIN = 20
export const AREA_MAX = 1000
export const FLOORS_MAX = 5

export type Bucket = 'gros_oeuvre' | 'second_oeuvre' | 'finitions' | 'extras'

export type SimOption = {
  code: string
  name_ar: string
  name_fr: string
  input: 'count' | 'toggle'
  mode: 'per_unit' | 'per_m2' | 'fixed'
  bucket: Bucket
  amount: number
  included: number
  max_count: number
}

export type SimParams = {
  /** كلفة المتر المربّع لمستوى التشطيب المختار — خمسة سطور، مجموعها سعر المتر */
  rates: { gros_oeuvre_m2: number; second_oeuvre_m2: number; finitions_m2: number; labor_m2: number; extras_m2: number }
  typeFactor: number
  floorExtraRate: number
  marginRate: number
  options: readonly SimOption[]
}

export type SimInput = {
  area: number
  floors: number
  /** رمز الخيار ← العدد (للعدّادات) أو 1 (للخانة المعلَّمة) */
  choices: Readonly<Record<string, number>>
}

export type SimOptionLine = { code: string; name_ar: string; name_fr: string; input: SimOption['input']; bucket: Bucket; quantity: number; amount: number }

export type SimResult = {
  gros_oeuvre: number
  second_oeuvre: number
  finitions: number
  labor: number
  /** المصاريف التكميلية */
  extras: number
  total: number
  low: number
  high: number
  perM2: number
  optionLines: SimOptionLine[]
}

const m = (n: number): number => Math.round((Number.isFinite(n) ? n : 0) * 1000)
const d = (millimes: number): number => Math.round(millimes) / 1000
const pct = (base: number, rate: number): number => Math.round((base * Math.round(rate * 100)) / 10000)

/** المدخلات كما تصل من نموذج أو عنوان: تُضبط في حدودها، ولا تُصدَّق */
export function cleanInput(raw: { area: unknown; floors: unknown; choices: Record<string, unknown> }, options: readonly SimOption[]): SimInput | null {
  const area = Number(String(raw.area ?? '').replace(',', '.'))
  const floors = Number.parseInt(String(raw.floors ?? '1'), 10)
  if (!Number.isFinite(area) || area < AREA_MIN || area > AREA_MAX) return null
  if (!Number.isFinite(floors) || floors < 1 || floors > FLOORS_MAX) return null

  const choices: Record<string, number> = {}
  for (const option of options) {
    const value = raw.choices[option.code]
    if (option.input === 'toggle') {
      if (value === 'on' || value === '1' || value === 1 || value === true) choices[option.code] = 1
    } else {
      const n = Number.parseInt(String(value ?? ''), 10)
      // عدّاد لم يُكتب = الوحدات المتضمَّنة: لا زيادة ولا نقصان
      choices[option.code] = Number.isFinite(n) ? Math.min(Math.max(n, 0), option.max_count) : option.included
    }
  }
  return { area: Math.round(area * 100) / 100, floors, choices }
}

export function simulate(input: SimInput, params: SimParams): SimResult {
  const areaC = Math.round(input.area * 100) // سنتيمتر مربّع… أي جزء من مئة من المتر
  // مساحة × سعر المتر × معامل النوع — بالملّيم
  const base = (rate: number): number => Math.round((areaC * m(rate) * Math.round(params.typeFactor * 1000)) / 100000)

  const bucket: Record<Bucket, number> = { gros_oeuvre: 0, second_oeuvre: 0, finitions: 0, extras: 0 }
  const structure = base(params.rates.gros_oeuvre_m2)
  // كلّ طابق فوق الأرضي يزيد الأشغال الكبرى بالنسبة المعلَنة
  bucket.gros_oeuvre = structure + pct(structure, params.floorExtraRate * (input.floors - 1))
  bucket.second_oeuvre = base(params.rates.second_oeuvre_m2)
  bucket.finitions = base(params.rates.finitions_m2)
  const labor = base(params.rates.labor_m2)

  const optionLines: SimOptionLine[] = []
  for (const option of params.options) {
    const chosen = input.choices[option.code] ?? (option.input === 'count' ? option.included : 0)
    let quantity = 0
    let amount = 0
    if (option.input === 'count') {
      quantity = Math.max(0, chosen - option.included)
      amount = quantity * m(option.amount)
    } else if (chosen) {
      quantity = 1
      amount = option.mode === 'per_m2' ? Math.round((areaC * m(option.amount)) / 100) : m(option.amount)
    }
    if (amount === 0) continue
    bucket[option.bucket] += amount
    optionLines.push({ code: option.code, name_ar: option.name_ar, name_fr: option.name_fr, input: option.input, bucket: option.bucket, quantity, amount: d(amount) })
  }

  // المصاريف التكميلية: مبلغها للمتر (دراسات، تحضير، تنظيف وتسليم)، زائد خيارات «تكميلية»
  const works = bucket.gros_oeuvre + bucket.second_oeuvre + bucket.finitions + labor
  const extras = base(params.rates.extras_m2) + bucket.extras
  const total = works + extras

  return {
    gros_oeuvre: d(bucket.gros_oeuvre),
    second_oeuvre: d(bucket.second_oeuvre),
    finitions: d(bucket.finitions),
    labor: d(labor),
    extras: d(extras),
    total: d(total),
    low: d(total - pct(total, params.marginRate)),
    high: d(total + pct(total, params.marginRate)),
    perM2: input.area > 0 ? d(Math.round((total * 100) / areaC)) : 0,
    optionLines,
  }
}

/** هل الإعدادات صالحة لعرض نتيجة؟ منشورة، ولمستوى التشطيب أسعار */
export const canSimulate = (published: boolean, rates: SimParams['rates'] | null): boolean =>
  published && rates !== null && rates.gros_oeuvre_m2 > 0
