/**
 * الشركاء والباكات — وجهة صاحب المشروع (18/11/2026).
 *
 * «أيّ واحد عندو برودوي ينجّم يكون عندو بلاصة في البلاتفورم … نبيعولو باك معيّن …
 * اللي ياخذ عندنا باك عندو اكسيسيبيليتي.»
 *
 * الشريك حسابُ مزوّدٍ له مهنة. يظهر للعموم متى كان حسابه مفعَّلاً وله اشتراك جارٍ.
 * والباك لا يُدفع على المنصّة: فاتورته تخرج مع الاشتراك، تُطبع، وخلاصها يُسجَّل باليد.
 */

/**
 * نفس قائمة قيد القاعدة (آخر كتابة له: ترحيل sans_metiers، 24/11/2026).
 *
 * «في ليزوفر ما فمّاش مهني: فمّا مزوّد، ديزارشيتاكت، وبنوك … مزوّدين أنواع وأشكال: من اللي يبيع
 * بروفيلي للّي يبيع البلّار» (صاحب المشروع). الشريك مزوّدٌ (أيّاً كان ما يبيع)، معماري، معماري
 * داخلي، أو بنك. المهني الذي يبحث عن عمل ليس شريكاً: يبعث طلبه للإدارة (lib/pros.ts).
 * الثلاثون مهنة اللي تزادت نهار 24/11 تنحّات نفس الليلة بكلمته: «كانك زدت حاجة في المهن نحيها».
 * ثمّ أصناف المزوّدين، نفس الليلة: «مزودين كمزودين مش كمهنيين … اللي ما عندناش نزيدوهم، كلّ واحد لوحدو»
 * — ثمانية وثلاثون صنفاً لشركات تبيع ما يدخل في الدار، بترتيب مراحلها (ترحيل categories_fournisseurs).
 */
export const TRADES = [
  'fournisseur',
  'materiaux',
  'architecte',
  'architecteinterieur',
  'menuiserie',
  'aluminium',
  'vitrerie',
  'peinture',
  'revetement',
  'eclairage',
  'cuisine',
  'sanitaire',
  'mobilier',
  'jardin',
  'fer',
  'briques',
  'ciment',
  'carriere',
  'beton',
  'prefabrique',
  'adjuvants',
  'etancheite',
  'isolation',
  'fauxplafond',
  'couverture',
  'tuyauterie',
  'pompes',
  'assainissement',
  'electricite',
  'climatisation',
  'chauffage',
  'chauffeeau',
  'solaire',
  'ventilation',
  'pvc',
  'volets',
  'blindees',
  'portails',
  'gardecorps',
  'securite',
  'domotique',
  'ascenseur',
  'incendie',
  'marbre',
  'parquet',
  'resine',
  'decoration',
  'dressing',
  'salledebain',
  'electromenager',
  'piscine',
  'clotures',
  'banque',
  'autre',
] as const
export type Trade = (typeof TRADES)[number]
export const isTrade = (v: string): v is Trade => (TRADES as readonly string[]).includes(v)

/**
 * التسجيل بلا مهنة (صاحب المشروع، 24/11/2026: «نحي المهنة، خلي كاين مزود»). الشريك يقول شنوّة هو،
 * لا شنوّة يبيع: مزوّد، معماري، معماري داخلي، أو بنك. صنف المزوّد في الدليل (نجارة، إنارة…) يحطّو
 * الفريق من الإدارة كان يحبّ؛ وإلّا يبقى «مزوّد» (fournisseur).
 */
export const SIGNUP_KINDS = ['fournisseur', 'architecte', 'architecteinterieur', 'banque'] as const
export type SignupKind = (typeof SIGNUP_KINDS)[number]
export const isSignupKind = (v: string): v is SignupKind => (SIGNUP_KINDS as readonly string[]).includes(v)

/** نوع الحساب لمهنة موجودة: كلّ صنف مزوّد (نجارة، موادّ، مهنة أخرى…) يقرا «مزوّد» */
export const signupKindOf = (trade: string | null | undefined): SignupKind =>
  trade === 'architecte' || trade === 'architecteinterieur' || trade === 'banque' ? trade : 'fournisseur'

/**
 * أصناف المزوّد اللي يختار منها هو بيدّو وقت التسجيل (صاحب المشروع، 24/11/2026: «يختارو هو»): كلّ صنف
 * مزوّد بترتيب القائمة، و«صنف آخر» في الآخر. «مزوّد» بلا صنف ما يتختارش: هو للّي ما اختارش.
 */
export const SUPPLIER_CATEGORIES = TRADES.filter((x) => x !== 'fournisseur' && signupKindOf(x) === 'fournisseur')
export const isSupplierCategory = (v: string | null | undefined): v is Trade => (SUPPLIER_CATEGORIES as readonly string[]).includes(v ?? '')

/**
 * المهنة اللي تتسجّل: النوع المختار (معماري، بنك…)؛ والمزوّد بالصنف اللي اختارو، وإلّا صنفو القديم، وإلّا
 * «مزوّد». ما يُصدَّق من النموذج كان اللي في القوائم.
 */
