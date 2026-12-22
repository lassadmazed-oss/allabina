// «المنزل الاقتصادي السريع»: the houses on the site (Saif 17/12/2026, the models by plot size: «نعملوا برشا موديلات…
// على قياسات متاع دي تيران… ونعملوا نفس اللي خدمناه في الاكزامبل متاع ميزون ايكونومي رابيد»). One list for the page,
// its popup, the home page, the request and the catalogue's «دارك»: «باب البحر» (the example house of 15/12, drawn by
// code) first, then the houses of slices 1 and 2 (pictures made in Gemini, plan as a picture), by kind then by size.
//
// His rules (17/12/2026):
// - the price per built m² comes from the admin's rates since 22/12/2026 (the block +5 %, lib/maison-eco/rates.ts), no fixed 690;
// - delivery: plain-pied 60 days, one floor 90, R+2 / villas / palaces from 120 to 180 days; a plain-pied villa 60 days
//   like any plain-pied house («الفيلا الأرضي 60 يوم», 17/12 evening);
// - every slab in poutrelles + entrevous, straight lines only (no curved openings), residential districts only, no immeubles;
// - a pool is its concrete structure only, 1 250 DT HT per m² of water (16/12); a pool house is priced like the house.
import { designById } from './catalog'
import { galleryOf, interiorOf, moreStageOf, picture, stagesOf, viewsOf, ROOMS_SHOWN, STAGES, type AnyStage, type ExtraView, type Img, type MoreStage, type Stage } from './images'
import type { EcoRates } from './rates'
import type { Design, L } from './types'

/** The kinds of house, in the order of the filter: plain-pied, one floor, two floors, villa, palace. */
export const HOUSE_TYPES = ['rdc', 'r1', 'r2', 'villa', 'palais'] as const
export type HouseType = (typeof HOUSE_TYPES)[number]

export type Days = { min: number; max: number }

/** Delivery of the semi-finished house per kind (Saif 17/12/2026). */
export const DAYS: Record<HouseType, Days> = {
  rdc: { min: 60, max: 60 },
  r1: { min: 90, max: 90 },
  r2: { min: 120, max: 180 },
  villa: { min: 120, max: 180 },
  palais: { min: 120, max: 180 },
}

/** What the page's top says (Saif 22/12/2026: «ديما ما بين 60 و90 يوم»): plain-pied to one floor; the others on their card. */
export const TOP_DAYS: Days = { min: DAYS.rdc.min, max: DAYS.r1.max }

/**
 * «60 يوم», «بين 120 و180 يوم» / «60 jours», «120 à 180 jours»; short: «120 لـ180 يوم» / «120–180 j». In Arabic a word
 * stands between the two numbers, never a dash (in a right-to-left line «120–180» shows as «180–120»).
 */
export function formatDays(d: Days, locale: 'ar' | 'fr', short = false): string {
  if (d.min === d.max) return locale === 'ar' ? `${d.min} يوم` : short ? `${d.min} j` : `${d.min} jours`
  if (short) return locale === 'ar' ? `${d.min} لـ${d.max} يوم` : `${d.min}–${d.max} j`
  return locale === 'ar' ? `بين ${d.min} و${d.max} يوم` : `${d.min} à ${d.max} jours`
}

/** «الهيكل جاهز في 60 يوم» / «Gros œuvre livré en 60 jours»: the last selling point of every house. */
const daysPoint = (d: Days): L => ({
  ar: d.min === d.max ? `الهيكل جاهز في ${d.min} يوم` : `الهيكل جاهز بين ${d.min} و${d.max} يوم`,
  fr: `Gros œuvre livré en ${formatDays(d, 'fr')}`,
})

/** «قدّاش قياس أرضك؟»: the plot sizes of the filter, in m² (a house sits in the range of its plot). */
export const PLOTS = [
  { id: 'p250', min: 0, max: 250 },
  { id: 'p600', min: 250, max: 600 },
  { id: 'p1200', min: 600, max: 1200 },
  { id: 'pmax', min: 1200, max: Infinity },
] as const
export type PlotId = (typeof PLOTS)[number]['id']

