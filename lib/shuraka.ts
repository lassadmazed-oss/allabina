import type { Locale } from '@/lib/i18n'
import type { LbinaCat, LbinaStage } from '@/lib/lbina'
import type { Trade } from '@/lib/partners'

/**
 * «شركاء اللّبنة» (05/12/2026) — الواجهة اللي بعثها صاحب المشروع (code_artifact.html) على معطياتنا الحقيقية.
 *
 * قراراتو (05/12/2026): الخريطة بـ Leaflet ودبّوس لكلّ شركة (الشريك ولّا الإدارة يحطّو)، «الامتياز» تكتبو الإدارة
 * برك، وتبويب الاعتماد بلا تقييمات (ما عندناش تقييمات حقيقية بعد). الشركات العشرين المكتوبة في ملفّو ما تتنقلش:
 * الدليل يبقى من النظرة partner_directory وحدها.
 *
 * هنا الحاجات الصافية (بلا قاعدة): المجموعات الكبار، الربط ببرنامج «لبنة بلبنة»، الهاتف والخريطة.
 */

/** المجموعات الكبار فوق الدليل (أزرار ملفّو). «هندسة مدنية وقيس أراضي» ما عندهاش صنف عندنا بعد: ما تبانش */
export const PARTNER_GROUPS = ['fournisseurs', 'architectes', 'beton', 'banques'] as const
export type PartnerGroup = (typeof PARTNER_GROUPS)[number]
export const isPartnerGroup = (v: string | undefined | null): v is PartnerGroup => !!v && (PARTNER_GROUPS as readonly string[]).includes(v)

const GROUP_TRADES: Readonly<Record<Exclude<PartnerGroup, 'fournisseurs'>, readonly Trade[]>> = {
  architectes: ['architecte', 'architecteinterieur'],
  beton: ['beton', 'prefabrique'],
  banques: ['banque'],
}

/** مجموعة الصنف: كلّ صنف ما هوش معماري ولا بيطون ولا بنك = مزوّد (كيف ملفّو: الجليز، الحديد، الإسمنت… مع بعضهم) */
export function groupOf(trade: Trade): PartnerGroup {
  for (const [group, trades] of Object.entries(GROUP_TRADES) as [PartnerGroup, readonly Trade[]][]) if (trades.includes(trade)) return group
  return 'fournisseurs'
}

/**
 * «شركاؤنا» (/partenaires، صاحب المشروع 09/12/2026: «separate the partners: the architects, the …, different sections»):
 * أربع عائلات، كلّ وحدة قسم في الصفحة. فوق المجموعات (groupOf) برك: المعماريين والتمويل كيما هوما، والمزوّدين يتقسمو
 * «موادّ وتشطيب» (اللي يبيع الموادّ والقطع) و«صنايعية وورشات» (اللي يصنع ولّا يركّب عندك). الفرز والخريطة
 * (/partenaires/filtre) يقعدو بالمجموعات كيف قبل.
 */
export const PARTNER_FAMILIES = ['architectes', 'materiaux', 'ateliers', 'financement'] as const
export type PartnerFamily = (typeof PARTNER_FAMILIES)[number]

/**
 * تصويرة العائلة لشريك ما عندوش تصويرة (المنسّق 10/12/2026: «a partner without logo or photo gets the trade's picture, not
 * a letter»؛ «the financing card shows an empty grey photo»): من تصاور الموقع (public/ds/images/px)، موش خدمة الشريك —
 * فما تدخلش في شريط «من خدمة شركائنا» (تصاور حقيقية برك).
 */
/** أيقونة العائلة (عناوين /partenaires و«شركاؤنا» في الصفحة الأولى) */
export const FAMILY_ICON: Record<PartnerFamily, string> = { architectes: 'blueprint', materiaux: 'bricks', ateliers: 'toolbox', financement: 'wallet' }

export const FAMILY_ART: Record<PartnerFamily, string> = {
  architectes: '/ds/images/px/proj-house-480.webp',
  materiaux: '/ds/images/px/tiles-trad-480.webp',
  ateliers: '/ds/images/px/chantier-1-480.webp',
  financement: '/ds/images/px/immeuble-480.webp',
}