export const tradeForKind = (kind: string, category?: string | null, current?: string | null): Trade => {
  if (isSignupKind(kind) && kind !== 'fournisseur') return kind
  if (isSupplierCategory(category)) return category
  return isSupplierCategory(current) ? current : 'fournisseur'
}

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
export const leadKindOf = (trade: string): LeadKind => (trade === 'architecte' || trade === 'architecteinterieur' ? 'consultation' : trade === 'banque' ? 'financing' : 'contact')

/** مدّة القرض المعروضة في طلب التمويل (بالسنوات) */
export const LOAN_YEARS = [5, 7, 10, 15, 20, 25] as const

/** مدد الاشتراك المعروضة في الإدارة (بالأشهر) — القاعدة تقبل من 1 إلى 36 */
export const SUBSCRIPTION_MONTHS = [1, 3, 6, 12] as const

export const INVOICE_STATUSES = ['issued', 'paid', 'cancelled'] as const
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number]

export const PACK_AUDIENCE_GROUPS = ['supplier', 'architect', 'all'] as const
export type PackAudienceGroup = (typeof PACK_AUDIENCE_GROUPS)[number]
export const isPackAudienceGroup = (v: string | null | undefined): v is PackAudienceGroup => (PACK_AUDIENCE_GROUPS as readonly string[]).includes(v ?? '')

/** نوع التوريد لدى المزوّد وعلى المنتوجات والعروض */
export const SUPPLY_MODES = ['supply_only', 'supply_install', 'both'] as const
export type SupplyMode = (typeof SUPPLY_MODES)[number]
export const isSupplyMode = (v: string | null | undefined): v is SupplyMode => (SUPPLY_MODES as readonly string[]).includes(v ?? '')

/** توفّر المنتوج لدى المزوّد */
export const ARTICLE_AVAILABILITIES = ['in_stock', 'on_order', 'unavailable'] as const
export type ArticleAvailability = (typeof ARTICLE_AVAILABILITIES)[number]
export const isArticleAvailability = (v: string | null | undefined): v is ArticleAvailability => (ARTICLE_AVAILABILITIES as readonly string[]).includes(v ?? '')

/** مراحل البناء لربط منتوجات المزوّد */
export const BUILD_STAGES = ['gros_oeuvre', 'second_oeuvre', 'finitions', 'equipements', 'amenagement'] as const
export type BuildStage = (typeof BUILD_STAGES)[number]
export const isBuildStage = (v: string | null | undefined): v is BuildStage => (BUILD_STAGES as readonly string[]).includes(v ?? '')

/** مجموعات ملفّ أعمال المعماري */
export const PORTFOLIO_CATEGORIES = ['maisons', 'villas', 'commerces', 'renovation', 'immeubles', 'interieur', 'autre'] as const
export type PortfolioCategory = (typeof PORTFOLIO_CATEGORIES)[number]
export const isPortfolioCategory = (v: string | null | undefined): v is PortfolioCategory => (PORTFOLIO_CATEGORIES as readonly string[]).includes(v ?? '')

/** دور المعماري في كلّ مشروع داخل ملفّ أعماله */
export const ARCHITECT_ROLES = ['avant_projet', 'etude', 'permis', 'execution', 'design_interieur', 'suivi'] as const
export type ArchitectRole = (typeof ARCHITECT_ROLES)[number]
export const isArchitectRole = (v: string | null | undefined): v is ArchitectRole => (ARCHITECT_ROLES as readonly string[]).includes(v ?? '')
export const cleanArchitectRoles = (picked: readonly string[]): ArchitectRole[] => ARCHITECT_ROLES.filter((r) => picked.includes(r))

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
  /** المستوى المجّاني: يظهر به الشريك المفعَّل بلا اشتراك — متى شغّله صاحب المشروع */
  is_free: boolean
  /** null = لكلّ المهن؛ وإلّا فالباك لهذه المهن وحدها */
  trades: string[] | null
  /** «مساحة إشهارية للّي يشري باك»: صاحب هذا الباك يظهر في الشريط الدوّار */
  has_banner: boolean
  /** ثمن العام دون أداء، يكتبه صاحب المشروع؛ null = 12 شهراً بثمن الشهر (ناقص التخفيض السنوي العامّ إن كُتب) */
  annual_price: number | null
  /** الطرق اللي يتباع بيها: بالشهر، بالعام — «هو يختار» (21/11/2026) */
  sells_monthly: boolean
  sells_annual: boolean
  /** جمهور الباك: مزوّدين (وشركات وبنوك)، معماريين (ومعماريين داخليين)، أو الكلّ */
  audience?: PackAudienceGroup
  /** سعة المزوّد: عدد الكاتالوجات، صور كلّ منتوج، والمشاريع المرجعية */
  max_catalogs?: number
  max_article_photos?: number
  max_ref_projects?: number
  /** سعة المعماري: المجموعات، المشاريع، وصور كلّ مشروع */
  max_collections?: number
  max_projects?: number
  max_project_photos?: number
  /** owner 10/12/2026: the months offered on a partner's FIRST subscription, after the paid ones (subscribe_partner) */
  welcome_free_months?: number
  /** the branches beyond the main place in the price, and each one more per month (null = the pack takes no more) */
  branches_included?: number
  branch_monthly_price?: number | null
  /** «بطاقات اللّبنة» مجّانية مع الباك (صاحب المشروع 12/12/2026: 1 / 2 / 4)؛ 0 = حتّى وحدة */
  free_cards?: number
  /** الخدمة الواضحة اللي تزيد مع الباك داخل ملفّ المشروع */
  service_ar?: string | null
  service_fr?: string | null
  /** سعر يُثبّت لاحقاً بعد التجربة (مثلاً Studio اللّبنة قبل تثبيت السعر) */
  price_on_request?: boolean
  /** «التجربة 3 شهور ببلاش» (14/12/2026): باك ما يتباعش، يبدا بـstart_partner_trial برك */
  is_trial?: boolean
}