/** A room shown inside a house (the example house shows four, the others three). */
export type HouseRoom = 'salon' | 'cuisine' | 'chambre' | 'sdb' | 'manger' | 'hall' | 'entree'
/** A finished picture: the front from the street, another side, from above, or a room. */
export type HousePic = { v: 'ext' | ExtraView | 'ciel' | HouseRoom; img: Img }

export type House = {
  id: string
  name: L
  tagline: L
  /** its look, in a few words («كاليفورني» / «Californien») */
  look: L
  type: HouseType
  /** built m², priced per m² (lib/maison-eco/rates.ts) */
  size: number
  levels: 1 | 2 | 3
  /** apartments (one per level on the R+2 house); bedrooms and bathrooms are the totals */
  units: number
  bedrooms: number
  bathrooms: number
  /** the plot it is drawn on, metres */
  plot: { w: number; h: number }
  /** the pool in its pictures (metres of water), priced as a concrete structure; the client can remove or change it */
  pool: { l: number; w: number } | null
  /** a built annex priced per m² like the house (Kerkennah's pool house) */
  annex: { name: L; m2: number } | null
  days: Days
  highlights: L[]
  /** the plan drawn by code (the example house), else null */
  design: Design | null
  /** the plan as a picture (the houses of 17/12), else null */
  plan: Img | null
  /** the card's picture */
  cover: Img
  /** the build, step by step (illustrations), from the trenches to the state he receives */
  steps: { stage: AnyStage; img: Img }[]
  /** the step where he receives it («هوني تتسلّمها») */
  delivered: AnyStage
  outside: HousePic[]
  inside: HousePic[]
}

/** The m² of its plot. */
export const plotArea = (h: Pick<House, 'plot'>): number => h.plot.w * h.plot.h

/** The plot range a house belongs to. */
export const plotOf = (h: Pick<House, 'plot'>): PlotId => {
  const a = plotArea(h)
  return (PLOTS.find((p) => a > p.min && a <= p.max) ?? PLOTS[PLOTS.length - 1]).id
}

/** The price per m² of a house: its number of levels decides (lib/maison-eco/rates.ts). */
export const rateOf = (h: Pick<House, 'levels'>, rates: EcoRates): number => rates[h.levels]

/** The house's own price: its built m² (+ its annex) × its rate, HT, without the pool. */
export const houseCost = (h: Pick<House, 'size' | 'annex' | 'levels'>, rates: EcoRates): number => Math.round((h.size + (h.annex?.m2 ?? 0)) * rateOf(h, rates))

/** The example house's step pictures (his real site photos), shared as illustrations by the houses of 17/12. */
const example = (stage: Stage): Img => {
  const found = stagesOf('medina', 1)?.find((s) => s.stage === stage)
  if (!found) throw new Error(`maison-eco: missing example step ${stage}`)
  return found.img
}
const FOUNDATIONS: Stage[] = ['fouille', 'semelle', 'soubassement', 'dallage', 'bloc', 'dalle', 'reseaux']

/**
 * The houses whose build steps were made for them, in public/maison-eco/terrains/<id>/stages/<stage> (+ -480/-960):
 * the same plot and camera as their ext-1, from the trenches to the structure that becomes the finished house.
 * Saif 18/12/2026: «الديار الكل تخدم لهم نفس البروسيدير اللي خدمناهم ل100 مترو» (Djerba first as the example, then
 * the others by batches he sees before they go out). The houses not in here still show the example house's steps.
 */
export const OWN_STEPS: ReadonlySet<string> = new Set<string>([
  'djerba-350',
  // batch A, 18/12: the four houses on the home page
  'bab-souika-80',
  'dougga-160',
  'tabarka-220',
  'ksar-el-ouard-900',
  // batch B, 19/12
  'bab-el-khadra-60',
  'kelibia-260',
  'kerkennah-450',
  'utique-270',
  'mactaris-240',
  // batch C, 19/12: bab-saadoun, bab-menara, sbeitla, bulla-regia
  'bab-saadoun-70',
  'bab-menara-120',
  'sbeitla-140',
  'bulla-regia-200',
  // batch D, 19/12: the last four (the pool step is seen from the garden side)
  'hammamet-150',
  'mahdia-180',
  'bizerte-230',
  'ksar-kheireddine-600',
])

