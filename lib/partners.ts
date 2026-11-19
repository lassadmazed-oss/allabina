/**
 * الشركاء والباكات — وجهة صاحب المشروع (18/11/2026).
 *
 * «أيّ واحد عندو برودوي ينجّم يكون عندو بلاصة في البلاتفورم … نبيعولو باك معيّن …
 * اللي ياخذ عندنا باك عندو اكسيسيبيليتي.»
 *
 * الشريك حسابُ مزوّدٍ له مهنة. يظهر للعموم متى كان حسابه مفعَّلاً وله اشتراك جارٍ.
 * والباك لا يُدفع على المنصّة: فاتورته تخرج مع الاشتراك، تُطبع، وخلاصها يُسجَّل باليد.
 */

/** نفس قائمة قيد القاعدة (ترحيل partenaires_packs، ثمّ architectes_banques الذي زاد «بنك») */
export const TRADES = ['materiaux', 'architecte', 'menuiserie', 'peinture', 'revetement', 'eclairage', 'cuisine', 'sanitaire', 'mobilier', 'jardin', 'banque', 'autre'] as const
export type Trade = (typeof TRADES)[number]
export const isTrade = (v: string): v is Trade => (TRADES as readonly string[]).includes(v)

/**
 * ما يتقنه المعماري — «فمّا اللي عندو خبرة نتاع مصحّات ونتاع عمارات، وفمّا اللي يخدم فيلات».
 * نفس قائمة قيد القاعدة (ترحيل architectes_banques).
 */
export const SPECIALTIES = ['villa', 'maison', 'immeuble', 'sante', 'commerce', 'tourisme', 'renovation', 'interieur'] as const
export type Specialty = (typeof SPECIALTIES)[number]
export const isSpecialty = (v: string): v is Specialty => (SPECIALTIES as readonly string[]).includes(v)

/** اختصاصات مختارة من نموذج: المعروفة وحدها، بلا تكرار، بترتيب القائمة */
export const cleanSpecialties = (picked: readonly string[]): Specialty[] => SPECIALTIES.filter((s) => picked.includes(s))

/**
 * طلب الاتّصال ثلاثة أنواع: اتّصال عادي، استشارة معماري، أو طلب تمويل من بنك.
 * النوع يتبع مهنة الشريك — لا يُصدَّق ما يقوله النموذج: بنكٌ لا يُستشار كمعماري.
 */
export const LEAD_KINDS = ['contact', 'consultation', 'financing'] as const
export type LeadKind = (typeof LEAD_KINDS)[number]
export const leadKindOf = (trade: string): LeadKind => (trade === 'architecte' ? 'consultation' : trade === 'banque' ? 'financing' : 'contact')

/** مدّة القرض المعروضة في طلب التمويل (بالسنوات) */
export const LOAN_YEARS = [5, 7, 10, 15, 20, 25] as const

/** مدد الاشتراك المعروضة في الإدارة (بالأشهر) — القاعدة تقبل من 1 إلى 36 */
export const SUBSCRIPTION_MONTHS = [1, 3, 6, 12] as const

export const INVOICE_STATUSES = ['issued', 'paid', 'cancelled'] as const
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number]

export type Pack = {
  code: string
  name_ar: string
  name_fr: string
  monthly_price: number
  max_photos: number
  max_articles: number
  shows_phone: boolean
  featured: boolean
  sort: number
  is_active: boolean
}

export type LaunchOffer = { slots: number; used: number; rate: number; months: number }

/** عرض الانطلاق معلَن؟ شروطه مكتوبة، وبقيت أماكن */
export const launchOpen = (offer: LaunchOffer): boolean => offer.rate > 0 && offer.months > 0 && offer.used < offer.slots
export const launchLeft = (offer: LaunchOffer): number => Math.max(0, offer.slots - offer.used)

const m = (n: number): number => Math.round((Number.isFinite(n) ? n : 0) * 1000)
const d = (millimes: number): number => millimes / 1000
const pct = (base: number, rate: number): number => Math.round((base * Math.round(rate * 100)) / 10000)

export type SubscriptionQuote = { full: number; discount: number; ht: number; vat: number; ttc: number; discountMonths: number }

/**
 * ما ستحمله الفاتورة — نفس حساب `subscribe_partner` في القاعدة، للعرض قبل التأكيد.
 * التخفيض على الأشهر الأولى وحدها؛ والأداء يُحسب على ما بعد التخفيض.
 */
export function quoteSubscription(monthlyPrice: number, months: number, vatRate: number, launch: { rate: number; months: number } | null): SubscriptionQuote {
  const full = m(monthlyPrice) * months
  const discountMonths = launch ? Math.min(months, launch.months) : 0
  const discount = launch ? pct(m(monthlyPrice) * discountMonths, launch.rate) : 0
  const ht = full - discount
  const vat = pct(ht, vatRate)
  return { full: d(full), discount: d(discount), ht: d(ht), vat: d(vat), ttc: d(ht + vat), discountMonths }
}

/** صفحة الشريك العمومية: مرجعه بحروف صغيرة («frn-0003») */
export const partnerSlug = (ref: string): string => ref.toLowerCase()
export const refFromSlug = (slug: string): string | null => (/^frn-\d{4,}$/i.test(slug) ? slug.toUpperCase() : null)

/** اشتراكٌ جارٍ اليوم؟ `ends_on` أوّل يوم خارجه */
export const isRunning = (sub: { status: string; starts_on: string; ends_on: string }, today: string): boolean =>
  sub.status === 'active' && sub.starts_on <= today && today < sub.ends_on

/** رقم تونسي بثمانية أرقام ← «29 000 001». هنا لا في ملفّ المواطنين: فضاء الشريك لا يستورد منه شيئاً */
export const phoneLabel = (phone: string): string => (/^\d{8}$/.test(phone) ? `${phone.slice(0, 2)} ${phone.slice(2, 5)} ${phone.slice(5)}` : phone)

/** بلا باك جارٍ يحضّر الشريك صفحته بهذا العدد من الصور؛ الباك يرفعه */
export const FREE_PHOTOS = 3