/**
 * «الـ199 نخلّيو له إيليميتي — هو بطبيعته ليميتي»: كاتالوج بلا حدّ = أقصى ما يقبله قيد القاعدة.
 * مزوّدٌ واحد لا يبلغه؛ والصفحات تكتب «بلا حدّ» بدل الرقم.
 */
export const UNLIMITED_ARTICLES = 5000
/** «بلا حدّ»: NULL in the packs table, Infinity in memory (lib/pack-limits.ts, owner 10/12/2026), or the old 5000 */
export const isUnlimited = (maxArticles: number): boolean => !Number.isFinite(maxArticles) || maxArticles >= UNLIMITED_ARTICLES

/**
 * «نزيدو نجتهدو أكثر في لي باك باش ما نضيّعو حدّ» (صاحب المشروع، 19/11/2026).
 *
 * الباك يحكي بلغة من يقرؤه: المعماري لا يبيع «قطعاً في الكاتالوج» والبنك لا يرفع «صور أعماله».
 * أربعة جماهير: المزوّد (كلّ من له قطع في الكاتالوج)، المعماري، المعماري الداخلي، والبنك.
 */
export const PACK_AUDIENCES = ['catalogue', 'architect', 'interior', 'bank'] as const
export type PackAudience = (typeof PACK_AUDIENCES)[number]
export const packAudience = (trade: string | null | undefined): PackAudience =>
  trade === 'architecte' ? 'architect' : trade === 'architecteinterieur' ? 'interior' : trade === 'banque' ? 'bank' : 'catalogue'

/** من يظهر في «اختر معماريك»: المعماري، والمعماري الداخلي */
export const ARCHITECT_TRADES = ['architecte', 'architecteinterieur'] as const

/**
 * نوع فضاء الشريك (المرحلة 3، 21/11/2026): المزوّد يبيع موادّ ويجاوب على طلبات الأسعار؛ المعماري يعرض
 * تصاميمه ويستقبل الحرفاء اللي يختاروه؛ البنك يستقبل طلبات التمويل. كلّ واحد يشوف ما يخصّه وحده.
 */
export type PartnerSpace = 'supplier' | 'architect' | 'bank'
export const partnerSpaceOf = (trade: string | null | undefined): PartnerSpace =>
  trade === 'banque' ? 'bank' : (ARCHITECT_TRADES as readonly string[]).includes(trade ?? '') ? 'architect' : 'supplier'

/**
 * الفروع (04/12/2026): الشركات والبنوك عندهم مقرّات أخرى؛ المعماري لا («يخدم بالسافوار فير نتاعو»).
 * نفس القاعدة في `trade_has_branches` (ترحيل fourou).
 */
export const tradeHasBranches = (trade: string | null | undefined): boolean => partnerSpaceOf(trade) !== 'architect'

/**
 * كم فرع يتخلّص في الشهر: اللي فوق المحسوبين في الباك، وكان سوم الفرع مكتوب في الإعدادات برك
 * (فارغ ولّا صفر = بلاش). نفس حساب `subscribe_partner`.
 */
export function extraBranches(count: number, included: number, monthlyPrice: number | null): number {
  if (!monthlyPrice || monthlyPrice <= 0) return 0
  return Math.max(0, count - included)
}

/**
 * The branches of a pack (owner 10/12/2026: per pack, «Extra agency place 30 TND», per month): the ones billed for
 * `count` branches beyond the main place, and their price — null when none is billed. As subscribe_partner.
 */
export function packBranches(pack: Pick<Pack, 'branches_included' | 'branch_monthly_price'> | null | undefined, count: number): { count: number; monthlyPrice: number } | null {
  const price = pack?.branch_monthly_price ?? null
  const extra = extraBranches(count, pack?.branches_included ?? 0, price)
  return extra > 0 && price ? { count: extra, monthlyPrice: price } : null
}

/**
 * May the partner add one more branch on this pack? Within the ones included, or the pack bills each one more. No pack
 * (or the free level): none beyond the main place. The architects have no branches (tradeHasBranches).
 */