/** The steps of a house of 17/12 by its levels and its pool; it is received with its walls rendered inside. */
function stepsFor(id: string, levels: 1 | 2 | 3, pool: boolean): { steps: House['steps']; delivered: AnyStage } {
  const list: AnyStage[] = [...FOUNDATIONS]
  if (levels === 1) list.push('enduit-ext')
  else if (levels === 2) list.push('r1-etage', 'r1-escalier', 'r1-gros-oeuvre', 'r1-enduit')
  else list.push('r1-escalier', 'r2-gros-oeuvre')
  if (pool) list.push('piscine-coque')
  list.push('enduit-int')
  if (levels === 1) list.push('acrotere')
  const shared = (stage: AnyStage): Img => ((STAGES as readonly string[]).includes(stage) ? example(stage as Stage) : moreStageOf(stage as MoreStage))
  const own = OWN_STEPS.has(id)
  const steps = list.map((stage) => ({ stage, img: own ? picture(`terrains/${id}/stages/${stage}`) : shared(stage) }))
  return { steps, delivered: levels === 1 ? 'acrotere' : 'enduit-int' }
}

/** «باب البحر», the example house of 15/12/2026 (catalogue design 100-medina, drawn by code). */
function exampleHouse(): House {
  const d = designById('100-medina')
  if (!d) throw new Error('maison-eco: the example house 100-medina is missing')
  const steps = (stagesOf(d.style, d.levels) ?? []).filter((s) => s.stage !== 'maquette')
  const days = DAYS.rdc
  return {
    id: d.id,
    name: d.name,
    tagline: d.tagline,
    look: { ar: 'عصرية', fr: 'Moderne' },
    type: 'rdc',
    size: d.size,
    levels: 1,
    units: 1,
    bedrooms: d.bedrooms,
    bathrooms: d.bathrooms,
    plot: { w: 12, h: 20 },
    pool: null,
    annex: null,
    days,
    // its old «60 to 90 days» point gives way to its own delivery (Saif 17/12/2026: plain-pied 60 days)
    highlights: [...d.highlights.filter((h) => !h.fr.startsWith('Gros œuvre livré')), daysPoint(days)],
    design: d,
    plan: null,
    cover: steps.find((s) => s.stage === 'bloc')?.img ?? galleryOf(d)[0],
    steps,
    delivered: 'acrotere',
    outside: [{ v: 'ext', img: galleryOf(d)[0] }, ...viewsOf(d.style, d.levels).map(({ view, img }) => ({ v: view, img }))],
    inside: ROOMS_SHOWN.map((r) => ({ v: r, img: interiorOf(r, d.mood) })),
  }
}

type Spec = Omit<House, 'days' | 'design' | 'plan' | 'cover' | 'steps' | 'delivered' | 'outside' | 'inside' | 'highlights'> & {
  highlights: L[]
  /** its own delivery when it is not its kind's (a plain-pied villa: 60 days) */
  days?: Days
  /** the three rooms of int-1..3 */
  rooms: [HouseRoom, HouseRoom, HouseRoom]
  /** the plan picture's height at 1344 wide (one is drawn tall) */
  planH?: number
}

/** A house of 17/12: its pictures in public/maison-eco/terrains/<id>/ (plan, ext-1..3, int-1..3). */
function fromSpec(s: Spec): House {
  const pic = (p: string, h?: number) => picture(`terrains/${s.id}/${p}`, h)
  const days = s.days ?? DAYS[s.type]
  const { rooms, planH, ...rest } = s
  return {
    ...rest,
    days,
    highlights: [...s.highlights, daysPoint(days)],
    design: null,
    plan: pic('plan', planH),
    cover: pic('ext-1'),
    ...stepsFor(s.id, s.levels, !!s.pool),
    outside: [
      { v: 'ext', img: pic('ext-1') },
      { v: 'jardin', img: pic('ext-2') },
      { v: 'ciel', img: pic('ext-3') },
    ],
    inside: rooms.map((v, i) => ({ v, img: pic(`int-${i + 1}`) })),
  }
}

