// Swimming-pool option: a cost RANGE in dinars HT (agent 2, 14/12). Pure and server-safe, shared by the start form
// (/commencer) and Maison Éco. Our own wording. Model: a FIXED equipment cost (the equipment room: pump, filter,
// treatment) + a cost per m² of water (excavation, watertight concrete, waterproofing, finish, edges, underwater
// lighting) + the options. The fixed part is why a small pool costs more per m².
import { PRICE_EXCL_TAG, formatHT, formatRangeHT } from '@/lib/maison-eco/pricing'
import type { L } from '@/lib/maison-eco/types'

/**
 * EVERY pool price, dinars HT. Tunisian market references, Dec 2026 (BATIPRO via ProTunisie, Tuniscope); heating
 * unverified, needs 2–3 supplier quotes. Check: a concrete pool is 1 600–2 100 DT per m² of water on the market;
 * 4×8 grès cérame ≈ 55 900 (≈ 1 750/m²), 3×6 ≈ 35 600 (≈ 1 980/m²).
 * - equipment: the equipment room, once per pool (pump, sand filter, treatment, piping);
 * - perM2: per m² of water (excavation, watertight concrete tank, waterproofing, grès cérame finish, edges,
 *   underwater lighting, the deck around the pool);
 * - mosaicPerM2: extra per m² for a mosaic finish instead of grès cérame;
 * - heating: heat pump, once;
 * - overflowPerM2: extra per m² for an overflow edge (overflow channel + balance tank).
 */
export const POOL_PRICES = {
  equipment: 9500,
  perM2: 1450,
  mosaicPerM2: 150,
  heating: 8000,
  overflowPerM2: 450,
} as const

/** The estimate is shown as a range: ±12 % around the computed cost. */
export const POOL_SPREAD = 0.12

export type PoolSizeId = '3x6' | '4x8' | '5x10' | 'custom'
export type PoolFinish = 'mosaic' | 'porcelain'
/** null = no pool. l × w in metres (for a preset size they follow the preset). */
export type PoolChoice = { size: PoolSizeId; l: number; w: number; finish: PoolFinish; heating: boolean; overflow: boolean }

export const POOL_SIZES: { id: Exclude<PoolSizeId, 'custom'>; w: number; l: number }[] = [
  { id: '3x6', w: 3, l: 6 },
  { id: '4x8', w: 4, l: 8 },
  { id: '5x10', w: 5, l: 10 },
]
/** A custom side, in metres. */
export const POOL_SIDE = { min: 2, max: 15 } as const

export const DEFAULT_POOL: PoolChoice = { size: '4x8', l: 8, w: 4, finish: 'porcelain', heating: false, overflow: false }

export const POOL_TEXT = {
  want: { ar: 'نحبّ مسبح', fr: 'Je veux une piscine' },
  size: { ar: 'القياس', fr: 'Taille' },
  custom: { ar: 'قياس آخر', fr: 'Autre taille' },
  length: { ar: 'الطول', fr: 'Longueur' },
  width: { ar: 'العرض', fr: 'Largeur' },
  finish: { ar: 'التكسية', fr: 'Revêtement' },
  mosaic: { ar: 'فسيفساء', fr: 'Mosaïque' },
  porcelain: { ar: 'بورسلان', fr: 'Grès cérame' },
  options: { ar: 'زيادات', fr: 'Options' },
  heating: { ar: 'تسخين', fr: 'Chauffage' },
  overflow: { ar: 'حافة لا متناهية', fr: 'Débordement' },
  estimate: { ar: 'تقدير المسبح', fr: 'Estimation de la piscine' },
  perM2: { ar: 'للمتر المربّع', fr: 'le m²' },
  included: { ar: 'شنوّة داخل في التقدير', fr: 'Compris dans l’estimation' },
  factors: { ar: 'شنوّة يبدّل السوم', fr: 'Ce qui fait varier le prix' },
  note: {
    ar: 'المسبح الصغير يرجع أغلى للمتر: بيت المعدات (المضخة والفلتر والمعالجة) كلفة ثابتة مهما كان القياس.',
    fr: 'Une petite piscine revient plus cher au m² : le local technique (pompe, filtre, traitement) coûte le même prix quelle que soit la taille.',
  },
  market: { ar: 'تقدير حسب أسوام السوق في تونس، ديسمبر 2026', fr: 'Estimation selon les prix du marché tunisien, décembre 2026' },
  indicative: {
    ar: 'تقدير أوّلي، يتثبّت بعد ما نشوفو الأرض.',
    fr: 'Estimation indicative, confirmée après la visite du terrain.',
  },
  no: { ar: 'بلا مسبح', fr: 'Sans piscine' },
  title: { ar: 'المسبح', fr: 'La piscine' },
  house: { ar: 'الدار', fr: 'La maison' },
  total: { ar: 'المجموع', fr: 'Total' },
  /** owner 14/12: «the swimming pool is not getting into the calculations» → it is added INTO every total, on its own line */
  inTotal: { ar: 'داخل في المجموع، على سطر وحدو', fr: 'Compris dans le total, sur sa propre ligne' },
  /** the price per m² stays the house's only */
  perM2House: { ar: 'سوم المتر للدار', fr: 'Prix au m² de la maison' },
  houseOnly: { ar: 'الدار برك', fr: 'maison seule' },
  ofWhich: { ar: 'منها المسبح', fr: 'dont la piscine' },
} satisfies Record<string, L>