export const branchAllowed = (pack: Pick<Pack, 'branches_included' | 'branch_monthly_price'> | null | undefined, count: number): boolean =>
  count < (pack?.branches_included ?? 0) || (pack?.branch_monthly_price ?? 0) > 0

/** the partner's branches on his running pack: may he add one, and the paid packs that would let him */
export function branchState(packs: readonly Pack[], runningCode: string | null | undefined, count: number): { pack: Pack | null; can: boolean; others: Pack[] } {
  const pack = runningCode ? (packs.find((x) => x.code === runningCode) ?? null) : null
  const others = packs.filter((x) => x.is_active && !x.is_free && x.code !== pack?.code && branchAllowed(x, count))
  return { pack, can: branchAllowed(pack, count), others }
}

/**
 * The welcome months (owner 10/12/2026: «they pay one month and they get the 2 or 3 or 4 free»): on the partner's FIRST
 * subscription — none before it but cancelled ones — whatever its length. As subscribe_partner.
 */
export const welcomeMonths = (pack: Pick<Pack, 'welcome_free_months'> | null | undefined, subscriptions: readonly { status: string }[]): number =>
  subscriptions.every((s) => s.status === 'cancelled') ? Math.max(0, pack?.welcome_free_months ?? 0) : 0


/**
 * المهنة يبدّلها الشريك ما دام حسابه في الانتظار فقط. بعد القبول (ولّا الإيقاف) يبدّلها الفريق وحده: المهنة
 * تقرّر شكون ياخذ تليفون الحريف وشكون يتعدّى الفريق (السيكيوريتي، 24/11/2026).
 */
export const tradeLocked = (status: string | null | undefined): boolean => status !== 'pending'

/**
 * ملاءمة الباك للمهنة والجمهور:
 *   · `audience = 'architect'` ← المعماري والمعماري الداخلي
 *   · `audience = 'supplier'`  ← المزوّدون والشركات والبنوك
 *   · `audience = 'all'` أو غير محدّد ← للجميع
 */
export const packFits = (pack: Pick<Pack, 'trades' | 'audience'>, trade: string | null | undefined): boolean => {
  if (pack.audience && pack.audience !== 'all' && trade) {
    const isArch = (ARCHITECT_TRADES as readonly string[]).includes(trade)
    if (pack.audience === 'architect' && !isArch) return false
    if (pack.audience === 'supplier' && isArch) return false
  }
  return !pack.trades || pack.trades.length === 0 || !trade || pack.trades.includes(trade)
}

/** الباك معروض لهذا الجمهور؟ (صفحة الباكات العمومية: الزائر يختار جمهوره لا مهنته بالتدقيق) */
export const packFitsAudience = (pack: Pick<Pack, 'trades' | 'audience'>, audience: PackAudience): boolean => {
  if (pack.audience && pack.audience !== 'all') {
    const isArch = audience === 'architect' || audience === 'interior'
    if (pack.audience === 'architect' && !isArch) return false
    if (pack.audience === 'supplier' && isArch) return false
  }
  return !pack.trades || pack.trades.length === 0 || pack.trades.some((x) => packAudience(x) === audience)
}

/** سعة المزوّد والمعماري حسب الباك (مع حدود تحضيرية دنيا قبل الاشتراك) */
export const catalogAllowance = (pack: Pick<Pack, 'max_catalogs' | 'is_free'> | null): number =>
  pack && !pack.is_free ? Math.max(1, pack.max_catalogs ?? 2) : Math.max(1, pack?.max_catalogs ?? 1)

export const articlePhotoAllowance = (pack: Pick<Pack, 'max_article_photos' | 'is_free'> | null): number =>
  pack && !pack.is_free ? Math.max(4, pack.max_article_photos ?? 4) : 4

export const refProjectAllowance = (pack: Pick<Pack, 'max_ref_projects' | 'is_free'> | null): number =>
  pack && !pack.is_free ? Math.max(0, pack.max_ref_projects ?? 3) : Math.max(1, pack?.max_ref_projects ?? 1)

export const collectionAllowance = (pack: Pick<Pack, 'max_collections'> | null): number =>
  Math.max(2, pack?.max_collections ?? 2)

export const portfolioProjectAllowance = (pack: Pick<Pack, 'max_projects'> | null): number =>
  Math.max(6, pack?.max_projects ?? 6)

export const projectPhotoAllowance = (pack: Pick<Pack, 'max_project_photos'> | null): number =>
  Math.max(8, pack?.max_project_photos ?? 8)

/** رمز باكٍ جديد من اسمه الفرنسي: «Artisan Plus» ← «artisan-plus» (نفس قيد القاعدة) */
export const packCodeOf = (nameFr: string): string =>
  nameFr
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30)
    .replace(/-+$/g, '')

/**
 * «نصنع له باك نتاع شهر وباك نتاع عام وهو يختار» (صاحب المشروع، 21/11/2026). الشريك يختار في طلبه،
 * والفريق يثبّت المدّة عند القبول: بالشهر = شهر (يتجدّد)، بالعام = 12 شهراً.
 */
