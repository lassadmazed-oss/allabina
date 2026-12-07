/**
 * كاتالوج الاختيارات و«مشروعي» — المرحلتان 2 و3 من وجهة صاحب المشروع (18/11/2026).
 *
 * «الهدف مش كان يعرف الكلفة: يدخل ويختار نوع الدهن، نوع البيبان … يشوف السوم ويختار،
 * ويتزادلو ويشوف الأثر على المجموع.» والأشغال الكبرى لا اختيار فيها.
 *
 * كلّ قطعة ثمنها دون احتساب الأداءات، ووحدته من صنفها. والحساب بالملّيم.
 */

export const QUANTITY_MODES = ['area', 'count', 'fixed'] as const
export type QuantityMode = (typeof QUANTITY_MODES)[number]

// «مسودّة» (07/12/2026، P3): عند الشريك برك — ما تمشيش للفريق وما تبانش للعموم (20270402090000_espace_partenaire.sql)
export const ARTICLE_STATUSES = ['draft', 'pending', 'published', 'refused', 'archived'] as const
export type ArticleStatus = (typeof ARTICLE_STATUSES)[number]

export type ChoiceCategory = {
  code: string
  name_ar: string
  name_fr: string
  quantity_mode: QuantityMode
  /** للمتر: كم متراً من هذا الصنف لكلّ متر مغطّى (الدهن جدران وسقف) */
  area_factor: number
  /** للقطعة: عدد مقترح لكلّ 100 م² */
  count_per_100m2: number
  sort: number
  is_active: boolean
  /** بند المكتبة اللي يعطي التركيب، والقطعة تعوّض سلعتو (26/11/2026)؛ null = سطر وحدو بلا تركيب */
  work_item_code?: string | null
}

/** صور القطعة الواحدة */
export const MAX_ARTICLE_PHOTOS = 4
/**
 * بلا باك جارٍ يحضّر الشريك كاتالوجه بهذا العدد من القطع؛ الباك يرفعه. الافتراضي برك: العدد الحقيقي في
 * pack_settings.free_articles ويتبدّل من الإدارة (30/11/2026، «خلّي عدد الاختيارات المجانية يتبدّل من الإدارة»).
 */
export const FREE_ARTICLES = 3

/**
 * كم قطعة يكتب الشريك اليوم. بباكٍ مدفوع: حدّ باكه. بلا باك أو على المستوى المجّاني:
 * ما يحضّر به كاتالوجه على الأقلّ — ما يظهر منها للعموم يقرّره المستوى (نظرة choice_catalogue).
 */
export const articleAllowance = (pack: { max_articles: number; is_free?: boolean } | null, free: number = FREE_ARTICLES): number =>
  pack && !pack.is_free ? pack.max_articles : Math.max(free, pack?.max_articles ?? 0)
export const QUANTITY_MAX = 100000

const m = (n: number): number => Math.round((Number.isFinite(n) ? n : 0) * 1000)
const d = (millimes: number): number => millimes / 1000

/**
 * الكمّية التي تُقترح على الحريف حين يختار قطعة:
 *   للمتر ← المساحة المغطّاة × معامل الصنف · للقطعة ← عدد لكلّ 100 م² (واحدة على الأقلّ) · جزافي ← 1
 */
export function defaultQuantity(category: Pick<ChoiceCategory, 'quantity_mode' | 'area_factor' | 'count_per_100m2'>, areaM2: number): number {
  if (category.quantity_mode === 'fixed') return 1
  if (category.quantity_mode === 'area') return Math.round(areaM2 * category.area_factor * 100) / 100
  return Math.max(1, Math.ceil((areaM2 * category.count_per_100m2) / 100))
}

/** الكمّية كما تصل من نموذج: تُضبط، ولا تُصدَّق. جزافي = 1 دائماً */
export function cleanQuantity(mode: QuantityMode, raw: unknown, fallback: number): number {
  if (mode === 'fixed') return 1
  const n = Number(String(raw ?? '').replace(',', '.'))
  if (!Number.isFinite(n) || n <= 0) return fallback
  const bounded = Math.min(n, QUANTITY_MAX)
  return mode === 'count' ? Math.max(1, Math.round(bounded)) : Math.round(bounded * 100) / 100
}

/** ثمن × كمّية، بالملّيم */
export const lineAmount = (price: number, quantity: number): number => d(Math.round((m(price) * Math.round(quantity * 100)) / 100))

export const sumAmounts = (amounts: readonly number[]): number => d(amounts.reduce((sum, a) => sum + m(a), 0))

/** رابط القطعة العمومي: مرجعها بحروف صغيرة («art-00012») */
export const articleSlug = (ref: string): string => ref.toLowerCase()
export const refFromArticleSlug = (slug: string): string | null => (/^art-\d{5,}$/i.test(slug) ? slug.toUpperCase() : null)
