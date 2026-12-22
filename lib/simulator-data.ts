import 'server-only'
import { cache } from 'react'
import { calculatorMethods, pickMethod, type ConstructionMethod } from '@/lib/construction'
import { DEVIS_VAT_RATE, baremePrice } from '@/lib/bordereau'
import { convertTax } from '@/lib/calc'
import { getLots } from '@/lib/estimates'
import { HASIBA_KEYS, choicesFromRecord, choicesToQuery, computeHasiba, snapshotOf, type HasibaChoices, type HasibaParams, type HasibaResult } from '@/lib/hasiba'
import { wallsFor } from '@/lib/ds/build-way'
import { hasibaParts, hasibaRange } from '@/lib/hasiba-stages'
import type { HasibaConfig } from '@/lib/hasiba-data'
import { FACILITE_PARAM, faciliteCash, faciliteFromParam, facilitePlan, faciliteSnapshot, faciliteToParam, readFacilite, type FaciliteSettings } from '@/lib/facilite'
import { publicHasiba, publicMethods, publicSimulatorConfig } from '@/lib/public-cache'
import { getBordereauLibrary } from '@/lib/metre-queries'
import {
  HOUSING_TYPES,
  PARTS,
  PUBLIC_STAGES,
  STAGES,
  STAGE_PARTS,
  canSimulate,
  cleanInput,
  isStage,
  simulate,
  stageReady,
  type HousingType,
  type Part,
  type SimInput,
  type SimOption,
  type SimParams,
  type SimRates,
  type SimResult,
  type Stage,
} from '@/lib/simulator'
import { sb } from '@/lib/supabase'

/** إعدادات المحاكي من القاعدة — نفس القراءة للصفحة العمومية، للحفظ، وللوحة الإدارة */

export type SimulatorConfig = {
  /** advance_percent: التسبقة كي يمضي العقد، بالمئة («30% تسبقة، والباقي حسب كلّ مرحلة تكمل» — lib/payment-plan.ts) */
  settings: { published: boolean; tax_mode: 'ht' | 'ttc'; floor_extra_rate: number; margin_rate: number; advance_percent: number; vat_rate: number }
  /** «الخلاص بالتقسيط» (lib/facilite.ts): النسبة، الدفعات والأعوام اللي يعرضهم الموقع */
  facilite: FaciliteSettings
  /** ثمن السور بالمتر الطولي — صفر: لا ثمن يُعرض (lib/work-kinds.ts) */
  cloture_ml_rate: number
  /** سعر المتر المربّع لكلّ قسم — شاملٌ الموادّ واليد العاملة — اللي يحسب بيه المحاكي (من النسب، وإلّا المكتوب) */
  rates: SimRates
  /** الأسوام المكتوبة في إعدادات المحاكي: تخدم برك لقسم ما عندو حتّى نسبة مسعّرة */
  typedRates: SimRates
  /** من أين جا سوم كلّ قسم، وقدّاش من بند مسعّر دخل فيه */
  source: Record<Part, { from: 'ratios' | 'typed'; items: number }>
  factors: { housing_type: string; factor: number }[]
  options: (SimOption & { id: string; sort: number; is_active: boolean })[]
}

type RatioRates = { m2: Record<Part, number>; fixed: Record<Part, number>; items: Record<Part, number> }

/**
 * أسوام المحاكي من نفس حساب «اعمل ديفي تقديري» (30/11/2026، سيف: «صلّح الأربعة الكلّ» — ديمو دوبلكس 70/70: المحاكي
 * قال 990 للمتر والديفي التقديري 761، «الحريف يشوف رقم ويجيه رقم آخر»): نسبة كلّ بند من الدار المرجع 120 م²
 * (estimate_ratios) × سوم البارام (baremePrice: الكلفة + هامش الشركة، lib/bordereau.ts)، مجموعين بقسم اللوط
 * (work_categories.stage_part). البند «مرّة للمشروع» (fixed) يولّي مبلغ ثابت، كيما في الديفي. بند بلا سوم ما يدخلش.
 * الأرقام دون أداء، كيما سوم البيع في الديفي.
 */
