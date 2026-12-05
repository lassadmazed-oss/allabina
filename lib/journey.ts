/**
 * «ابدأ مشروعك» — مسار واحد (صاحب المشروع، 21/11/2026): «مش احسب الكلفة وحدها، واختار ما يدخل لدارك
 * وحدها، وابدأ مشروعك وحدها. لا، مسار واحد».
 *
 *   مشروعك  ›  المعطيات  ›  التقدير  ›  الاختيارات  ›  ابعثلنا
 *
 * نفس الشريط في «ابدأ مشروعك»، في المحاكي، وفي الكاتالوج: الحريف يعرف وين هو وشنوّة الخطوة الجاية.
 * السور بلا اختيارات (ثمنه بالمتر الطولي)، وما على البلان (عمارة، مصنع…) ملخّص ثمّ «ابعثلنا».
 *
 * وهنا كذلك ما يحمله الزائر من التقدير إلى الاختيارات: داره كما حسبها، في كعكة، حتّى يعمل حسابه
 * («الحساب وقت ابعثلنا»). لا ثمن فيها ولا مجموع: الأرقام تُحسب من الإعدادات عند كلّ عرض.
 */

import { isHousingType } from '@/lib/citizens'
import { AREA_MAX, AREA_MIN, FLOORS_MAX, STAGES } from '@/lib/simulator'
import { isPlanWorkKind, isSpaceKind } from '@/lib/work-kinds'

export const JOURNEY_STEPS = ['project', 'data', 'estimate', 'recap', 'choices', 'send'] as const
export type JourneyStep = (typeof JOURNEY_STEPS)[number]

/** خطوات كلّ نوع. بلا نوع بعد (شاشة «اختار مشروعك»): الطريق الكامل */
export function journeySteps(kind: string | null | undefined): JourneyStep[] {
  if (kind && isPlanWorkKind(kind)) return ['project', 'data', 'recap', 'send']
  if (kind === 'cloture') return ['project', 'data', 'estimate', 'send']
  return ['project', 'data', 'estimate', 'choices', 'send']
}

/** مشروع الزائر كما حسبه في المحاكي: دار، أو تهيئة محلّ */
export type CarriedProject = {
  work_kind: 'construction' | 'amenagement'
  housing_type: string
  area_m2: number
  floors: number
  /** رمز طريقة البناء كما كُتب؛ صلاحيته تُفحص عند الاستعمال (pickMethod) */
  construction_method: string
  space_kind: string | null
  /**
   * المرحلة اللي اختارها في التقدير (الأشغال الكبرى، نصف جاهز) — «طلبت الأشغال الكبرى، تعطيني كان الأشغال
   * الكبرى» (23/11/2026): تمشي معاه حتّى «ابعثلنا». فارغة لمن لم يمرّ بالتقدير، وللمحلّ.
   */
  stage: string
  /**
   * اختيارات التقدير كيما حسبها (أوديت 05/12/2026): `h_…` متاع «الحاسبة الذكية» و`opt_…` متاع المحاكي — تمشي معاه
   * للّوحة وحتّى «ابعثلنا»، باش الإدارة تشوف نفس الرقم اللي شافو (قبل: الاختيارات العادية وجهة صفاقس).
   */
  estimate_choices: EstimateChoices
}

/** خانات التقدير كيما تتكتب في العنوان: `h_wil` → `23`، `opt_x` → `1` */
export type EstimateChoices = Record<string, string>

const ESTIMATE_KEY = /^(?:opt_[a-z0-9_]{1,40}|h_[a-z]{1,8})$/
const ESTIMATE_VALUE = /^[A-Za-z0-9_.-]{0,40}$/

/** من نموذج ولّا عنوان ولّا jsonb: الخانات `h_…` و`opt_…` الصالحة برك (40 على الأكثر) */
export function cleanEstimateChoices(source: unknown): EstimateChoices {
  const out: EstimateChoices = {}
  if (!source || typeof source !== 'object') return out
  const entries = source instanceof FormData ? [...source.entries()] : Object.entries(source as Record<string, unknown>)
  for (const [key, value] of entries) {
    if (Object.keys(out).length >= 40) break
    const v = typeof value === 'number' ? String(value) : value
    if (ESTIMATE_KEY.test(key) && typeof v === 'string' && ESTIMATE_VALUE.test(v)) out[key] = v
  }
  return out
}