/** What the estimate covers, in our words. */
export const POOL_INCLUDED: L[] = [
  { ar: 'الحفر والحوض بالبيتون المحكم', fr: 'Terrassement et bassin en béton étanche' },
  { ar: 'عزل الماء', fr: 'Étanchéité' },
  { ar: 'التكسية', fr: 'Revêtement' },
  { ar: 'بيت المعدات (مضخة وفلتر)', fr: 'Local technique (pompe et filtre)' },
  { ar: 'التعقيم والمعالجة', fr: 'Traitement de l’eau' },
  { ar: 'الضوء تحت الماء والحواف', fr: 'Éclairage subaquatique et margelles' },
  { ar: 'الدالة اللي داير بالمسبح', fr: 'La plage autour du bassin' },
]

/** What moves the price. */
export const POOL_FACTORS: L[] = [
  { ar: 'المساحة والعمق والشكل', fr: 'La surface, la profondeur et la forme' },
  { ar: 'التسخين', fr: 'Le chauffage' },
  { ar: 'نوع التكسية', fr: 'Le type de revêtement' },
  { ar: 'الحافة اللامتناهية', fr: 'Le bord à débordement' },
]

/**
 * The pool of «المنزل الاقتصادي السريع»: its STRUCTURE only (Saif 16/12/2026: «خليه له كان gros œuvre… كان بعد يكمل
 * يفينيس على روحه… كل توسكي بيتون احنا نخدموه مع ليتاب هذي… واذا كان يحب يمشي يختار شنو مش يدخل لها وشنو الديكور
 * نتاعها تولي حسبة اخرى»; price «1250 HT» per m² of water). The digging, the reinforced-concrete tank (floor and walls)
 * and the concrete deck around it, at a FIXED price (not a range). Waterproofing, finish, equipment, lights and
 * decoration are another calculation. The house calculator (/simulateur, /commencer) keeps the full pool above.
 */
export const POOL_SHELL_PER_M2 = 1250
export const poolShellCost = (c: PoolChoice): number => Math.round(POOL_SHELL_PER_M2 * poolArea(c))
/** A choice as a structure-only pool: the size stays, the finish and the options go. */
export const asShell = (c: PoolChoice): PoolChoice => ({ ...c, finish: 'porcelain', heating: false, overflow: false })
export const POOL_SHELL_TEXT = {
  title: { ar: 'هيكل المسبح بالبيتون', fr: 'Gros œuvre de la piscine' },
  included: { ar: 'شنوّة داخل', fr: 'Compris' },
  excluded: {
    ar: 'موش داخل: عزل الماء، التكسية، المعدّات، الضوء والديكور. تكمّلهم إنتي من بعد، ولّا نحسبوهملك وحدهم.',
    fr: 'Non compris : étanchéité, revêtement, équipements, éclairage et décoration. Vous les terminez ensuite, ou nous les chiffrons à part.',
  },
} as const
export const POOL_SHELL_INCLUDED: L[] = [
  { ar: 'الحفر', fr: 'Le terrassement' },
  { ar: 'الحوض بالبيتون المسلّح: القاع والحيوط', fr: 'Le bassin en béton armé : fond et parois' },
  { ar: 'الدالة بالبيتون اللي داير بيه', fr: 'La plage en béton autour' },
]

