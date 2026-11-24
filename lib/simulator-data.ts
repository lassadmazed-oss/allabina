import 'server-only'
import { cache } from 'react'
import { pickMethod, type ConstructionMethod } from '@/lib/construction'
import { getConstructionMethods } from '@/lib/construction-queries'
import { HOUSING_TYPES, PUBLIC_STAGES, canSimulate, cleanInput, isStage, simulate, stageReady, type HousingType, type SimInput, type SimOption, type SimParams, type SimRates, type SimResult, type Stage } from '@/lib/simulator'
import { sb } from '@/lib/supabase'

/** إعدادات المحاكي من القاعدة — نفس القراءة للصفحة العمومية، للحفظ، وللوحة الإدارة */

export type SimulatorConfig = {
  /** advance_percent: التسبقة كي يمضي العقد، بالمئة («30% تسبقة، والباقي حسب كلّ مرحلة تكمل» — lib/payment-plan.ts) */
  settings: { published: boolean; tax_mode: 'ht' | 'ttc'; floor_extra_rate: number; margin_rate: number; advance_percent: number }
  /** ثمن السور بالمتر الطولي — صفر: لا ثمن يُعرض (lib/work-kinds.ts) */
  cloture_ml_rate: number
  /** سعر المتر المربّع لكلّ قسم — شاملٌ الموادّ واليد العاملة */
  rates: SimRates
  factors: { housing_type: string; factor: number }[]
  options: (SimOption & { id: string; sort: number; is_active: boolean })[]
}

export const getSimulatorConfig = cache(async (): Promise<SimulatorConfig> => {
  const [{ data: settings }, { data: factors }, { data: options }] = await Promise.all([
    sb().from('simulator_settings').select('published, tax_mode, floor_extra_rate, margin_rate, advance_percent, gros_oeuvre_m2, second_oeuvre_m2, finitions_m2, cloture_ml_rate').maybeSingle(),
    sb().from('simulator_type_factors').select('housing_type, factor'),
    sb().from('simulator_options').select('id, code, name_ar, name_fr, input, mode, bucket, amount, included, max_count, sort, is_active').order('sort'),
  ])
  return {
    settings: {
      published: !!settings?.published,
      tax_mode: settings?.tax_mode === 'ttc' ? 'ttc' : 'ht',
      floor_extra_rate: Number(settings?.floor_extra_rate ?? 0),
      margin_rate: Number(settings?.margin_rate ?? 0),
      advance_percent: Number(settings?.advance_percent ?? 30),
    },
    cloture_ml_rate: Number(settings?.cloture_ml_rate ?? 0),
    rates: {
      gros_oeuvre_m2: Number(settings?.gros_oeuvre_m2 ?? 0),
      second_oeuvre_m2: Number(settings?.second_oeuvre_m2 ?? 0),
      finitions_m2: Number(settings?.finitions_m2 ?? 0),
    },
    factors: ((factors ?? []) as SimulatorConfig['factors']).map((f) => ({ ...f, factor: Number(f.factor) })),
    options: ((options ?? []) as SimulatorConfig['options']).map((o) => ({ ...o, amount: Number(o.amount) })),
  }
})

/**
 * المراحل المعروضة التي لها أسعار، بترتيبها. `open`: منشور، أو معاينة لمن يدير الإعدادات.
 * «تشطيب كامل» ليس منها: ثمن التشطيبات من اختيارات صاحب الدار (PUBLIC_STAGES).
 */
export const readyStages = (config: SimulatorConfig, open: boolean): Stage[] =>
  canSimulate(open, config.rates) ? PUBLIC_STAGES.filter((stage) => stageReady(stage, config.rates)) : []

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
    }
  | { ok: false; reason: 'unpublished' | 'invalid' }

/**
 * يحسب محاكاة من مدخلات خام (نموذج أو عنوان). الحساب دائماً هنا، على
 * الخادم، من إعدادات اليوم: مجموعٌ يرسله المتصفّح لا يُصدَّق.
 */
export async function runSimulation(
  raw: { type: unknown; stage: unknown; area: unknown; floors: unknown; choices: Record<string, unknown>; method?: unknown },
  /** معاينة قبل النشر: لمن يدير الإعدادات وحده — الصفحة هي التي تقرّر */
  preview = false
): Promise<SimulationRun> {
  const [config, methods] = await Promise.all([getSimulatorConfig(), getConstructionMethods()])
  const type = String(raw.type ?? '')
  if (!(HOUSING_TYPES as readonly string[]).includes(type)) return { ok: false, reason: 'invalid' }
  // طريقة غير معروفة في العنوان ← التقليدي: النتيجة لا تُحسب أبداً بنسبة من خارج القاعدة
  const method = pickMethod(methods, raw.method)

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
  return { ok: true, type: type as HousingType, stage, input, result, options, method, saving }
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
      options: run.input.choices,
      result: run.result,
      total: run.result.total,
    })
    .select('id')
    .single()
  return error || !data ? null : (data.id as string)
}

/** مدخلات المحاكي من عنوان الصفحة: `opt_<رمز>` لكلّ خيار */
export function choicesFrom(source: Record<string, string | string[] | undefined> | FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  const entries = source instanceof FormData ? [...source.entries()] : Object.entries(source)
  for (const [key, value] of entries) {
    if (key.startsWith('opt_') && typeof value === 'string') out[key.slice(4)] = value
  }
  return out
}