async function ratioRates(): Promise<RatioRates> {
  const [library, lots, { data }] = await Promise.all([getBordereauLibrary(), getLots(), sb().from('estimate_ratios').select('work_item_id, per_m2, fixed')])
  const byId = new Map(library.items.map((w) => [w.id, w]))
  const partOf = new Map(lots.map((l) => [l.id, l.stage_part as string | null]))
  const zero = (): Record<Part, number> => ({ gros_oeuvre: 0, second_oeuvre: 0, finitions: 0 })
  const m2 = zero()
  const fixed = zero()
  const items = zero()
  for (const r of (data ?? []) as { work_item_id: string; per_m2: number | string | null; fixed: number | string | null }[]) {
    const w = byId.get(r.work_item_id)
    const part = w ? partOf.get(w.work_category_id) : null
    if (!w || !part || !(PARTS as readonly string[]).includes(part)) continue
    const price = baremePrice(w, library.margin_rate)
    if (price === null) continue
    const p = part as Part
    // نفس ratioQuantity: الثابت يغلب النسبة
    if (r.fixed !== null) fixed[p] += Math.round(Number(r.fixed) * price * 1000)
    else if (r.per_m2 !== null) m2[p] += Math.round(Number(r.per_m2) * price * 1000)
    else continue
    items[p]++
  }
  const dinars = (x: Record<Part, number>): Record<Part, number> => ({ gros_oeuvre: x.gros_oeuvre / 1000, second_oeuvre: x.second_oeuvre / 1000, finitions: x.finitions / 1000 })
  return { m2: dinars(m2), fixed: dinars(fixed), items }
}

export const getSimulatorConfig = cache(async (): Promise<SimulatorConfig> => {
  const [{ data: settings }, { data: factors }, { data: options }, ratios, { data: estimate }] = await Promise.all([
    sb().from('simulator_settings').select('published, tax_mode, floor_extra_rate, margin_rate, advance_percent, gros_oeuvre_m2, second_oeuvre_m2, finitions_m2, cloture_ml_rate, facilite_enabled, facilite_rate, facilite_downs, facilite_years').maybeSingle(),
    sb().from('simulator_type_factors').select('housing_type, factor'),
    sb().from('simulator_options').select('id, code, name_ar, name_fr, input, mode, bucket, amount, included, max_count, sort, is_active').order('sort'),
    ratioRates(),
    // نسبة الأداء متاع الإدارة (30/11/2026، «كلّ شيء باراميترابل»)
    sb().from('estimate_settings').select('vat_rate').eq('id', true).maybeSingle(),
  ])
  const vat = estimate && Number.isFinite(Number(estimate.vat_rate)) ? Number(estimate.vat_rate) : DEVIS_VAT_RATE
  const typedRates: SimRates = {
    gros_oeuvre_m2: Number(settings?.gros_oeuvre_m2 ?? 0),
    second_oeuvre_m2: Number(settings?.second_oeuvre_m2 ?? 0),
    finitions_m2: Number(settings?.finitions_m2 ?? 0),
  }
  const taxMode: 'ht' | 'ttc' = settings?.tax_mode === 'ttc' ? 'ttc' : 'ht'
  // محاكي بالأداء: نفس سوم البيع بنسبة أداء الديفي
  const toMode = (amount: number): number => (taxMode === 'ttc' ? convertTax(amount, 'HT', 'TTC', vat) : Math.round(amount * 1000) / 1000)
  const source = {} as SimulatorConfig['source']
  const rates: SimRates = { ...typedRates, fixed: {} }
  for (const part of PARTS) {
    const fromRatios = ratios.items[part] > 0 && ratios.m2[part] > 0
    source[part] = { from: fromRatios ? 'ratios' : 'typed', items: ratios.items[part] }
    if (!fromRatios) continue
    rates[`${part}_m2`] = toMode(ratios.m2[part])
    if (ratios.fixed[part] > 0) (rates.fixed as Record<Part, number>)[part] = toMode(ratios.fixed[part])
  }
  return {
    settings: {
      published: !!settings?.published,
      tax_mode: taxMode,
      floor_extra_rate: Number(settings?.floor_extra_rate ?? 0),
      margin_rate: Number(settings?.margin_rate ?? 0),
      advance_percent: Number(settings?.advance_percent ?? 30),
      vat_rate: vat,
    },
    facilite: readFacilite(settings),
    cloture_ml_rate: Number(settings?.cloture_ml_rate ?? 0),
    rates,
    typedRates,
    source,
    factors: ((factors ?? []) as SimulatorConfig['factors']).map((f) => ({ ...f, factor: Number(f.factor) })),
    options: ((options ?? []) as SimulatorConfig['options']).map((o) => ({ ...o, amount: Number(o.amount) })),
  }
})