export const PERIODS = ['month', 'year'] as const
export type Period = (typeof PERIODS)[number]
export const isPeriod = (v: string | null | undefined): v is Period => (PERIODS as readonly string[]).includes(v ?? '')
export const periodMonths = (period: Period | null | undefined): number => (period === 'year' ? 12 : 1)

/** كيفاش يتباع الباك: المجّاني لا يتباع؛ المدفوع بالشهر، بالعام، أو الاثنين */
export const packPeriods = (pack: Pick<Pack, 'is_free' | 'sells_monthly' | 'sells_annual'>): Period[] =>
  pack.is_free ? [] : PERIODS.filter((x) => (x === 'month' ? pack.sells_monthly : pack.sells_annual))

export type LaunchOffer = { slots: number; used: number; rate: number; months: number }

/** عرض الانطلاق معلَن؟ شروطه مكتوبة، وبقيت أماكن */
export const launchOpen = (offer: LaunchOffer): boolean => offer.rate > 0 && offer.months > 0 && offer.used < offer.slots
export const launchLeft = (offer: LaunchOffer): number => Math.max(0, offer.slots - offer.used)

const m = (n: number): number => Math.round((Number.isFinite(n) ? n : 0) * 1000)
const d = (millimes: number): number => millimes / 1000
const pct = (base: number, rate: number): number => Math.round((base * Math.round(rate * 100)) / 10000)

/** الاشتراك «السنوي»: من هذا العدد من الأشهر فما فوق يُطبَّق تخفيضه (إن كُتبت نسبته في الإعدادات) */
export const ANNUAL_MONTHS = 12

export type DiscountKind = 'launch' | 'annual'
export type SubscriptionQuote = {
  /** owner 10/12/2026: the welcome months, after the paid ones, at 0 */
  freeMonths: number
  full: number
  discount: number
  /** الفروع الزايدة: العدد × سوم الشهر × الأشهر (بلا تخفيض) */
  branches: number
  ht: number
  vat: number
  ttc: number
  discountMonths: number
  kind: DiscountKind | null
}

/**
 * ما ستحمله الفاتورة — نفس حساب `subscribe_partner` في القاعدة، للعرض قبل التأكيد.
 * عرض الانطلاق على الأشهر الأولى وحدها؛ التخفيض السنوي على المدّة كلّها. لا يُجمعان:
 * الأكبر وحده. والأداء يُحسب على ما بعد التخفيض.
 */
export function quoteSubscription(
  monthlyPrice: number,
  months: number,
  vatRate: number,
  launch: { rate: number; months: number } | null,
  annualRate = 0,
  /** ثمن العام المكتوب للباك (وهو يتباع بالعام): يُطبَّق على السنين الكاملة، ويغلب النسبة العامّة */
  annualPrice: number | null = null,
  /** الفروع الزايدة وسوم الواحد في الشهر (04/12/2026)، بلا تخفيض */
  extra: { count: number; monthlyPrice: number } | null = null,
  /** the welcome months (welcomeMonths): nothing to pay, the end date after them */
  welcome = 0
): SubscriptionQuote {
  const full = m(monthlyPrice) * months
  let discountMonths = launch ? Math.min(months, launch.months) : 0
  let discount = launch ? pct(m(monthlyPrice) * discountMonths, launch.rate) : 0
  let kind: DiscountKind | null = launch ? 'launch' : null
  const annual =
    annualPrice !== null && months % 12 === 0 ? Math.max(0, full - m(annualPrice) * (months / 12)) : months >= ANNUAL_MONTHS && annualRate > 0 ? pct(full, annualRate) : 0
  if (annual > discount) {
    discount = annual
    discountMonths = months
    kind = 'annual'
  }
  const branches = extra && extra.count > 0 && extra.monthlyPrice > 0 ? m(extra.monthlyPrice) * extra.count * months : 0
  const ht = full - discount + branches
  const vat = pct(ht, vatRate)
  return { freeMonths: Math.max(0, welcome), full: d(full), discount: d(discount), branches: d(branches), ht: d(ht), vat: d(vat), ttc: d(ht + vat), discountMonths, kind }
}

/** ثمن العام المكتوب للباك إن كان يتباع بالعام؛ وإلّا null (الحساب يرجع للنسبة العامّة) */
export const annualPriceFor = (pack: Pick<Pack, 'annual_price' | 'sells_annual'>): number | null => (pack.sells_annual ? pack.annual_price : null)

/**
 * ما يدفعه الشريك دون أداء حسب اختياره، قبل عرض الانطلاق: شهر واحد، أو عام كامل (ثمن العام المكتوب،
 * وإلّا 12 شهراً ناقص التخفيض السنوي العامّ).
 */
export function periodPrice(pack: Pick<Pack, 'monthly_price' | 'annual_price' | 'sells_annual'>, period: Period, annualRate = 0): number {
  if (period === 'month') return pack.monthly_price
  return quoteSubscription(pack.monthly_price, 12, 0, null, annualRate, annualPriceFor(pack)).ht
}

