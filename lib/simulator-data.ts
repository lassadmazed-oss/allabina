import 'server-only'
import { cache } from 'react'
import { HOUSING_TYPES, canSimulate, cleanInput, simulate, type HousingType, type SimInput, type SimOption, type SimParams, type SimResult } from '@/lib/simulator'
import { sb } from '@/lib/supabase'

/** إعدادات المحاكي من القاعدة — نفس القراءة للصفحة العمومية، للحفظ، وللوحة الإدارة */

export type SimulatorConfig = {
  settings: { published: boolean; tax_mode: 'ht' | 'ttc'; floor_extra_rate: number; margin_rate: number }
  rates: { finishing_level_code: string; gros_oeuvre_m2: number; second_oeuvre_m2: number; finitions_m2: number; labor_m2: number; extras_m2: number }[]
  factors: { housing_type: string; factor: number }[]
  options: (SimOption & { id: string; sort: number; is_active: boolean })[]
  levels: { code: string; name_ar: string; name_fr: string }[]
}

export const getSimulatorConfig = cache(async (): Promise<SimulatorConfig> => {
  const [{ data: settings }, { data: rates }, { data: factors }, { data: options }, { data: levels }] = await Promise.all([
    sb().from('simulator_settings').select('published, tax_mode, floor_extra_rate, margin_rate').maybeSingle(),
    sb().from('simulator_rates').select('finishing_level_code, gros_oeuvre_m2, second_oeuvre_m2, finitions_m2, labor_m2, extras_m2'),
    sb().from('simulator_type_factors').select('housing_type, factor'),
    sb().from('simulator_options').select('id, code, name_ar, name_fr, input, mode, bucket, amount, included, max_count, sort, is_active').order('sort'),
    sb().from('finishing_levels').select('code, name_ar, name_fr').order('sort'),
  ])
  return {
    settings: {
      published: !!settings?.published,
      tax_mode: settings?.tax_mode === 'ttc' ? 'ttc' : 'ht',
      floor_extra_rate: Number(settings?.floor_extra_rate ?? 0),
      margin_rate: Number(settings?.margin_rate ?? 0),
    },
    rates: ((rates ?? []) as SimulatorConfig['rates']).map((r) => ({
      ...r,
      gros_oeuvre_m2: Number(r.gros_oeuvre_m2),
      second_oeuvre_m2: Number(r.second_oeuvre_m2),
      finitions_m2: Number(r.finitions_m2),
      labor_m2: Number(r.labor_m2),
      extras_m2: Number(r.extras_m2),
    })),
    factors: ((factors ?? []) as SimulatorConfig['factors']).map((f) => ({ ...f, factor: Number(f.factor) })),
    options: ((options ?? []) as SimulatorConfig['options']).map((o) => ({ ...o, amount: Number(o.amount) })),
    levels: (levels ?? []) as SimulatorConfig['levels'],
  }
})

export type SimulationRun =
  | { ok: true; type: HousingType; level: string; input: SimInput; result: SimResult; options: SimOption[] }
  | { ok: false; reason: 'unpublished' | 'invalid' }

/**
 * يحسب محاكاة من مدخلات خام (نموذج أو عنوان). الحساب دائماً هنا، على
 * الخادم، من إعدادات اليوم: مجموعٌ يرسله المتصفّح لا يُصدَّق.
 */
export async function runSimulation(
  raw: { type: unknown; level: unknown; area: unknown; floors: unknown; choices: Record<string, unknown> },
  /** معاينة قبل النشر: لمن يدير الإعدادات وحده — الصفحة هي التي تقرّر */
  preview = false
): Promise<SimulationRun> {
  const config = await getSimulatorConfig()
  const type = String(raw.type ?? '')
  const level = String(raw.level ?? '')
  if (!(HOUSING_TYPES as readonly string[]).includes(type)) return { ok: false, reason: 'invalid' }

  const rates = config.rates.find((r) => r.finishing_level_code === level) ?? null
  if (!rates) return { ok: false, reason: 'invalid' }
  if (!canSimulate(config.settings.published || preview, rates)) return { ok: false, reason: 'unpublished' }

  const options = config.options.filter((o) => o.is_active)
  const input = cleanInput({ area: raw.area, floors: raw.floors, choices: raw.choices }, options)
  if (!input) return { ok: false, reason: 'invalid' }

  const params: SimParams = {
    rates,
    typeFactor: config.factors.find((f) => f.housing_type === type)?.factor ?? 1,
    floorExtraRate: config.settings.floor_extra_rate,
    marginRate: config.settings.margin_rate,
    options,
  }
  return { ok: true, type: type as HousingType, level, input, result: simulate(input, params), options }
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
