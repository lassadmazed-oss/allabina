/**
 * «بطاقة اللّبنة» — الجزء النقيّ (القطعة الأولى، 11/12/2026). صاحب المشروع على دراستو «ALLABINA HOME+»: «السوم 50 دينار
 * تو تاكس … يخلص الحريف كاش … البطاقة المادية توّا … اسم اللبنة … الشعار دارك تستاهل أكثر وانت تخلص أقل … الشركاء
 * الكل وكل حد قداش يعطي تخفيض».
 *
 * هنا: السوم والمدّة، حدود التخفيض والشرط، حالات الطلب. الطلب نفسو في lib/actions/carte.ts، والجدول card_requests
 * (الترحيل 20270422090000_bitaqa). التفعيل والرقم والـQR والطباعة في القطعة الثانية.
 */

import { THIN_NBSP, ltr } from '@/lib/format'

/** سوم البطاقة بالدينار، بالأداء (TTC) — كلمة صاحب المشروع */
export const CARD_PRICE_TTC = 50

/** مدّة البطاقة بالشهر، من نهار الخلاص */
export const CARD_MONTHS = 12

/** تخفيض الشريك: من 1 إلى 50 بالمئة، برقم واحد بعد الفاصل على الأكثر (numeric(4, 1) في القاعدة) */
export const CARD_DISCOUNT_MIN = 1
export const CARD_DISCOUNT_MAX = 50

/** الشرط القصير اللي يمشي مع التخفيض («على مواد الدهن برك») */
export const CARD_TERMS_MIN = 2
export const CARD_TERMS_MAX = 160

/** جديد · كلّمناه · تسكّر — حتّى طلب ما يتمحى */
export const CARD_STATUSES = ['new', 'called', 'closed'] as const
export type CardStatus = (typeof CARD_STATUSES)[number]
export const isCardStatus = (v: unknown): v is CardStatus => typeof v === 'string' && (CARD_STATUSES as readonly string[]).includes(v)

/** لون الحالة في الإدارة: الجديد بالذهبي، كلّمناه بالأزرق، تسكّر رمادي (كيما «احجز استشارة») */
export const CARD_TONE: Record<CardStatus, 'gold' | 'blue' | 'gray'> = {
  new: 'gold',
  called: 'blue',
  closed: 'gray',
}

/** طلب مفتوح = ما تسكّرش (واحد برك لكلّ حريف، القاعدة تحرسها زادة) */
export const isOpenCardRequest = (status: string): boolean => status !== 'closed'

/**
 * النسبة كيما يكتبها الشريك: «10»، «7,5»، «7.5»، «10 %»، «١٠». فارغ = ما يشاركش (null). خارج الحدود ولّا أكثر من رقم
 * بعد الفاصل = غلطة.
 */
export function parseCardDiscount(raw: string): number | null | 'invalid' {
  const latin = raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[%\s]/g, '')
    .replace(',', '.')
  if (latin === '') return null
  if (!/^\d{1,2}(\.\d)?$/.test(latin)) return 'invalid'
  const n = Number(latin)
  return n >= CARD_DISCOUNT_MIN && n <= CARD_DISCOUNT_MAX ? n : 'invalid'
}

/** الشرط: فارغ = null، والفراغات تتجمّع؛ قصير ولّا طويل برشا = غلطة */
export function parseCardTerms(raw: string): string | null | 'invalid' {
  const v = raw.replace(/\s+/g, ' ').trim()
  if (v === '') return null
  return v.length < CARD_TERMS_MIN || v.length > CARD_TERMS_MAX ? 'invalid' : v
}

/** القراءة من القاعدة: numeric يجي نصّ من PostgREST ساعات */
export function cardDiscountOf(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) && n >= CARD_DISCOUNT_MIN && n <= CARD_DISCOUNT_MAX ? n : null
}

/** الشرط بلغة الصفحة: الفرنسي كي يكون، وإلّا الأصل (كيما الامتياز في «شركاء اللّبنة») */
export function cardTermsIn(locale: 'ar' | 'fr', row: { card_terms: string | null; card_terms_fr: string | null }): string | null {
  return locale === 'fr' ? (row.card_terms_fr ?? row.card_terms) : (row.card_terms ?? row.card_terms_fr)
}

/** شريك في صفحة البطاقة: الأكبر تخفيضاً أوّلاً، وبعدها بالاسم */
export function byDiscount<T extends { discount: number; name: string }>(a: T, b: T): number {
  return b.discount - a.discount || a.name.localeCompare(b.name, 'ar')
}

/** «−10 %» · «−7,5 %»: كيما يكتبها الشريك (رقم واحد بعد الفاصل على الأكثر)، العلامة والرقم في نفس العزل باش ما يتقلبوش */
export function cardDiscountLabel(rate: number): string {
  const v = Number.isFinite(rate) ? Math.abs(rate) : 0
  const n = Number.isInteger(v) ? String(v) : v.toFixed(1).replace('.', ',')
  return ltr(`−${n}${THIN_NBSP}%`)
}