/** صفحة الشريك العمومية: مرجعه بحروف صغيرة («frn-0003») */
export const partnerSlug = (ref: string): string => ref.toLowerCase()
export const refFromSlug = (slug: string): string | null => (/^frn-\d{4,}$/i.test(slug) ? slug.toUpperCase() : null)

/** اشتراكٌ جارٍ اليوم؟ `ends_on` أوّل يوم خارجه */
export const isRunning = (sub: { status: string; starts_on: string; ends_on: string }, today: string): boolean =>
  sub.status === 'active' && sub.starts_on <= today && today < sub.ends_on

/** `date + n months` as the database counts it (subscribe_partner): the same day, or the month's last (31/01 + 1 → 28/02) */
export function addMonthsIso(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const day = new Date(Date.UTC(y, m - 1 + months, 1))
  const last = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 0)).getUTCDate()
  day.setUTCDate(Math.min(d, last))
  return day.toISOString().slice(0, 10)
}

/**
 * A paid upgrade applies at once (owner, 09/12/2026: «paid Premium, the space still shows Essentiel»): a pack dearer
 * than the running one starts today and the running one stops that day. The same pack, or a cheaper one, waits for
 * the running one to end (a renewal). No running pack: anything starts today.
 */
export const upgradesNow = (next: Pick<Pack, 'code' | 'monthly_price' | 'price_on_request'>, running: Pick<Pack, 'code' | 'monthly_price' | 'price_on_request' | 'is_free'> | null | undefined): boolean =>
  !!running && next.code !== running.code && (running.is_free || (!running.price_on_request && (next.price_on_request || next.monthly_price > running.monthly_price)))

/** the reason kept on a pack an upgrade replaced, «upgrade → premium · 2026-12-09», and read back for the admin's list */
export const replacedReason = (pack: string, date: string): string => `upgrade → ${pack} · ${date}`
export const replacedOf = (reason: string | null | undefined): { pack: string; date: string } | null => {
  const m = /^upgrade → (\S+) · (\d{4}-\d{2}-\d{2})$/.exec(reason ?? '')
  return m ? { pack: m[1], date: m[2] } : null
}

/** the start the admin's forms propose: today for an upgrade (or nothing running), else the day the running pack ends */
export const proposedStart = (today: string, coveredUntil: string | null | undefined, upgrade: boolean): string =>
  !upgrade && coveredUntil && coveredUntil > today ? coveredUntil : today

/** the start proposed for each pack of the list (19/12/2026: the date follows the pack picked, not only the first one) */
export const proposedStarts = (
  today: string,
  coveredUntil: string | null | undefined,
  packs: readonly Pick<Pack, 'code' | 'monthly_price' | 'price_on_request'>[],
  running: Pick<Pack, 'code' | 'monthly_price' | 'price_on_request' | 'is_free'> | null | undefined
): Record<string, string> => Object.fromEntries(packs.map((x) => [x.code, proposedStart(today, coveredUntil, upgradesNow(x, running))]))

/**
 * «نكتب له شهر ويعطيني 2029 … ما فهمتهاش» (Saif 19/12/2026): what a new pack will do, said before the press. Its end;
 * the running pack it replaces that day (an upgrade, makeRoom); the pack it waits for (a renewal goes after the last
 * pack still to run); or that its dates fall on another pack, which the database refuses (pack_overlap).
 */
export type PeriodPlan = { end: string; replaces: string | null; waitsFor: { code: string; endsOn: string } | null; overlaps: boolean }
export function periodPlan(
  today: string,
  start: string,
  months: number,
  code: string,
  subscriptions: readonly { pack_code: string; status: string; starts_on: string; ends_on: string }[]
): PeriodPlan {
  const end = addMonthsIso(start, months)
  const ahead = subscriptions.filter((s) => s.status === 'active' && s.ends_on > today)
  const running = ahead.find((s) => isRunning(s, today)) ?? null
  // makeRoom: another pack starting before the running one ends takes its place (the same pack waits: a renewal)
  const replaced = running && running.pack_code !== code && start < running.ends_on ? running : null
  const others = ahead.filter((s) => s !== replaced)
  const overlaps = others.some((s) => start < s.ends_on && end > s.starts_on)
  const before = !overlaps && start > today ? others.find((s) => s.ends_on === start) : undefined
  return { end, replaces: replaced?.pack_code ?? null, waitsFor: before ? { code: before.pack_code, endsOn: before.ends_on } : null, overlaps }
}

/** «3 شهور بلاش» (Saif 19/12/2026): months of a real pack given with no invoice — 3 proposed, 12 at most (gift_partner_months) */
export const GIFT_MONTHS_DEFAULT = 3
export const GIFT_MONTHS_MAX = 12