/** Slice 1 of the models by plot size (17/12/2026), approved by Saif the same evening. */
const SLICE_1: Spec[] = [
  {
    id: 'bab-souika-80',
    name: { ar: 'باب سويقة', fr: 'Bab Souika' },
    tagline: { ar: 'دار أرضي صغيرة: ثلاث بيوت، صالة مع الكوجينة، وجنينة قدّام ووراء.', fr: 'Petite maison de plain-pied : trois chambres, séjour avec cuisine, jardin devant et derrière.' },
    look: { ar: 'متوسّطي عصري', fr: 'Méditerranéen moderne' },
    type: 'rdc',
    size: 80,
    levels: 1,
    units: 1,
    bedrooms: 3,
    bathrooms: 1,
    plot: { w: 10, h: 18 },
    pool: null,
    annex: null,
    highlights: [
      { ar: 'صالة وكوجينة مفتوحين على بعضهم', fr: 'Séjour et cuisine ouverts' },
      { ar: 'جنينة قدّام ووراء', fr: 'Jardin devant et derrière' },
    ],
    rooms: ['salon', 'chambre', 'sdb'],
    planH: 2389,
  },
  {
    id: 'dougga-160',
    name: { ar: 'دقّة', fr: 'Dougga' },
    tagline: { ar: 'دار بطابق لاصقة في أختها: النهار في اللوطة، والنوم في الفوق.', fr: 'Maison à étage jumelée : la vie en bas, les chambres en haut.' },
    look: { ar: 'أمريكي عصري', fr: 'Américain moderne' },
    type: 'r1',
    size: 160,
    levels: 2,
    units: 1,
    bedrooms: 3,
    bathrooms: 1,
    plot: { w: 12, h: 20 },
    pool: null,
    annex: null,
    highlights: [
      { ar: 'مكتب ولّا بيت ضيوف في اللوطة', fr: 'Bureau ou chambre d’amis au rez-de-chaussée' },
      { ar: 'بلكون على طول الطابق', fr: 'Balcon sur toute la façade de l’étage' },
    ],
    rooms: ['salon', 'entree', 'chambre'],
  },
  {
    id: 'utique-270',
    name: { ar: 'أوتيك', fr: 'Utique' },
    tagline: { ar: 'دار عائلية بثلاث طوابق: شقّة في كلّ طابق، بمدخل ودروج وحدهم.', fr: 'Maison familiale sur trois niveaux : un appartement par niveau, entrée et escalier à part.' },
    look: { ar: 'أوروبي معاصر', fr: 'Européen contemporain' },
    type: 'r2',
    size: 270,
    levels: 3,
    units: 3,
    bedrooms: 6,
    bathrooms: 3,
    plot: { w: 12, h: 18 },
    pool: null,
    annex: null,
    highlights: [
      { ar: 'ثلاث شقق، كلّ شقّة 90 م² وفيها زوز بيوت', fr: 'Trois appartements de 90 m², deux chambres chacun' },
      { ar: 'بلكون بالبلّار في كلّ طابق', fr: 'Un balcon vitré à chaque niveau' },
    ],
    rooms: ['salon', 'cuisine', 'chambre'],
  },
  {
    id: 'tabarka-220',
    name: { ar: 'طبرقة', fr: 'Tabarka' },
    tagline: { ar: 'فيلا بطابق، حجر وأبيض، والصالة مفتوحة على المسبح.', fr: 'Villa à étage, pierre et blanc, le séjour ouvert sur la piscine.' },
    look: { ar: 'حجر وأبيض', fr: 'Pierre et blanc' },
    type: 'villa',
    size: 220,
    levels: 2,
    units: 1,
    bedrooms: 4,
    bathrooms: 3,
    plot: { w: 20, h: 25 },
    pool: { l: 8, w: 4 },
    annex: null,
    highlights: [
      { ar: 'جناح للوالدين بدريسينغ وبيت بانو', fr: 'Suite parentale avec dressing et salle de bain' },
      { ar: 'بيت ضيوف في اللوطة', fr: 'Chambre d’amis au rez-de-chaussée' },
    ],
    rooms: ['salon', 'cuisine', 'chambre'],
  },
  {
    id: 'kelibia-260',
    name: { ar: 'قليبية', fr: 'Kélibia' },
    tagline: { ar: 'فيلا بشكل L حول صحن، والمسبح في الوسط.', fr: 'Villa en L autour d’un patio, la piscine au milieu.' },
    look: { ar: 'نيو كلاسيك', fr: 'Néo-classique' },
    type: 'villa',
    size: 260,
    levels: 2,
    units: 1,
    bedrooms: 4,
    bathrooms: 2,
    plot: { w: 20, h: 30 },
    pool: { l: 9, w: 4 },
    annex: null,
    highlights: [
      { ar: 'صالون وبيت ماكلة على الصحن', fr: 'Salon et salle à manger sur le patio' },
      { ar: 'زوز بيوت في اللوطة، وجناح وبيت في الطابق', fr: 'Deux chambres en bas, une suite et une chambre à l’étage' },
    ],
    rooms: ['salon', 'manger', 'chambre'],
  },
  {
    id: 'kerkennah-450',
    name: { ar: 'قرقنة', fr: 'Kerkennah' },
    tagline: { ar: 'فيلا كبيرة: سقوف عريضة، بلّار من القاعة للسقف، مسبح وبيت مسبح.', fr: 'Grande villa : larges débords de toit, baies du sol au plafond, piscine et pool house.' },
    look: { ar: 'كاليفورني', fr: 'Californien' },
    type: 'villa',
    size: 450,
    levels: 2,
    units: 1,
    bedrooms: 5,
    bathrooms: 5,
    plot: { w: 25, h: 40 },
    pool: { l: 12, w: 5 },
    annex: { name: { ar: 'بيت المسبح', fr: 'Le pool house' }, m2: 30 },
    highlights: [
      { ar: 'كلّ بيت نوم ببيت بانو', fr: 'Chaque chambre avec sa salle de bain' },
      { ar: 'مكتب وصالة للعايلة', fr: 'Bureau et salon familial' },
    ],
    rooms: ['salon', 'cuisine', 'sdb'],
  },
  {
    id: 'ksar-el-ouard-900',
    name: { ar: 'قصر الوردة', fr: 'Ksar El Ouard' },
    tagline: { ar: 'قصر بطابقين: بهو بعلوّ طابقين، سبعة أجنحة، ومسبح طويل وجنينة.', fr: 'Palais sur deux niveaux : hall en double hauteur, sept suites, longue piscine et jardin.' },
    look: { ar: 'قصر جيل جديد', fr: 'Palais nouvelle génération' },
    type: 'palais',
    size: 900,
    levels: 2,
    units: 1,
    bedrooms: 7,
    bathrooms: 7,
    plot: { w: 40, h: 50 },
    pool: { l: 15, w: 6 },
    annex: null,
    highlights: [
      { ar: 'دروج كبيرة في البهو', fr: 'Grand escalier dans le hall' },
      { ar: 'كلّ جناح ببيت بانو', fr: 'Chaque suite avec sa salle de bain' },
      { ar: 'أعمدة مربّعة وحجر ترافرتان', fr: 'Piliers carrés et travertin' },
    ],
    rooms: ['hall', 'salon', 'chambre'],
  },
]

