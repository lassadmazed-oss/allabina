/**
 * الـCRM، الدفعة الرابعة (25/11/2026): الإحالات، وجاهزية الفتح للعموم. خطّة الشركاء:
 *   «نطلق الإحالات: كل شريك ينجم يعرّفنا على شريك آخر.»
 *   «وقتاش نفتحو للعموم؟ … عندنا مزوّدين بدلاء في الأصناف الأساسية، معماريين متاحين حسب الخدمة المطلوبة،
 *   والكاتالوج ما فيهش منتجات أو شركاء وهميين ظاهرين كعروض حقيقية. وقبل الحملة نجرّبوا عمليًا طلب سعر لمزوّد ومهمة
 *   لمعماري على مشروع تجريبي، من الإسناد حتى الردّ واعتماد اللبنة.»
 * دوالّ صافية: لا قاعدة ولا شبكة.
 */

import { MISSION_TYPES } from '@/lib/prospects'

/** «مزوّدين بدلاء»: زوز مفعّلين على الأقل في كلّ صنف أساسي */
export const ALTERNATES = 2
/** «معماريين متاحين حسب الخدمة»: واحد على الأقل لكلّ نوع مهمة، موش «مشغول» */
export const ARCHITECTS_PER_MISSION = 1
/** الإحالات من شريك واحد في النهار: باش ما تولّيش قائمة سبام */
export const REFERRAL_DAILY_LIMIT = 20

/** الشركاء اللي مازالو «مثال» (صنعناهم للتجربة): الاسم يوفى بـ«(مثال)» — tests/examples.test.ts يحرسها */
export const isExampleName = (name: string): boolean => /\(مثال\)\s*$/.test(name.trim())

export type OpeningPartner = {
  trade: string | null
  activated: boolean
  /** الولاية متاعو، ومناطق تغطيتو (التوصيل للمزوّد، التدخّل للمعماري) */
  governorates: readonly string[]
  mission_types: readonly string[]
  availability: string | null
}

const covers = (p: OpeningPartner, wilaya: string | null) => !wilaya || p.governorates.includes(wilaya)

/** الأصناف الأساسية: قدّاش مزوّد مفعّل في كلّ صنف (في الولاية كي تتختار)، والناقص الأوّل */
export function categoryCoverage(basic: readonly string[], partners: readonly OpeningPartner[], wilaya: string | null): { trade: string; active: number; ok: boolean }[] {
  return basic
    .map((trade) => {
      const active = partners.filter((p) => p.activated && p.trade === trade && covers(p, wilaya)).length
      return { trade, active, ok: active >= ALTERNATES }
    })
    .sort((a, b) => a.active - b.active)
}

const isArchitect = (trade: string | null) => trade === 'architecte' || trade === 'architecteinterieur'

/** المعماريين المتاحين لكلّ نوع مهمة: مفعّل، ياخذ النوع هذا، وموش «مشغول» */
export function architectCoverage(partners: readonly OpeningPartner[], wilaya: string | null): { type: string; available: number; ok: boolean }[] {
  return MISSION_TYPES.map((type) => {
    const available = partners.filter((p) => p.activated && isArchitect(p.trade) && p.mission_types.includes(type) && p.availability !== 'busy' && covers(p, wilaya)).length
    return { type, available, ok: available >= ARCHITECTS_PER_MISSION }
  })
}

export type OpeningKey = 'basic_set' | 'categories' | 'architects' | 'examples' | 'trial_quote' | 'trial_mission'
export type OpeningInput = {
  basic: readonly string[]
  categories: readonly { ok: boolean }[]
  architects: readonly { ok: boolean }[]
  /** الظاهر للعموم من «مثال» والإشهارات التجريبية */
  visibleExamples: number
  visibleExampleArticles: number
  visibleTestAds: number
  /** عرض مزوّد على طلب سعر اعتمدتو اللَّبنة؛ مهمة معماري تقبل عرضها */
  acceptedQuotes: number
  workedMissions: number
}

export function openingChecks(i: OpeningInput): { key: OpeningKey; ok: boolean }[] {
  return [
    // ما فمّا «أصناف أساسية» قبل ما المنسّق يختارها: الشرط موش معمّر
    { key: 'basic_set', ok: i.basic.length > 0 },
    { key: 'categories', ok: i.basic.length > 0 && i.categories.every((c) => c.ok) },
    { key: 'architects', ok: i.architects.every((a) => a.ok) },
    { key: 'examples', ok: i.visibleExamples === 0 && i.visibleExampleArticles === 0 && i.visibleTestAds === 0 },
    { key: 'trial_quote', ok: i.acceptedQuotes > 0 },
    { key: 'trial_mission', ok: i.workedMissions > 0 },
  ]
}
export const isReady = (checks: readonly { ok: boolean }[]): boolean => checks.every((c) => c.ok)

// ─────────────────────────────────────── الإحالة

export type ReferralProblem = 'name' | 'contact' | 'phone' | 'email' | 'trade'

/** الاسم، وطريقة وحدة على الأقل باش نتّصلو (تليفون ولّا إيميل) */
export function referralProblem(input: { name: string; rawPhone: string; phone: string | null; email: string | null; emailOk: boolean; trade: string; tradeOk: boolean }): ReferralProblem | null {
  if (input.name.trim().length < 2) return 'name'
  if (!input.rawPhone && !input.email) return 'contact'
  if (input.rawPhone && !input.phone) return 'phone'
  if (input.email && !input.emailOk) return 'email'
  if (input.trade && !input.tradeOk) return 'trade'
  return null
}

/** المصدر في الـCRM: «إحالة من FRN-0005» — بلا لغة، كيما المراجع */
export const referralSource = (ref: string): string => `إحالة من ${ref}`
