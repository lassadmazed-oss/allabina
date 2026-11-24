/**
 * المساحات الإشهارية — «المساحة الإشهارية بالكلّية نعملوها كبيرة ومحترمة، وفيها لي برودوي …
 * وخلّق لنا مساحات إشهارية، على خاطر مش نبيعوها للعباد احنا زادة» (صاحب المشروع، 19/11/2026).
 *
 * مساحتان: «الواجهة الكبيرة» (بطاقات كبيرة بصور المنتجات في الصفحة الأولى) و«الشريط الدوّار»
 * (تحت الرأس في كلّ صفحة عمومية — مخبّى منذ 24/11/2026، `BANNER_STRIP_VISIBLE`). ما يظهر يُقرأ من النظرة
 * `ad_showcase` وحدها.
 * إعلان التجربة يحمل علامته ويُكتب عليه «تجربة» أينما ظهر: «تيست واضح، اكتب عليهم تيست».
 */

/** نفس قائمة قيد القاعدة */
export const AD_SPACES = ['vitrine', 'bandeau'] as const
export type AdSpaceCode = (typeof AD_SPACES)[number]
export const isAdSpace = (v: string): v is AdSpaceCode => (AD_SPACES as readonly string[]).includes(v)

/**
 * الشريط الدوّار تحت الرأس مخبّى بكلمة صاحب المشروع (24/11/2026: «البانيير ببليسيتير نحّيوه، في بالي ماهوش
 * حلو، مش مزيان»). لا يُمحى شيء: المكوّن (`components/BannerStrip.tsx`)، المساحة `bandeau` وإعلاناتها، وجمل
 * الشركاء باقية كما هي في القاعدة؛ هذا المفتاح وحده يُخفي الشريط من الصفحات، مساحتَه من «أعلن معنا» ومن الإدارة،
 * وجملة البانيير من فضاء الشريك. «الواجهة الكبيرة» في الصفحة الأولى لم يُمسّ بها.
 */
export const BANNER_STRIP_VISIBLE: boolean = false

/** المساحة تُعرض وتُباع؟ «الشريط الدوّار» لا، ما دام مخبّى */
export const isSpaceShown = (code: string): boolean => code !== 'bandeau' || BANNER_STRIP_VISIBLE

export const AD_REQUEST_STATUSES = ['new', 'contacted', 'closed'] as const
export type AdRequestStatus = (typeof AD_REQUEST_STATUSES)[number]
export const isAdRequestStatus = (v: string): v is AdRequestStatus => (AD_REQUEST_STATUSES as readonly string[]).includes(v)

/** ثلاثة طلبات في اليوم من نفس الرقم على الأكثر: النموذج بلا حساب */
export const AD_REQUESTS_PER_DAY = 3

export type AdSpace = { code: AdSpaceCode; name_ar: string; name_fr: string; summary_ar: string; summary_fr: string; monthly_price: number; is_active: boolean; sort: number }

/** إعلان كما يظهر للعموم */
export type ShownAd = {
  id: string
  ref: string
  space_code: AdSpaceCode
  advertiser_name: string
  title: string
  subtitle: string | null
  link_url: string | null
  is_test: boolean
  partner_ref: string | null
}

/**
 * رابط الإعلان من نموذج: خارجي آمن (https)، أو صفحة داخل الموقع تبدأ بشرطة مائلة.
 * فارغ = بلا رابط (null)؛ غير صالح = undefined. نفس قيد القاعدة.
 */
export function cleanAdLink(raw: string): string | null | undefined {
  const text = raw.trim()
  if (text === '') return null
  if (text.length > 300) return undefined
  if (/^https:\/\/[^\s]+$/.test(text)) return text
  if (/^\/[a-z0-9/_?=&-]*$/.test(text)) return text
  return undefined
}

/**
 * أين يفتح الإعلان: رابطه إن كُتب (الداخلي يأخذ لغة الصفحة)، وإلّا صفحة المعلن إن كان شريكاً
 * ظاهراً، وإلّا لا شيء. `external`: يُفتح في تبويب آخر، بعلامة «إعلان مدفوع» للمحرّكات.
 */
export function adHref(ad: Pick<ShownAd, 'link_url' | 'partner_ref'>, locale: string): { href: string; external: boolean } | null {
  if (ad.link_url?.startsWith('https://')) return { href: ad.link_url, external: true }
  if (ad.link_url?.startsWith('/')) return { href: `/${locale}${ad.link_url}`, external: false }
  if (ad.partner_ref) return { href: `/${locale}/partenaires/${ad.partner_ref.toLowerCase()}`, external: false }
  return null
}
