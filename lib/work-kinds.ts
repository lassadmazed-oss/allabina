/**
 * أنواع الأشغال — «هم حاجتين مهمّين برشا: السور والأميناجمون» (صاحب المشروع، 20/11/2026).
 *
 * - `construction`: بناء دار — المحاكي كما كان (الأشغال الكبرى، نصف جاهز، ثمّ الاختيارات).
 * - `cloture`: سور — «نعطيوه التكلفة بالمتر لينيير». الطول بالمتر الطولي × ثمن المتر الطولي الذي
 *   يكتبه صاحب المشروع في الإدارة (صفر = لا ثمن معلَن، والفريق يعطيه الثمن).
 * - `amenagement`: تهيئة داخلية (صالون دو تي، مقهى، معرض، مكتب…) — «ما نخرّجوش عندنا جروز أوفر:
 *   نمشيو طول في الاختيار، وفي علاقته بالأرشيتاكت والأرشيتاكت أنتيريور، وبالمشروع».
 *
 * أمثلة صاحب المشروع (أشغال قبلتها الشركة): تهيئة صالون دو تي في صفاقس، سور 380 متراً مع استوديو
 * صغير، تهيئة معرض سيارات في تونس، ودار 120 متراً مربّعاً أشغالاً كبرى ونصف جاهز.
 */

import { formatQuantity } from '@/lib/format'
import type { Dict } from '@/lib/i18n'
import { AREA_MAX, AREA_MIN } from '@/lib/simulator'

export const WORK_KINDS = ['construction', 'cloture', 'amenagement'] as const
export type WorkKind = (typeof WORK_KINDS)[number]
export const isWorkKind = (v: string): v is WorkKind => (WORK_KINDS as readonly string[]).includes(v)

/**
 * أشغال على البلان (مسار الحريف، 20/11/2026): «عمارة، مصنع، توسعة … ما نجموش نعطيوه ميترو هكاكا …
 * يبعثلنا البلان ونعطيوه ديفي»، وبناء موجود يكمّله أو يجدّده. لا سعر متر ولا محاكي — مطلب وديفي.
 * المحاكي يبقى بالأنواع الثلاثة أعلاه وحدها.
 */
export const PLAN_WORK_KINDS = ['immeuble', 'usine', 'extension', 'existant'] as const
export type PlanWorkKind = (typeof PLAN_WORK_KINDS)[number]
export const isPlanWorkKind = (v: string): v is PlanWorkKind => (PLAN_WORK_KINDS as readonly string[]).includes(v)

/** كلّ أنواع المطلب: المحسوبة ثمّ التي على البلان */
export const REQUEST_WORK_KINDS = [...WORK_KINDS, ...PLAN_WORK_KINDS] as const
export type RequestWorkKind = (typeof REQUEST_WORK_KINDS)[number]
export const isRequestWorkKind = (v: string): v is RequestWorkKind => (REQUEST_WORK_KINDS as readonly string[]).includes(v)

/** عدد الطوابق يُسأل عنه للعمارة والتوسعة والبناء الموجود */
export const asksFloors = (k: string): boolean => k === 'immeuble' || k === 'extension' || k === 'existant'

/** «قدّاش عندك للبداية؟» — حدّ معقول بالدينار */
export const BUDGET_MAX = 1_000_000_000

/** نوع المحلّ في التهيئة */
export const SPACE_KINDS = ['cafe', 'restaurant', 'commerce', 'showroom', 'bureau', 'logement', 'autre'] as const
export type SpaceKind = (typeof SPACE_KINDS)[number]
export const isSpaceKind = (v: string): v is SpaceKind => (SPACE_KINDS as readonly string[]).includes(v)

/** حدود معقولة: سور 380 متراً مثال صاحب المشروع. مساحة المحلّ بنفس حدود المحاكي ولوحة «مشروعي» (القاعدة) */
export const CLOTURE_LENGTH = { min: 5, max: 5000 } as const
export const AMENAGEMENT_AREA = { min: AREA_MIN, max: AREA_MAX } as const

/** كلفة السور: الطول × ثمن المتر الطولي. ثمن صفر ← لا رقم (null) */
export function clotureCost(lengthMl: number, rateMl: number): number | null {
  if (!(rateMl > 0) || !(lengthMl > 0)) return null
  return Math.round(lengthMl * rateMl * 1000) / 1000
}

/** صفّ مطلب أو محاكاة كما يُقرأ من القاعدة */
export type WorkRow = { work_kind?: string | null; housing_type: string; linear_meters?: number | string | null; space_kind?: string | null }

/**
 * ما يُكتب في القوائم مكان «نوع السكن»: «سور · 380 متر طولي»، «تهيئة محلّ · مقهى أو صالون شاي»،
 * أو نوع السكن للدار — في الإدارة وفي فضاء المواطن.
 */
export function workLabel(r: WorkRow, t: Dict): string {
  if (r.work_kind === 'cloture') {
    const length = Number(r.linear_meters)
    return length > 0 ? `${t.works.kinds.cloture} · ${formatQuantity(length)} ${t.works.mlUnit}` : t.works.kinds.cloture
  }
  if (r.work_kind === 'amenagement') return r.space_kind && isSpaceKind(r.space_kind) ? `${t.works.kinds.amenagement} · ${t.works.spaces[r.space_kind]}` : t.works.kinds.amenagement
  if (r.work_kind && isPlanWorkKind(r.work_kind)) return t.works.planKinds[r.work_kind]
  return (t.requests.types as Record<string, string>)[r.housing_type] ?? r.housing_type
}