/** Slice 2 of the models by plot size (17/12/2026 evening: «باهي ابدا، الفيلا الأرضي 60 يوم»). */
const SLICE_2: Spec[] = [
  {
    id: 'bab-el-khadra-60',
    name: { ar: 'باب الخضراء', fr: 'Bab El Khadra' },
    tagline: { ar: 'أصغر دار: زوز بيوت، صالة مع الكوجينة، وجنينة صغيرة قدّام.', fr: 'La plus petite : deux chambres, séjour avec cuisine, petit jardin devant.' },
    look: { ar: 'اسكندنافي بسيط', fr: 'Scandinave épuré' },
    type: 'rdc',
    size: 60,
    levels: 1,
    units: 1,
    bedrooms: 2,
    bathrooms: 1,
    plot: { w: 10, h: 15 },
    pool: null,
    annex: null,
    highlights: [
      { ar: 'صالة وكوجينة مفتوحين على بعضهم', fr: 'Séjour et cuisine ouverts' },
      { ar: 'تدخل في أرض صغيرة', fr: 'Tient sur un petit terrain' },
    ],
    planH: 2016,
    rooms: ['salon', 'chambre', 'sdb'],
  },
  {
    id: 'bab-saadoun-70',
    name: { ar: 'باب سعدون', fr: 'Bab Saadoun' },
    tagline: { ar: 'دار أرضي بصالة كبيرة تحلّ على الجنينة، وتراس مغطّي بالعود.', fr: 'Plain-pied au grand séjour ouvert sur le jardin, avec une terrasse sous pergola.' },
    look: { ar: 'عصري بلون الرملة', fr: 'Contemporain couleur sable' },
    type: 'rdc',
    size: 70,
    levels: 1,
    units: 1,
    bedrooms: 2,
    bathrooms: 1,
    plot: { w: 10, h: 16 },
    pool: null,
    annex: null,
    highlights: [
      { ar: 'صالة كبيرة للعايلة', fr: 'Grand séjour familial' },
      { ar: 'تراس مغطّي بالعود على الجنب', fr: 'Terrasse sous pergola en bois' },
    ],
    planH: 2150,
    rooms: ['salon', 'cuisine', 'chambre'],
  },
  {
    id: 'bab-menara-120',
    name: { ar: 'باب منارة', fr: 'Bab Menara' },
    tagline: { ar: 'دار أرضي بثلاث بيوت، جناح للوالدين، وكوجينة وحدها.', fr: 'Plain-pied de trois chambres, suite parentale et cuisine fermée.' },
    look: { ar: 'أبيض ورمادي', fr: 'Blanc et anthracite' },
    type: 'rdc',
    size: 120,
    levels: 1,
    units: 1,
    bedrooms: 3,
    bathrooms: 2,
    plot: { w: 12, h: 20 },
    pool: null,
    annex: null,
    highlights: [
      { ar: 'جناح للوالدين ببيت بانو', fr: 'Suite parentale avec salle d’eau' },
      { ar: 'زوز بيوت بانو', fr: 'Deux salles de bain' },
    ],
    planH: 2016,
    rooms: ['salon', 'chambre', 'cuisine'],
  },
  {
    id: 'sbeitla-140',
    name: { ar: 'سبيطلة', fr: 'Sbeïtla' },
    tagline: { ar: 'دار بطابق لاصقة من الجنبين: تدخل في أرض ضيّقة في وسط الحومة.', fr: 'Maison de ville à étage, mitoyenne des deux côtés : faite pour un terrain étroit.' },
    look: { ar: 'دار مدينة أوروبية', fr: 'Maison de ville européenne' },
    type: 'r1',
    size: 140,
    levels: 2,
    units: 1,
    bedrooms: 3,
    bathrooms: 1,
    plot: { w: 10, h: 16 },
    pool: null,
    annex: null,
    highlights: [
      { ar: 'لاصقة من الجنبين، ما تضيّع حتّى متر', fr: 'Mitoyenne des deux côtés, aucun mètre perdu' },
      { ar: 'ثلاث بيوت في الطابق', fr: 'Trois chambres à l’étage' },
    ],
    rooms: ['salon', 'entree', 'chambre'],
  },
  {
    id: 'bulla-regia-200',
    name: { ar: 'بلاريجيا', fr: 'Bulla Regia' },
    tagline: { ar: 'دار بطابق، آجر ودهن أبيض، وبيت ضيوف في اللوطة.', fr: 'Maison à étage, brique et enduit blanc, chambre d’amis au rez-de-chaussée.' },
    look: { ar: 'أمريكي بخطوط أفقية', fr: 'Américain horizontal' },
    type: 'r1',
    size: 200,
    levels: 2,
    units: 1,
    bedrooms: 4,
    bathrooms: 2,
    plot: { w: 12, h: 22 },
    pool: null,
    annex: null,
    highlights: [
      { ar: 'جناح للوالدين ببيت بانو', fr: 'Suite parentale avec salle de bain' },
      { ar: 'بيت ضيوف في اللوطة', fr: 'Chambre d’amis au rez-de-chaussée' },
    ],
    rooms: ['salon', 'manger', 'chambre'],
  },
  {
    id: 'mactaris-240',
    name: { ar: 'مكثر', fr: 'Makthar' },
    tagline: { ar: 'دار عائلية بثلاث طوابق: شقّة في كلّ طابق، وبلكون داخل في الحيط.', fr: 'Maison familiale sur trois niveaux : un appartement par niveau, balcon en retrait.' },
    look: { ar: 'معاصر', fr: 'Contemporain' },
    type: 'r2',
    size: 240,
    levels: 3,
    units: 3,
    bedrooms: 6,
    bathrooms: 3,
    plot: { w: 12, h: 16 },
    pool: null,
    annex: null,
    highlights: [
      { ar: 'ثلاث شقق، كلّ شقّة 80 م² وفيها زوز بيوت', fr: 'Trois appartements de 80 m², deux chambres chacun' },
      { ar: 'مدخل ودروج وحدهم', fr: 'Entrée et escalier indépendants' },
    ],
    rooms: ['salon', 'cuisine', 'chambre'],
  },
  {
    id: 'hammamet-150',
    name: { ar: 'الحمّامات', fr: 'Hammamet' },
    tagline: { ar: 'فيلا أرضي بثلاث بيوت، والجنينة دايرة بيها من كلّ جيهة.', fr: 'Villa de plain-pied, trois chambres, jardin tout autour.' },
    look: { ar: 'فيلا متوسّطية', fr: 'Villa méditerranéenne' },
    type: 'villa',
    size: 150,
    levels: 1,
    units: 1,
    bedrooms: 3,
    bathrooms: 2,
    plot: { w: 16, h: 25 },
    pool: null,
    annex: null,
    days: DAYS.rdc,
    highlights: [
      { ar: 'كلّ شي في اللوطة، بلا دروج', fr: 'Tout de plain-pied, sans escalier' },
      { ar: 'تراس مغطّي بالعود على الجنينة', fr: 'Terrasse sous pergola sur le jardin' },
    ],
    planH: 1792,
    rooms: ['salon', 'cuisine', 'chambre'],
  },
  {
    id: 'mahdia-180',
    name: { ar: 'المهدية', fr: 'Mahdia' },
    tagline: { ar: 'فيلا أرضي: سقف عريض فوق التراس، والصالة مفتوحة على المسبح.', fr: 'Villa de plain-pied : grand débord de toit sur la terrasse, séjour ouvert sur la piscine.' },
    look: { ar: 'عصري أرضي', fr: 'Contemporain de plain-pied' },
    type: 'villa',
    size: 180,
    levels: 1,
    units: 1,
    bedrooms: 3,
    bathrooms: 2,
    plot: { w: 18, h: 25 },
    pool: { l: 8, w: 4 },
    annex: null,
    days: DAYS.rdc,
    highlights: [
      { ar: 'كلّ شي في اللوطة، بلا دروج', fr: 'Tout de plain-pied, sans escalier' },
      { ar: 'جناح للوالدين ببيت بانو', fr: 'Suite parentale avec salle de bain' },
    ],
    rooms: ['salon', 'cuisine', 'chambre'],
  },
  {
    id: 'bizerte-230',
    name: { ar: 'بنزرت', fr: 'Bizerte' },
    tagline: { ar: 'فيلا بطابق وقاراج لزوز كراهب، ومكتب في اللوطة.', fr: 'Villa à étage avec garage double et bureau au rez-de-chaussée.' },
    look: { ar: 'أمريكي معاصر', fr: 'Américain contemporain' },
    type: 'villa',
    size: 230,
    levels: 2,
    units: 1,
    bedrooms: 4,
    bathrooms: 2,
    plot: { w: 18, h: 28 },
    pool: null,
    annex: null,
    highlights: [
      { ar: 'قاراج لزوز كراهب داخل الدار', fr: 'Garage double intégré' },
      { ar: 'جناح للوالدين بدريسينغ', fr: 'Suite parentale avec dressing' },
    ],
    rooms: ['salon', 'cuisine', 'chambre'],
  },
  {
    id: 'djerba-350',
    name: { ar: 'جربة', fr: 'Djerba' },
    tagline: { ar: 'فيلا كبيرة بأحجام مكعّبة، عود وحجر رملي، والمسبح ورا الدار.', fr: 'Grande villa aux volumes cubiques, bois et pierre de sable, piscine à l’arrière.' },
    look: { ar: 'جزيري بسيط', fr: 'Insulaire épuré' },
    type: 'villa',
    size: 350,
    levels: 2,
    units: 1,
    bedrooms: 5,
    bathrooms: 5,
    plot: { w: 25, h: 32 },
    pool: { l: 10, w: 5 },
    annex: null,
    highlights: [
      { ar: 'كلّ بيت نوم ببيت بانو', fr: 'Chaque chambre avec sa salle de bain' },
      { ar: 'جناح للوالدين بتراس', fr: 'Suite parentale avec terrasse' },
    ],
    rooms: ['salon', 'manger', 'chambre'],
  },
  {
    id: 'ksar-kheireddine-600',
    name: { ar: 'قصر خير الدين', fr: 'Ksar Kheireddine' },
    tagline: { ar: 'قصر بطابقين: حجر رمادي غامق، أحجام بيضاء طايرة، بلّار طويل ومسبح.', fr: 'Palais sur deux niveaux : pierre gris basalte, volumes blancs en porte-à-faux, grandes baies et piscine.' },
    look: { ar: 'قصر معاصر', fr: 'Palais contemporain' },
    type: 'palais',
    size: 600,
    levels: 2,
    units: 1,
    bedrooms: 5,
    bathrooms: 5,
    plot: { w: 30, h: 50 },
    pool: { l: 12, w: 5 },
    annex: null,
    highlights: [
      { ar: 'بهو بعلوّ طابقين ودروج طايرة', fr: 'Hall en double hauteur, escalier suspendu' },
      { ar: 'كلّ جناح ببيت بانو', fr: 'Chaque suite avec sa salle de bain' },
      { ar: 'مكتب وصالة للعايلة', fr: 'Bureau et salon familial' },
    ],
    rooms: ['hall', 'salon', 'chambre'],
  },
]

