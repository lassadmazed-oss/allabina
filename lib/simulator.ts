/**
 * المحاكي — كرّاس الشروط §6، بصيغة صاحب المشروع (18/11/2026).
 *
 * تقدير أوّلي لكلفة البناء: نوع السكن، المساحة والطوابق، ثمّ **إلى أين يصل
 * البناء** — ثلاث مراحل تتراكم:
 *
 *   الأشغال الكبرى  ·  نصف جاهز (+ الأشغال الثانوية)  ·  تشطيب كامل (+ التشطيبات)
 *
 * لا «اقتصادي / متوسّط / رفيع» بعد اليوم. ولكلّ قسم سعرٌ واحد للمتر المربّع
 * **شاملٌ الموادّ واليد العاملة**: لا سطر لليد العاملة وحدها. والنتيجة تعرض
 * المراحل الثلاث معاً، فيرى صاحب المشروع كم يلزمه إلى الأشغال الكبرى وحدها.
 *
 * «Le résultat du simulateur est indicatif» (§6.3): النتيجة مدىً («بين … و…»)،
 * وكلّ رقم فيها من إعدادات المحاكي — لا معامل مخفيّ. والحساب بالملّيم.
 */

import { methodShare } from '@/lib/construction'
import type { FaciliteSnapshot } from '@/lib/facilite'
import type { HasibaSnapshot } from '@/lib/hasiba'

export const HOUSING_TYPES =['maison', 'villa', 'duplex', 'appartement', 'autre'] as const
export type HousingType = (typeof HOUSING_TYPES)[number]

export const AREA_MIN = 20
// باعثٌ عقاري يكتب عمارته كلّها: «عندي 17 500 متر، قال لي لا» (صاحب المشروع، 18/11/2026).
// التقدير يبقى أوّلياً مهما كبر المشروع — وهذا مكتوب تحت كلّ نتيجة.
export const AREA_MAX = 30000
// أرضي + 9. قيد القاعدة على المحاكاة المحفوظة: floors بين 1 و10.
export const FLOORS_MAX = 10

/** أقسام الأشغال: لكلٍّ سعر متر، ولكلّ خيار قسمٌ يُحسب فيه */
export const PARTS = ['gros_oeuvre', 'second_oeuvre', 'finitions'] as const
export type Part = (typeof PARTS)[number]
export type Bucket = Part | 'extras'

/** مراحل الإنجاز، من الأقلّ إلى الأتمّ */
export const STAGES = ['gros_oeuvre', 'semi_fini', 'fini'] as const
export type Stage = (typeof STAGES)[number]
export const isStage = (v: string): v is Stage => (STAGES as readonly string[]).includes(v)

/**
 * ما يُعرض على المواطن: الأشغال الكبرى، ثمّ معها الثانوية («نصف جاهز»).
 *
 * «تشطيب كامل ما نظهرهولوش، على خاطر مربوط بالشوا اللي مش يعملو … قبل ما يختار شنوّة اللي
 * مش يدخل لدارو ما نجّموش نحسبو له الكو الكلّي» (صاحب المشروع، 19/11/2026): ثمن التشطيبات
 * يُحسب من اختياراته في الكاتالوج («مشروعي»)، لا بسعر متوسّط للمتر. المرحلة الثالثة باقية
 * في الحساب وفي المحاكاات المحفوظة قبل هذا اليوم، لكنّها لا تُعرض ولا تُطلب.
 */
export const PUBLIC_STAGES = ['gros_oeuvre', 'semi_fini'] as const satisfies readonly Stage[]

/** ما يدخل في كلّ مرحلة — كلّ مرحلة تحمل ما قبلها */
export const STAGE_PARTS: Record<Stage, readonly Part[]> = {
  gros_oeuvre: ['gros_oeuvre'],
  semi_fini: ['gros_oeuvre', 'second_oeuvre'],
  fini: ['gros_oeuvre', 'second_oeuvre', 'finitions'],
}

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