/**
 * المراحل المعروضة التي لها أسعار، بترتيبها. `open`: منشور، أو معاينة لمن يدير الإعدادات.
 * «تشطيب كامل» ليس منها: ثمن التشطيبات من اختيارات صاحب الدار (PUBLIC_STAGES).
 */
export const readyStages = (config: SimulatorConfig, open: boolean, hasiba?: Pick<HasibaConfig, 'enabled'> | null): Stage[] =>
  // «الحاسبة الذكية» مفتوحة: الثلاث ركائز كيما ملفّ صاحب المشروع («تشطيب حسب المستوى، خذوا كيف ما عنده»)
  hasiba?.enabled ? [...STAGES] : canSimulate(open, config.rates) ? PUBLIC_STAGES.filter((stage) => stageReady(stage, config.rates)) : []

export type SimulationRun =
  | {
      ok: true
      type: HousingType
      stage: Stage
      input: SimInput
      result: SimResult
      options: SimOption[]
      /** طريقة البناء التي حُسب بها */
      method: ConstructionMethod | null
      /** ما تنقصه هذه الطريقة عن التقليدي، للمرحلة المختارة — صفر للتقليدي */
      saving: number
      /** «الحاسبة الذكية» هي اللي حسبت: اختياراتها (والخانات `h_…` اللي تمشي معها في كلّ رابط) */
      hasiba: { choices: HasibaChoices & { wilaya: string }; query: [string, string][]; result: HasibaResult; params: HasibaParams } | null
    }
  | { ok: false; reason: 'unpublished' | 'invalid' }

/**
 * يحسب محاكاة من مدخلات خام (نموذج أو عنوان). الحساب دائماً هنا، على
 * الخادم، من إعدادات اليوم: مجموعٌ يرسله المتصفّح لا يُصدَّق.
 */
/** «بالتقسيط» (22/12/2026): كي الاختيار (`h_fac`) من المعروضين، السومين يتحسبو هنا ويتحفظو مع التقدير */
function withFacilite(result: SimResult, choices: Record<string, unknown>, config: SimulatorConfig): SimResult {
  const choice = faciliteFromParam(choices[FACILITE_PARAM], config.facilite)
  if (!choice) return result
  const { tax_mode, vat_rate } = config.settings
  const plan = facilitePlan(faciliteCash(result, tax_mode, vat_rate), choice, config.facilite.yearlyRate)
  return plan ? { ...result, facilite: faciliteSnapshot(plan, vat_rate) } : result
}