/** The short tag next to the amounts (same as Maison Éco): «HT · بلا لوجستيك». */
export const POOL_TAG: L = PRICE_EXCL_TAG

const side = (n: number) => {
  const x = Number.isFinite(n) ? n : POOL_SIDE.min
  return Math.round(Math.min(POOL_SIDE.max, Math.max(POOL_SIDE.min, x)) * 10) / 10
}

/** The real sides of a choice: the preset's, or the custom ones clamped to 2–15 m (0.1 m steps). */
export function poolSides(c: PoolChoice): { l: number; w: number } {
  const preset = POOL_SIZES.find((p) => p.id === c.size)
  return preset ? { l: preset.l, w: preset.w } : { l: side(c.l), w: side(c.w) }
}

export const poolArea = (c: PoolChoice): number => {
  const { l, w } = poolSides(c)
  return Math.round(l * w * 10) / 10
}

export type PoolEstimate = {
  area: number
  /** The computed cost (the middle of the range). */
  cost: number
  low: number
  high: number
  /** cost / area, whole dinars. */
  perM2: number
  parts: { equipment: number; water: number; mosaic: number; heating: number; overflow: number }
}

const to100 = (n: number) => Math.round(n / 100) * 100

export function poolEstimate(c: PoolChoice, prices: typeof POOL_PRICES = POOL_PRICES): PoolEstimate {
  const area = poolArea(c)
  const parts = {
    equipment: prices.equipment,
    water: prices.perM2 * area,
    mosaic: c.finish === 'mosaic' ? prices.mosaicPerM2 * area : 0,
    heating: c.heating ? prices.heating : 0,
    overflow: c.overflow ? prices.overflowPerM2 * area : 0,
  }
  const cost = Math.round(parts.equipment + parts.water + parts.mosaic + parts.heating + parts.overflow)
  return {
    area,
    cost,
    low: to100(cost * (1 - POOL_SPREAD)),
    high: to100(cost * (1 + POOL_SPREAD)),
    perM2: Math.round(cost / area),
    parts,
  }
}

const num = (n: number, locale: 'ar' | 'fr') => (locale === 'fr' ? String(n).replace('.', ',') : String(n))

/** «من 44 000 إلى 56 000 د.ت HT» / «De 44 000 à 56 000 DT HT». */
export const poolRangeText = (e: PoolEstimate, locale: 'ar' | 'fr') => formatRangeHT(e.low, e.high, locale)
/** «≈ 1 575 د.ت HT للمتر المربّع» / «≈ 1 575 DT HT le m²». */
export const poolPerM2Text = (e: PoolEstimate, locale: 'ar' | 'fr') => `≈ ${formatHT(e.perM2, locale)} ${POOL_TEXT.perM2[locale]}`

/** «4 × 8 م (32 م²)» / «4 × 8 m (32 m²)». */
export function poolSizeText(c: PoolChoice, locale: 'ar' | 'fr'): string {
  const { l, w } = poolSides(c)
  const u = locale === 'ar' ? 'م' : 'm'
  // «4 × 8» isolated left-to-right, or Arabic shows «8 × 4» (audit 17/12/2026)
  const size = `${num(w, locale)} × ${num(l, locale)}`
  return `${locale === 'ar' ? `\u2066${size}\u2069` : size} ${u} (${num(poolArea(c), locale)} ${u}²)`
}

/** One line for a summary or a request note: size · finish · options · range; «بلا مسبح» when null. */
export function describePool(c: PoolChoice | null, locale: 'ar' | 'fr'): string {
  if (!c) return POOL_TEXT.no[locale]
  const sep = locale === 'ar' ? '، ' : ', '
  const opts = [c.heating ? POOL_TEXT.heating[locale] : '', c.overflow ? POOL_TEXT.overflow[locale] : ''].filter(Boolean).join(sep)
  return [poolSizeText(c, locale), POOL_TEXT[c.finish][locale], opts, poolRangeText(poolEstimate(c), locale)].filter(Boolean).join(' · ')
}