/**
 * سعر المتر المربّع لكلّ قسم — شاملٌ الموادّ واليد العاملة. `fixed`: مبلغ مرّة وحدة للمشروع في القسم (بنود «مرّة
 * للمشروع» في نسب الدار المرجع، كيما تحضير الحضيرة) — يتزاد كيما هو، بلا مساحة ولا معامل نوع.
 */
export type SimRates = { gros_oeuvre_m2: number; second_oeuvre_m2: number; finitions_m2: number; fixed?: Partial<Record<Part, number>> }

export type SimParams = {
  rates: SimRates
  typeFactor: number
  floorExtraRate: number
  marginRate: number
  options: readonly SimOption[]
  /**
   * طريقة البناء: كم ينقص **النصف جاهز** (الأشغال الكبرى والثانوية) عن التقليدي، بالمئة (صفر للتقليدي، سالبة = أغلى:
   * البلوك −5). التشطيبات لا تتبدّل بالطريقة. سيف 22/12/2026: «100 مترو بالاوردينير 91,000 في السمي فيني، بالبلوك
   * 91,000 بليس 5% معناها 95,550» (قبلها كانت على الأشغال الكبرى وحدها).
   */
  methodDiscountRate?: number
}

export type SimInput = {
  area: number
  floors: number
  stage: Stage
  /** رمز الخيار ← العدد (للعدّادات) أو 1 (للخانة المعلَّمة) */
  choices: Readonly<Record<string, number>>
}

export type SimOptionLine = { code: string; name_ar: string; name_fr: string; input: SimOption['input']; bucket: Bucket; quantity: number; amount: number }

export type SimStageTotal = { stage: Stage; total: number; low: number; high: number; perM2: number }

export type SimResult = {
  stage: Stage
  /** ما يدخل في المرحلة المختارة؛ القسم الذي لم تبلغه صفر */
  gros_oeuvre: number
  second_oeuvre: number
  finitions: number
  /** خيارات «تكميلية» اختارها صاحب المشروع — صفر إن لم يختر */
  extras: number
  total: number
  low: number
  high: number
  perM2: number
  /** المراحل الثلاث لنفس المشروع، بنفس الخيارات */
  stages: SimStageTotal[]
  optionLines: SimOptionLine[]
  /** «الحاسبة الذكية» (05/12/2026): كي تكون هي اللي حسبت — اختياراتها، جهتها، مدّتها وكمّياتها (lib/hasiba.ts) */
  hasiba?: HasibaSnapshot
  /** «الخلاص بالتقسيط» (22/12/2026): كي يختارو — السومين، الدفعة الأولى والقسط كيما تحسبو نهارها (lib/facilite.ts) */
  facilite?: FaciliteSnapshot
}

const m = (n: number): number => Math.round((Number.isFinite(n) ? n : 0) * 1000)
const d = (millimes: number): number => Math.round(millimes) / 1000
const pct = (base: number, rate: number): number => Math.round((base * Math.round(rate * 100)) / 10000)