export async function runSimulation(
  raw: {
    type: unknown
    stage: unknown
    area: unknown
    floors: unknown
    choices: Record<string, unknown>
    method?: unknown
    /** المحاكي العمومي (سيف 18/12/2026): بالتقليدي وحيوطو برك — رابط قديم فيه البلوك ولّا حيوطو يتحسب بالتقليدي */
    normalOnly?: boolean
  },
  /** معاينة قبل النشر: لمن يدير الإعدادات وحده — الصفحة هي التي تقرّر */
  preview = false
): Promise<SimulationRun> {
  const [config, methods, hasiba] = await Promise.all([preview ? getSimulatorConfig() : publicSimulatorConfig(), publicMethods(), publicHasiba()])
  const type = String(raw.type ?? '')
  if (!(HOUSING_TYPES as readonly string[]).includes(type)) return { ok: false, reason: 'invalid' }
  // طريقة غير معروفة في العنوان ← التقليدي: النتيجة لا تُحسب أبداً بنسبة من خارج القاعدة
  const method = pickMethod(raw.normalOnly ? calculatorMethods(methods) : methods, raw.method)
  if (hasiba.enabled) return hasibaRun(raw, type as HousingType, method, config, hasiba)

  const ready = readyStages(config, config.settings.published || preview)
  if (ready.length === 0) return { ok: false, reason: 'unpublished' }
  // رابط قديم بلا مرحلة، أو يحمل «تشطيب كامل» الذي لم يعد يُعرض: أتمّ مرحلة معروضة لها أسعار
  const asked = String(raw.stage ?? '')
  const stage = asked === '' || asked === 'fini' ? ready[ready.length - 1] : isStage(asked) && ready.includes(asked) ? asked : null
  if (!stage) return { ok: false, reason: 'invalid' }

  const options = config.options.filter((o) => o.is_active)
  const cleaned = cleanInput({ area: raw.area, floors: raw.floors, choices: raw.choices }, options)
  if (!cleaned) return { ok: false, reason: 'invalid' }
  // الدوبلكس طابقان على الأقلّ: من اختاره وترك «طابق واحد» يُحسب له اثنان
  const input: SimInput = { ...cleaned, floors: type === 'duplex' ? Math.max(2, cleaned.floors) : cleaned.floors, stage }

  const params: SimParams = {
    rates: config.rates,
    typeFactor: config.factors.find((f) => f.housing_type === type)?.factor ?? 1,
    floorExtraRate: config.settings.floor_extra_rate,
    marginRate: config.settings.margin_rate,
    options,
    methodDiscountRate: method?.discount_rate ?? 0,
  }
  const result = simulate(input, params)
  // «قدّاش نربح بالبلوك»: نفس المشروع بالتقليدي، ناقص هذا
  const saving = (params.methodDiscountRate ?? 0) > 0 ? Math.round((simulate(input, { ...params, methodDiscountRate: 0 }).total - result.total) * 1000) / 1000 : 0
  return { ok: true, type: type as HousingType, stage, input, result: withFacilite(result, raw.choices, config), options, method, saving, hasiba: null }
}

/**
 * «الحاسبة الذكية» (05/12/2026): نفس الحساب متاع ملفّ صاحب المشروع (lib/hasiba.ts)، بأرقام الإدارة (hasiba_settings)،
 * في نفس شكل النتيجة (SimResult) — باش المطلب، «كيفاش نخلّص؟»، الإدارة والدوسي يقراوها كيف قبل:
 *   الهيكل ← الأشغال الكبرى · التجهيز والشبكات ← الأشغال الثانوية · التشطيب حسب المستوى ← التشطيبات.
 * المراحل تتراكم (الهيكل، + التجهيز، + التشطيب)، والمدى ناقص/زايد نسبة الإدارة. الأرقام بأساس المحاكي (بالأداء ولّا
 * بلاش) والآخر يبان تحتها. خيارات المحاكي القديم ما يدخلوش: الرقم هو رقم ملفّو. نسبة الطريقة (البلوك أغلى بـ5 % من
 * 22/12/2026) تنقص من الهيكل والتجهيز (22/12/2026)، و«تربح» = نفس الدار بالتقليدي ناقص هذا.
 */