/** «3 شهور» / «3 mois»: the Arabic count words (1 شهر, 2 شهرين, 3–10 شهور, 11+ شهر) */
export function monthsLabel(locale: 'ar' | 'fr', n: number): string {
  if (locale !== 'ar') return `${n} mois`
  if (n === 1) return 'شهر'
  if (n === 2) return 'شهرين'
  return n <= 10 ? `${n} شهور` : `${n} شهر`
}

/** رقم تونسي بثمانية أرقام ← «29 000 001». هنا لا في ملفّ المواطنين: فضاء الشريك لا يستورد منه شيئاً */
export const phoneLabel = (phone: string): string => (/^\d{8}$/.test(phone) ? `${phone.slice(0, 2)} ${phone.slice(2, 5)} ${phone.slice(5)}` : phone)

/** بلا باك جارٍ يحضّر الشريك صفحته بهذا العدد من الصور؛ الباك يرفعه. الافتراضي برك: الحقيقي في pack_settings.free_photos */
export const FREE_PHOTOS = 3

/**
 * كم صورة يرفع الشريك اليوم. بباكٍ مدفوع: حدّ باكه. بلا باك أو على المستوى المجّاني:
 * ما يحضّر به صفحته على الأقلّ — المجّاني قد يُظهر أقلّ، لكنّه لا يمنع التحضير.
 */
export const photoAllowance = (pack: { max_photos: number; is_free?: boolean } | null, free: number = FREE_PHOTOS): number =>
  pack && !pack.is_free ? pack.max_photos : Math.max(free, pack?.max_photos ?? 0)

// ───────────────────────────────────────────────── المتابعة: حتّى لا يُنسى أحد

/** عدد الأيّام من `from` إلى `to` (تاريخان ISO)؛ سالب إن كان `to` قبل `from` */
export const daysBetween = (from: string, to: string): number => {
  const day = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)))
  return Math.round((day(to) - day(from)) / 86_400_000)
}

/**
 * أين يقف الشريك من الباك — وما الذي ينتظره من الفريق:
 *   pending   حسابه ينتظر التفعيل: لا يظهر ولا يُشترك له قبله
 *   requested طلب باكاً (أو تجديداً) من فضائه وينتظر اتّصالاً
 *   ending    اشتراكه ينتهي داخل مهلة التنبيه، ولا اشتراك بعده
 *   ended     كان له اشتراك وانتهى (أو أُوقف) ولا شيء جارٍ
 *   never     مفعَّل، ولم يأخذ باكاً قطّ
 * من له اشتراك جارٍ بعيد النهاية، أو اشتراك مبرمج بعد الجاري، لا يُتابَع: null.
 */
export const FOLLOWUP_KINDS = ['requested', 'ending', 'pending', 'ended', 'never'] as const
export type FollowupKind = (typeof FOLLOWUP_KINDS)[number]

export function followupOf(
  partner: { status: string; requested_pack: string | null },
  subscriptions: readonly { status: string; starts_on: string; ends_on: string }[],
  today: string,
  noticeDays: number
): { kind: FollowupKind; date: string | null } | null {
  // حسابٌ ينتظر التفعيل وطلب باكاً: مكانه «الطلبات» — القبول يفعّله ويشترك له في نقرة (21/11/2026)
  if (partner.status === 'pending') return { kind: partner.requested_pack ? 'requested' : 'pending', date: null }
  if (partner.status !== 'active') return null
  const live = subscriptions.filter((s) => s.status === 'active')
  // آخر يوم مغطّى باشتراك جارٍ أو مبرمج
  const coveredUntil = live.filter((s) => s.ends_on > today).reduce<string | null>((max, s) => (max === null || s.ends_on > max ? s.ends_on : max), null)
  if (partner.requested_pack) return { kind: 'requested', date: coveredUntil }
  if (coveredUntil) return daysBetween(today, coveredUntil) <= noticeDays ? { kind: 'ending', date: coveredUntil } : null
  if (subscriptions.length === 0) return { kind: 'never', date: null }
  const lastEnd = subscriptions.reduce<string | null>((max, s) => (max === null || s.ends_on > max ? s.ends_on : max), null)
  return { kind: 'ended', date: lastEnd }
}

/**
 * ما يُقال للشريك نفسه عن اشتراكه: يقرب من نهايته (داخل المهلة، ولا اشتراك مبرمج بعده)،
 * أو انتهى ولا شيء جارٍ. اشتراكٌ أوقفته الإدارة بسبب لا يُعرض عليه «انتهى»: السبب قيل له.
 */
export type Renewal = { kind: 'soon'; date: string; daysLeft: number; pack_code: string } | { kind: 'ended'; date: string; pack_code: string }

export function renewalOf(subscriptions: readonly { status: string; pack_code: string; starts_on: string; ends_on: string }[], today: string, noticeDays: number): Renewal | null {
  const live = subscriptions.filter((s) => s.status === 'active')
  const latest = (rows: typeof live) => rows.reduce<(typeof live)[number] | null>((max, s) => (max === null || s.ends_on > max.ends_on ? s : max), null)
  const covering = latest(live.filter((s) => s.ends_on > today))
  if (covering) {
    const daysLeft = daysBetween(today, covering.ends_on)
    return daysLeft <= noticeDays ? { kind: 'soon', date: covering.ends_on, daysLeft, pack_code: covering.pack_code } : null
  }
  const last = latest(live)
  return last ? { kind: 'ended', date: last.ends_on, pack_code: last.pack_code } : null
}