/** خانة من خانات التقدير (للرجوع لنفس الشاشة بعد غلطة) */
export const isEstimateKey = (key: string): boolean => ESTIMATE_KEY.test(key)

/**
 * مرحلة معروفة، وإلّا فارغ. «مع التشطيب» (fini) تتحمل زادة من «الحاسبة الذكية» (05/12/2026، «تشطيب حسب المستوى، خذوا
 * كيف ما عنده»)؛ والمحاكي القديم، كي يرجع، يحسبها بأتمّ مرحلة معروضة عندو (runSimulation) — ما يعرضهاش.
 */
export const publicStage = (v: unknown): string => (typeof v === 'string' && (STAGES as readonly string[]).includes(v) ? v : '')

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '')

/** نفس حدود لوحة «مشروعي» (saveBoardAction): ما لا يصلح لا يُحمل */
export function cleanCarried(input: Record<string, unknown>): CarriedProject | null {
  const shop = text(input.work_kind) === 'amenagement'
  const space = text(input.space_kind)
  const type = shop ? 'autre' : text(input.housing_type)
  const area = Number(text(input.area_m2).replace(',', '.'))
  const floorsRaw = shop ? 1 : Number.parseInt(text(input.floors) || '1', 10)
  const method = text(input.construction_method)
  if (shop && !isSpaceKind(space)) return null
  if (!isHousingType(type)) return null
  if (!Number.isFinite(area) || area < AREA_MIN || area > AREA_MAX) return null
  if (!Number.isFinite(floorsRaw) || floorsRaw < 1 || floorsRaw > FLOORS_MAX) return null
  return {
    work_kind: shop ? 'amenagement' : 'construction',
    housing_type: type,
    area_m2: Math.round(area * 100) / 100,
    // الدوبلكس طابقان على الأقلّ — كالمحاكي واللوحة
    floors: type === 'duplex' ? Math.max(2, floorsRaw) : floorsRaw,
    construction_method: /^[a-z0-9_-]{1,40}$/.test(method) ? method : '',
    space_kind: shop ? space : null,
    stage: shop ? '' : publicStage(text(input.stage)),
    estimate_choices: shop ? {} : cleanEstimateChoices(input.estimate_choices),
  }
}

export const encodeCarried = (project: CarriedProject): string => JSON.stringify(project)

export function decodeCarried(raw: string | undefined | null): CarriedProject | null {
  if (!raw || raw.length > 2000) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? cleanCarried(parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** عنوان تقدير هذا المشروع في المحاكي (بعد «/simulateur?») — يرجع إليه من الكاتالوج */
export function simulatorQuery(
  project: Pick<CarriedProject, 'work_kind' | 'housing_type' | 'area_m2' | 'floors' | 'space_kind'> & {
    construction_method?: string | null
    stage?: string | null
    completion_stage?: string | null
    estimate_choices?: EstimateChoices | null
  }
): string {
  if (project.work_kind === 'amenagement') return new URLSearchParams({ kind: 'amenagement', espace: project.space_kind ?? '', surface: String(project.area_m2) }).toString()
  const query = new URLSearchParams({ kind: 'construction', type: project.housing_type, area: String(project.area_m2), floors: String(project.floors) })
  if (project.construction_method) query.set('method', project.construction_method)
  // المرحلة اللي اختارها: من الكعكة (stage) أو من لوحته (completion_stage). بلاها المحاكي يحسب أتمّ مرحلة
  const stage = publicStage(project.stage ?? project.completion_stage)
  if (stage) query.set('stage', stage)
  // اختيارات الحاسبة كيما حسبها: نفس الرقم في المحاكي وفي «ابعثلنا»
  for (const [key, value] of Object.entries(cleanEstimateChoices(project.estimate_choices))) query.set(key, value)
  return query.toString()
}

/**
 * عنوان «ابعثلنا» بنفس المشروع (بعد «/citoyen/demandes/nouvelle?») — بلا ما يتعدّى على التشطيبات
 * (23/11/2026). نفس أسماء المحاكي: شاشة «ابعثلنا» تعيد الحساب على الخادم وتعرض نفس التقدير.
 */
export function sendQuery(project: Parameters<typeof simulatorQuery>[0]): string {
  if (project.work_kind === 'amenagement') return new URLSearchParams({ travaux: 'amenagement', espace: project.space_kind ?? '', surface: String(project.area_m2) }).toString()
  const query = new URLSearchParams(simulatorQuery(project))
  query.delete('kind')
  return `travaux=construction&${query.toString()}`
}