/** اللي يصنع ولّا يركّب في الحضيرة (ورشة، صنايعي، مركّب) — الباقي من المزوّدين «موادّ وتشطيب» */
const WORKSHOP_TRADES: ReadonlySet<Trade> = new Set<Trade>([
  'menuiserie',
  'aluminium',
  'pvc',
  'vitrerie',
  'fer',
  'portails',
  'gardecorps',
  'blindees',
  'volets',
  'clotures',
  'dressing',
  'cuisine',
  'jardin',
  'piscine',
  'etancheite',
  'electricite',
  'climatisation',
  'chauffage',
  'tuyauterie',
  'assainissement',
  'ventilation',
  'solaire',
  'securite',
  'domotique',
  'ascenseur',
  'incendie',
  'fauxplafond',
  'couverture',
])

export function familyOf(trade: Trade): PartnerFamily {
  const group = groupOf(trade)
  if (group === 'architectes') return 'architectes'
  if (group === 'banques') return 'financement'
  return WORKSHOP_TRADES.has(trade) ? 'ateliers' : 'materiaux'
}

/**
 * صنف الشريك ← أصناف الكاتالوج اللي في مراحل «لبنة بلبنة» (stage.cats). الربط الواضح برك: صنف ما عندوش مرحلة
 * بأصنافها (الحديد، الإسمنت…) ما يتربطش — ما نخترعوش.
 */
const TRADE_CATS: Partial<Record<Trade, readonly LbinaCat[]>> = {
  menuiserie: ['portes'],
  blindees: ['portes'],
  aluminium: ['fenetres'],
  pvc: ['fenetres'],
  vitrerie: ['fenetres'],
  volets: ['fenetres'],
  revetement: ['revetement-sol', 'faience'],
  marbre: ['revetement-sol'],
  parquet: ['revetement-sol'],
  eclairage: ['eclairage'],
  cuisine: ['cuisine'],
  sanitaire: ['sanitaire'],
  salledebain: ['sanitaire'],
  peinture: ['peinture'],
  decoration: ['peinture'],
  jardin: ['jardin'],
  mobilier: ['mobilier'],
}

/** مراحل البرنامج اللي يخدم فيها هالشريك: المعماري والبنك بـ «شكون يتدخّل»، الباقي بأصناف الكاتالوج */
export function stagesForTrade(trade: Trade, stages: readonly LbinaStage[]): number[] {
  if (trade === 'architecte' || trade === 'architecteinterieur') return stages.filter((s) => s.who.includes('architecte')).map((s) => s.id)
  if (trade === 'banque') return stages.filter((s) => s.who.includes('banque')).map((s) => s.id)
  const cats = TRADE_CATS[trade] ?? []
  return stages.filter((s) => s.cats.some((c) => cats.includes(c))).map((s) => s.id)
}

/** مرحلة قطعة من الكاتالوج: المراحل اللي فيها صنفها (category_code = LbinaCat) */
export function stagesForCategory(category: string, stages: readonly LbinaStage[]): LbinaStage[] {
  return stages.filter((s) => (s.cats as readonly string[]).includes(category))
}

/** «01 · 15 · 18» — أرقام المراحل بزوز أرقام */
export const stageList = (ids: readonly number[]): string => ids.map((id) => String(id).padStart(2, '0')).join(' · ')

/** الأرقام الثمانية متاع رقم تونسي (بلا 216 وبلا فراغات)، ولّا null */
export function localDigits(phone: string | null | undefined): string | null {
  const digits = (phone ?? '').replace(/\D/g, '')
  const local = digits.length === 11 && digits.startsWith('216') ? digits.slice(3) : digits
  return /^\d{8}$/.test(local) ? local : null
}

/**
 * واتساب (ملفّو، 05/12/2026): على نفس الرقم العمومي برك — الرقم يبان كي الباك فيه «الهاتف» (partner_directory).
 * الجوّال التونسي برك (2، 4، 5، 9): الثابت (7…، 3…) ما فيهوش واتساب.
 * قبل: «لا بريد ولا واتساب» كان اختياري أنا (23/11)؛ من 04/12 قرارو: الحريف والشركة مباشرة، «نسهلوها لو ماكسيموم».
 */