/** المدخلات كما تصل من نموذج أو عنوان: تُضبط في حدودها، ولا تُصدَّق */
export function cleanInput(raw: { area: unknown; floors: unknown; choices: Record<string, unknown> }, options: readonly SimOption[]): Omit<SimInput, 'stage'> | null {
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
  const areaC = Math.round(input.area * 100) // جزء من مئة من المتر المربّع
  // مساحة × سعر المتر × معامل النوع — بالملّيم
  const base = (rate: number): number => Math.round((areaC * m(rate) * Math.round(params.typeFactor * 1000)) / 100000)

  const structure = base(params.rates.gros_oeuvre_m2)
  // مرّة وحدة للمشروع (نفس الديفي التقديري: البند «الثابت» ما يتضربش في المساحة)
  const fixed = (part: Part): number => m(params.rates.fixed?.[part] ?? 0)
  const partBase: Record<Part, number> = {
    // كلّ طابق فوق الأرضي يزيد الأشغال الكبرى بالنسبة المعلَنة
    gros_oeuvre: structure + pct(structure, params.floorExtraRate * (input.floors - 1)) + fixed('gros_oeuvre'),
    second_oeuvre: base(params.rates.second_oeuvre_m2) + fixed('second_oeuvre'),
    finitions: base(params.rates.finitions_m2) + fixed('finitions'),
  }
  // طريقة البناء: النسبة المعلَنة على النصف جاهز الكلّ، الأشغال الكبرى والثانوية (سيف 22/12/2026)
  const share = methodShare(params.methodDiscountRate)
  if (share !== 100) for (const part of ['gros_oeuvre', 'second_oeuvre'] as const) partBase[part] -= pct(partBase[part], 100 - share)

  // ثمن كلّ خيار مختار، مرّة واحدة: يدخل المرحلة إن دخلها قسمه
  const chosen: SimOptionLine[] = []
  for (const option of params.options) {
    const value = input.choices[option.code] ?? (option.input === 'count' ? option.included : 0)
    let quantity = 0
    let amount = 0
    if (option.input === 'count') {
      quantity = Math.max(0, value - option.included)
      amount = quantity * m(option.amount)
    } else if (value) {
      quantity = 1
      amount = option.mode === 'per_m2' ? Math.round((areaC * m(option.amount)) / 100) : m(option.amount)
    }
    if (amount > 0) chosen.push({ code: option.code, name_ar: option.name_ar, name_fr: option.name_fr, input: option.input, bucket: option.bucket, quantity, amount })
  }

  const compute = (stage: Stage) => {
    const parts = STAGE_PARTS[stage]
    const bucket: Record<Bucket, number> = { gros_oeuvre: 0, second_oeuvre: 0, finitions: 0, extras: 0 }
    for (const part of parts) bucket[part] = partBase[part]
    // خيارٌ «تكميلي» يُحسب في كلّ مرحلة؛ خيارُ قسمٍ لم تبلغه المرحلة لا يُحسب
    const lines = chosen.filter((line) => line.bucket === 'extras' || (parts as readonly string[]).includes(line.bucket))
    for (const line of lines) bucket[line.bucket] += line.amount
    const total = bucket.gros_oeuvre + bucket.second_oeuvre + bucket.finitions + bucket.extras
    return { bucket, lines, total }
  }
  const range = (stage: Stage, total: number): SimStageTotal => ({
    stage,
    total: d(total),
    low: d(total - pct(total, params.marginRate)),
    high: d(total + pct(total, params.marginRate)),
    perM2: input.area > 0 ? d(Math.round((total * 100) / areaC)) : 0,
  })

  const mine = compute(input.stage)
  const own = range(input.stage, mine.total)
  return {
    stage: input.stage,
    gros_oeuvre: d(mine.bucket.gros_oeuvre),
    second_oeuvre: d(mine.bucket.second_oeuvre),
    finitions: d(mine.bucket.finitions),
    extras: d(mine.bucket.extras),
    total: own.total,
    low: own.low,
    high: own.high,
    perM2: own.perM2,
    stages: STAGES.map((stage) => range(stage, compute(stage).total)),
    optionLines: mine.lines.map((line) => ({ ...line, amount: d(line.amount) })),
  }
}

/** هل لهذه المرحلة أسعار؟ كلّ قسم يدخلها له سعر متر */
export const stageReady = (stage: Stage, rates: SimRates | null): boolean =>
  rates !== null && STAGE_PARTS[stage].every((part) => rates[`${part}_m2`] > 0)

/** هل تُعرض نتيجة؟ منشور، وللأشغال الكبرى سعر — بلاه لا مرحلة تُحسب */
export const canSimulate = (published: boolean, rates: SimRates | null): boolean => published && stageReady('gros_oeuvre', rates)