/**
 * «الهديّة تمشي مع الشهر» (Saif 11/12/2026): كي تتلغى فاتورة اشتراك كان شايل أشهر الترحيب، الأشهر تمشي لأوّل اشتراك
 * يقعد (اللي يبدا الأوّل)، كيما subscribe_partner يعطيها لأوّل اشتراك: بعدد أشهر الباك متاعو، بعد الأشهر المخلّصة.
 * ما تتعطاش كان اللي قعد ما فيه حتّى واحد عندو هديّة، وكان التاريخ الجديد ما يدخلش في اللي بعدو (وإلّا تقعد كيما هي).
 */
export type WelcomeSub = { id: string; starts_on: string; months: number; free_months: number; pack_welcome: number }
export function welcomeHeir(cancelledFree: number, remaining: readonly WelcomeSub[]): { id: string; free_months: number; ends_on: string } | null {
  if (cancelledFree <= 0 || remaining.length === 0 || remaining.some((s) => s.free_months > 0)) return null
  const [first, next] = [...remaining].sort((a, b) => (a.starts_on < b.starts_on ? -1 : a.starts_on > b.starts_on ? 1 : 0))
  if (first.pack_welcome <= 0) return null
  const ends = addMonthsIso(first.starts_on, first.months + first.pack_welcome)
  if (next && next.starts_on < ends) return null
  return { id: first.id, free_months: first.pack_welcome, ends_on: ends }
}

// ── «التجربة 3 شهور ببلاش» (Saif 14/12/2026: «تعوّضها» ثمّ «إيه، ابدا») ─────────────────────────────────────────
// المزوّد يجرّب من نهار الفريق ينشر صفحتو؛ مرّة وحدة؛ بلا فاتورة وبلا تجديد أوتوماتيكي. القاعدة (start_partner_trial)
// هي اللي تحكم؛ هوني نفس القواعد باش الشاشات ما تعرضش زرّ ما يخدمش.

/** كود باك التجربة متاع المزوّدين والصنايعية (packs.is_trial) */
export const TRIAL_PACK = 'essai'
/** «ابدا، والمعماريين زادة» (Saif 19/12/2026): تجربة المعماريين، نسخة أصغر من Studio (عندهم مستوى مجّاني أكبر من تجربة المزوّد) */
export const TRIAL_PACK_ARCHITECT = 'essai-archi'
export const TRIAL_PACKS: readonly string[] = [TRIAL_PACK, TRIAL_PACK_ARCHITECT]
/** البنوك برك ما عندهمش تجربة (المعماريين عندهم من 19/12/2026) */
export const TRIAL_EXCLUDED_TRADES: readonly string[] = ['banque']
/** باك التجربة حسب النشاط: المعماري والمعماري الداخلي ← essai-archi، الباقي ← essai (كيما start_partner_trial) */
export const trialPackFor = (trade: string | null | undefined): string => ((ARCHITECT_TRADES as readonly string[]).includes(trade ?? '') ? TRIAL_PACK_ARCHITECT : TRIAL_PACK)
/** قبل ما توفى بقدّاش من يوم نبعثو التنبيه للشركة وللعون */
export const TRIAL_NOTICE_DAYS = 15

export const isTrialCode = (code: string | null | undefined): boolean => !!code && TRIAL_PACKS.includes(code)

/** ينجّم ياخذ التجربة: موش بنك، التجربة محلولة، وحتّى اشتراك قبل (الباك الملغى ما يتحسبش، أمّا التجربة ولو ملغاة تتحسب) */
export function trialEligible(trade: string | null | undefined, subscriptions: readonly { status: string; pack_code?: string }[], trialMonths: number): boolean {
  if (trialMonths < 1) return false
  if (!trade || TRIAL_EXCLUDED_TRADES.includes(trade)) return false
  return subscriptions.every((s) => s.status === 'cancelled' && !isTrialCode(s.pack_code))
}

/** آخر نهار صالح للتجربة (ends_on = أوّل نهار برّا) */
export const trialLastDay = (endsOn: string): string => {
  const d = new Date(`${endsOn}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 1)
  return d.toISOString().slice(0, 10)
}

/** التجارب اللي توفى في الـ15 يوم الجايين (مازالت جارية): هاذي اللي يتبعثلها التنبيه، مرّة لكلّ تجربة */
export function trialsEnding<T extends { pack_code: string; status: string; ends_on: string }>(subscriptions: readonly T[], today: string, days = TRIAL_NOTICE_DAYS): T[] {
  return subscriptions.filter((s) => isTrialCode(s.pack_code) && s.status === 'active' && s.ends_on > today && daysBetween(today, s.ends_on) <= days)
}