/** One line for a fast-house request: «4 × 8 م (32 م²) · هيكل المسبح بالبيتون · 40 000 د.ت HT». */
export function describePoolShell(c: PoolChoice, locale: 'ar' | 'fr'): string {
  return [poolSizeText(c, locale), POOL_SHELL_TEXT.title[locale], formatHT(poolShellCost(c), locale)].join(' · ')
}

/** A stored value (browser memory, URL) back to a valid choice, or null. */
export function parsePool(x: unknown): PoolChoice | null {
  if (!x || typeof x !== 'object') return null
  const o = x as Partial<PoolChoice>
  const size: PoolSizeId = o.size === '3x6' || o.size === '4x8' || o.size === '5x10' || o.size === 'custom' ? o.size : DEFAULT_POOL.size
  const preset = POOL_SIZES.find((p) => p.id === size)
  return {
    size,
    l: preset ? preset.l : side(Number(o.l)),
    w: preset ? preset.w : side(Number(o.w)),
    finish: o.finish === 'mosaic' ? 'mosaic' : 'porcelain',
    heating: o.heating === true,
    overflow: o.overflow === true,
  }
}

/**
 * The pool in a link (the house calculator, /simulateur): `h_pool=4x8-m-h` = width × length, finish (m = mosaic,
 * p = grès cérame), then -h heating, -o overflow. The `h_` name travels with the calculator's own fields through every
 * link, the consultation booking and «ابعثلنا» (lib/consultation.ts, lib/journey.ts accept `h_[a-z]` keys and
 * `[A-Za-z0-9_.-]` values), and the price calculation ignores it (choicesFromRecord reads its own keys only).
 */
export const POOL_PARAM = 'h_pool'

export function poolToParam(c: PoolChoice): string {
  const { l, w } = poolSides(c)
  return [`${w}x${l}`, c.finish === 'mosaic' ? 'm' : 'p', c.heating ? 'h' : '', c.overflow ? 'o' : ''].filter(Boolean).join('-')
}

export function poolFromParam(v: string | null | undefined): PoolChoice | null {
  const m = /^(\d{1,2}(?:\.\d)?)x(\d{1,2}(?:\.\d)?)-([pm])((?:-[ho]){0,2})$/.exec(v ?? '')
  if (!m) return null
  const w = Number(m[1])
  const l = Number(m[2])
  const preset = POOL_SIZES.find((p) => p.w === w && p.l === l)
  return parsePool({ size: preset?.id ?? 'custom', l, w, finish: m[3] === 'm' ? 'mosaic' : 'porcelain', heating: m[4].includes('-h'), overflow: m[4].includes('-o') })
}

/** The pool's middle amount: the midpoint of its range (Maison Éco uses the same). */
export const poolMid = (e: PoolEstimate): number => (e.low + e.high) / 2

/**
 * What the pool adds to a house total shown HT or TTC (VAT in %, e.g. 19): its middle (added to the total) and its
 * range (added min to min, max to max). Zero when there is no pool. The house's per-m² price never includes it.
 */
export function poolAdd(c: PoolChoice | null | undefined, mode: 'ht' | 'ttc', vatPercent: number): { mid: number; low: number; high: number } {
  if (!c) return { mid: 0, low: 0, high: 0 }
  const e = poolEstimate(c)
  const k = mode === 'ttc' ? 1 + vatPercent / 100 : 1
  const r = (n: number) => Math.round(n * k * 1000) / 1000
  return { mid: r(poolMid(e)), low: r(e.low), high: r(e.high) }
}

/** The tag after a total that holds the pool: «HT · بلا لوجستيك» (or «TTC · …» on a site that shows TTC), the pool's own tag. */
export const poolTotalTag = (mode: 'ht' | 'ttc', locale: 'ar' | 'fr'): string =>
  mode === 'ht' ? POOL_TAG[locale] : locale === 'fr' ? 'TTC · hors logistique' : 'TTC · بلا لوجستيك'