export function whatsappOf(phone: string | null | undefined): string | null {
  const local = localDigits(phone)
  return local && /^[2459]/.test(local) ? `216${local}` : null
}

/** حدود تونس تقريباً — نفس شرط الترحيل */
export const inTunisia = (lat: number, lng: number): boolean => lat >= 30 && lat <= 38 && lng >= 7 && lng <= 12

const round5 = (n: number): number => Math.round(n * 1e5) / 1e5

/**
 * الدبّوس من النموذج: الزوز فارغين = نحّاه (null)، الزوز أرقام في تونس = البلاصة، غير هكّا = «invalid».
 * الفاصلة العشرية تتقبل («34,74»).
 */
export function parsePin(rawLat: unknown, rawLng: unknown): { lat: number; lng: number } | null | 'invalid' {
  const a = String(rawLat ?? '').trim().replace(',', '.')
  const b = String(rawLng ?? '').trim().replace(',', '.')
  if (a === '' && b === '') return null
  const lat = Number(a)
  const lng = Number(b)
  if (a === '' || b === '' || !Number.isFinite(lat) || !Number.isFinite(lng) || !inTunisia(lat, lng)) return 'invalid'
  return { lat: round5(lat), lng: round5(lng) }
}

/** «افتح الاتجاهات»: رابط الخريطة اللي حطّاه، وإلّا من الدبّوس */
export function directionsHref(row: { maps_url: string | null; lat: number | null; lng: number | null }): string | null {
  if (row.maps_url) return row.maps_url
  if (row.lat !== null && row.lng !== null) return `https://www.google.com/maps/search/?api=1&query=${row.lat},${row.lng}`
  return null
}

/** الامتياز باللغة: الفرنسية كي تكون، وإلّا الأصل */
export function perkIn(locale: Locale, row: { perk_label: string | null; perk_text: string | null; perk_label_fr: string | null; perk_text_fr: string | null }): { label: string | null; text: string | null } {
  if (locale === 'fr') return { label: row.perk_label_fr || row.perk_label, text: row.perk_text_fr || row.perk_text }
  return { label: row.perk_label, text: row.perk_text }
}

/**
 * بلايص الخريطة (أزرار ملفّو): الوسط والتقريب. «تونس الكلّ» = على قدّ الدبابيس.
 * الأسماء في القاموس (shuraka.map.regions).
 */
export const MAP_REGIONS = [
  { code: 'sfax', lat: 34.747, lng: 10.76, zoom: 12 },
  { code: 'tunis', lat: 36.806, lng: 10.181, zoom: 11 },
  { code: 'sahel', lat: 35.825, lng: 10.636, zoom: 10 },
  { code: 'gabes', lat: 33.881, lng: 10.098, zoom: 9 },
] as const
export type MapRegion = (typeof MAP_REGIONS)[number]['code']

/** وسط تونس وتقريبها كي ما فمّا حتّى دبّوس */
export const TUNISIA_VIEW = { lat: 34.95, lng: 10.45, zoom: 7 } as const

/**
 * صور الخريطة: OpenStreetMap (tile.openstreetmap.org)، بلا مفتاح ولا حساب. سيرفر برّاني — في الـ CSP
 * (next.config.mjs) img-src. ملفّو كان على CARTO Voyager، أما CARTO ولّى يطلب مفتاح (API key) لكلّ موقع
 * (05/12/2026: المربّعات ترجع «API KEY REQUIRED»). شروط OSM: الإسناد ظاهر، وما نحمّلوش المربّعات بالجملة.
 * كي يكبر الزوّار ولّا يحبّ شكل آخر: مزوّد بمفتاح (MapTiler، CARTO…) يتبدّل من هنا ومن الـ CSP برك.
 */
export const MAP_TILES = {
  url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  origin: 'https://tile.openstreetmap.org',
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
  maxZoom: 19,
} as const

/** دبّوس على الخريطة العمومية: اللي يلزم برك (الاسم والعنوان يتكتبو نصّاً، موش HTML) */
export type MapPin = {
  slug: string
  name: string
  trade: string
  icon: string
  lat: number
  lng: number
  place: string
  address: string | null
  phone: string | null
  href: string
}