/** By kind (plain-pied, one floor, two floors, villa, palace), then from the smallest to the largest. */
const byKindThenSize = (a: Spec, b: Spec): number => HOUSE_TYPES.indexOf(a.type) - HOUSE_TYPES.indexOf(b.type) || a.size - b.size

/** The houses on the site, in this order (the example house first, then by kind and size). */
export const HOUSES: House[] = [exampleHouse(), ...[...SLICE_1, ...SLICE_2].sort(byKindThenSize).map(fromSpec)]

const BY_ID = new Map(HOUSES.map((h) => [h.id, h]))

/** The four houses on the home page (17/12/2026): the small house, the house with a floor, a villa, the palace. */
/** the houses' cards on /maison-eco and on the home page: hidden for now (Saif 22/12/2026), true brings them back */
export const SHOW_HOUSES: boolean = false

export const HOME_HOUSES = ['bab-souika-80', 'dougga-160', 'tabarka-220', 'ksar-el-ouard-900'] as const

/** A house of the site by id, or undefined (an old or removed id opens nothing). */
export const houseById = (id: string | null | undefined): House | undefined => (id ? BY_ID.get(id) : undefined)

/**
 * The house of the three fanned pictures at the top of the page and of its home section (Saif 22/12/2026: «change these
 * images, use the house in the image»): the slab, the two-storey structure in blocks, then the finished house and its
 * pool. The 100 m² example house keeps the price and the instalment beside them.
 */
export const FAN_HOUSE = 'ksar-kheireddine-600'
export function fanOf(): { id: string; name: L; slab: Img; block: Img; finished: Img } {
  const house = BY_ID.get(FAN_HOUSE)
  const step = (stage: AnyStage) => house?.steps.find((s) => s.stage === stage)?.img
  const slab = step('dalle')
  const block = step('r1-gros-oeuvre')
  if (!house || !slab || !block) throw new Error(`maison-eco: missing pictures of ${FAN_HOUSE}`)
  return { id: house.id, name: house.name, slab, block, finished: picture(`terrains/${FAN_HOUSE}/ext-2`) }
}