function hasibaRun(
  raw: { stage: unknown; area: unknown; floors: unknown; choices: Record<string, unknown>; normalOnly?: boolean },
  type: HousingType,
  method: ConstructionMethod | null,
  config: SimulatorConfig,
  hasiba: HasibaConfig
): SimulationRun {
  const asked = String(raw.stage ?? '')
  const stage: Stage | null = asked === '' ? 'fini' : isStage(asked) ? asked : null
  if (!stage) return { ok: false, reason: 'invalid' }
  const cleaned = cleanInput({ area: raw.area, floors: raw.floors, choices: {} }, [])
  if (!cleaned) return { ok: false, reason: 'invalid' }
  const input: SimInput = { ...cleaned, floors: type === 'duplex' ? Math.max(2, cleaned.floors) : cleaned.floors, stage }

  const { params } = hasiba
  const picked = choicesFromRecord(raw.choices, params)
  // «كيفاش تتبنى؟» سؤال واحد: رابط ما فيهوش الحيوط ← حيوط طريقته (تقليدي ← آجور، بلوك ← بلوك)، موش المسجّلة
  const choices = { ...picked, walls: wallsFor(raw.normalOnly ? undefined : raw.choices[HASIBA_KEYS.walls], method?.code, picked.walls) }
  const hInput = { ...choices, area: input.area, floors: input.floors }
  const rate = method?.discount_rate ?? 0
  const computed = computeHasiba(hInput, params, config.settings.vat_rate, rate)
  const amounts = config.settings.tax_mode === 'ttc' ? computed.ttc : computed.ht
  // «قدّاش نربح بالبلوك»: نفس المرحلة بلا نسبة ناقص نفسها بالنسبة (الهيكل، ومعاه التجهيز كي يكون فيها)
  const plain = rate > 0 ? computeHasiba(hInput, params, config.settings.vat_rate, 0) : null
  const base = plain ? (config.settings.tax_mode === 'ttc' ? plain.ttc : plain.ht) : null
  const saving = base ? Math.round((base.p1 - amounts.p1 + (stage === 'gros_oeuvre' ? 0 : base.p2 - amounts.p2)) * 1000) / 1000 : 0
  // نفس الحساب متاع «احسب دارك» في الصفحة الأولى (lib/hasiba-stages.ts)
  const parts = hasibaParts(amounts)
  const range = (x: Stage) => hasibaRange(parts, x, params.rangePercent, input.area)
  const own = range(stage)
  const included = (part: 'gros_oeuvre' | 'second_oeuvre' | 'finitions') => ((STAGE_PARTS[stage] as readonly string[]).includes(part) ? parts[part] / 1000 : 0)
  const result: SimResult = {
    stage,
    gros_oeuvre: included('gros_oeuvre'),
    second_oeuvre: included('second_oeuvre'),
    finitions: included('finitions'),
    extras: 0,
    total: own.total,
    low: own.low,
    high: own.high,
    perM2: own.perM2,
    stages: STAGES.map(range),
    optionLines: [],
    hasiba: snapshotOf(hInput, computed, params),
  }
  return { ok: true, type, stage, input, result: withFacilite(result, raw.choices, config), options: [], method, saving, hasiba: { choices, query: choicesToQuery(choices), result: computed, params } }
}

/** الخانات اللي تمشي مع المحاكاة في كلّ رابط ونموذج: `opt_<رمز>` للخيارات، و`h_…` للحاسبة الذكية */
export function runQuery(run: Extract<SimulationRun, { ok: true }>): [string, string][] {
  const fac = run.result.facilite
  return [
    ...Object.entries(run.input.choices).map(([code, value]): [string, string] => [`opt_${code}`, String(value)]),
    ...(run.hasiba?.query ?? []),
    ...(fac ? ([[FACILITE_PARAM, faciliteToParam(fac)]] as [string, string][]) : []),
  ]
}

/**
 * يحفظ في ملفّ صاحبها محاكاةً حُسبت هنا (runSimulation) — لا رقم من المتصفّح. يرجع معرّفها.
 * بها يحمل المطلب ما حسبه صاحبه: المرحلة، الطريقة، الطوابق والتقدير («يوصللنا، نلقى أنا عامل رسمك وكذا»).
 */
export async function storeSimulation(citizenId: string, run: Extract<SimulationRun, { ok: true }>): Promise<string | null> {
  const { data, error } = await sb()
    .from('housing_simulations')
    .insert({
      citizen_id: citizenId,
      housing_type: run.type,
      area_m2: run.input.area,
      floors: run.input.floors,
      completion_stage: run.stage,
      construction_method: run.method?.code ?? 'traditionnel',
      // الحاسبة الذكية: اختياراتها (`h_…`) مع الخيارات، باش «عدّل» يرجّعها كيما كانت
      options: { ...run.input.choices, ...Object.fromEntries(runQuery(run).filter(([key]) => key.startsWith('h_'))) },
      result: run.result,
      total: run.result.total,
    })
    .select('id')
    .single()
  return error || !data ? null : (data.id as string)
}

/** مدخلات المحاكي من عنوان الصفحة: `opt_<رمز>` لكلّ خيار، و`h_…` للحاسبة الذكية (تقعد بإسمها) */
export function choicesFrom(source: Record<string, string | string[] | undefined> | FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  const entries = source instanceof FormData ? [...source.entries()] : Object.entries(source)
  for (const [key, value] of entries) {
    if (key.startsWith('opt_') && typeof value === 'string') out[key.slice(4)] = value
    else if (key.startsWith('h_') && typeof value === 'string') out[key] = value
  }
  return out
}
