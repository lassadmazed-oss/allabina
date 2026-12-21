// «المنزل الاقتصادي السريع» — the catalogue: 12 ready designs per size (one per style), 7 sizes = 84 (agent 2, 13/12).
// Plans (rooms, walls, openings) come from plans.ts; prices from pricing.ts.
import { BUILD_RANGE, formatBuildRange } from './delivery'
import { buildPlan, programOf } from './plans'
import { MOODS, SIZES, STYLE_IDS, type Design, type L, type Mood, type Size, type StyleId } from './types'

/** Style family labels (exterior). */
export const STYLE_LABELS: Record<StyleId, L> = {
  // Saif 16/12/2026: «باب البحر» became a modern villa («مش ستيل عربي… على الاوروبيان ولا على امريكا»)
  medina: { ar: 'عصرية', fr: 'Moderne' },
  cube: { ar: 'كوب عصري', fr: 'Cube moderne' },
  pierre: { ar: 'حجر', fr: 'Pierre' },
  brique: { ar: 'طوب', fr: 'Brique' },
  bois: { ar: 'خشب', fr: 'Bois' },
  patio: { ar: 'وسط الدار', fr: 'Patio' },
  pergola: { ar: 'عريشة', fr: 'Pergola' },
  tuile: { ar: 'قرميد', fr: 'Tuile' },
  beton: { ar: 'بيتون', fr: 'Béton' },
  djerba: { ar: 'جربي', fr: 'Djerba' },
  duplex: { ar: 'دوبلكس', fr: 'Duplex' },
  jardin: { ar: 'جنينة', fr: 'Jardin' },
}

export const MOOD_LABELS: Record<Mood, L> = {
  clair: { ar: 'فاتح', fr: 'Clair' },
  chaud: { ar: 'دافي', fr: 'Chaud' },
  gris: { ar: 'رمادي', fr: 'Gris' },
}

/**
 * One name per size (in SIZES order: 70, 85, 100, 110, 120, 200, 250). All 84 are unique. Saif 15/12/2026: «give them
 * historical Tunisian place names»: each look takes places that fit it (medina → the old city of Tunis; stone → the
 * Roman sites; brick → the southern oases; Djerba → the island and the ksour; duplex → Carthage's quarters; gardens →
 * the towns of gardens and water…). Only the place's name, the same in both languages (Arabic / its French spelling).
 */
const NAMES: Record<StyleId, [string, string][]> = {
  medina: [
    ['سيدي بوسعيد', 'Sidi Bou Saïd'],
    ['القصبة', 'Kasbah'],
    ['باب البحر', 'Bab Bhar'],
    ['باب سويقة', 'Bab Souika'],
    ['الحلفاوين', 'Halfaouine'],
    ['الحفصية', 'Hafsia'],
    ['باردو', 'Bardo'],
  ],
  cube: [
    ['كركوان', 'Kerkouane'],
    ['سلقطة', 'Salakta'],
    ['لمطة', 'Lamta'],
    ['تابسوس', 'Thapsus'],
    ['قليبية', 'Kélibia'],
    ['الهوارية', 'El Haouaria'],
    ['أوتيك', 'Utique'],
  ],
  pierre: [
    ['شمتو', 'Chemtou'],
    ['زامة', 'Zama'],
    ['مكثر', 'Makthar'],
    ['حيدرة', 'Haïdra'],
    ['تبربو ماجوس', 'Thuburbo Majus'],
    ['دقّة', 'Dougga'],
    ['قرطاج', 'Carthage'],
  ],
  brique: [
    ['سجنان', 'Sejnane'],
    ['ميداس', 'Midès'],
    ['الشبيكة', 'Chebika'],
    ['تمغزة', 'Tamerza'],
    ['قفصة', 'Gafsa'],
    ['نفطة', 'Nefta'],
    ['توزر', 'Tozeur'],
  ],
  bois: [
    ['كسرى', 'Kesra'],
    ['تلابت', 'Thélepte'],
    ['باجة', 'Béja'],
    ['مائدة يوغرطة', 'Table de Jugurtha'],
    ['شقبنارية', 'Sicca Veneria'],
    ['بولا ريجيا', 'Bulla Regia'],
    ['طبرقة', 'Tabarka'],
  ],
  patio: [
    ['تكرونة', 'Takrouna'],
    ['رقّادة', 'Raqqada'],
    ['صبرة', 'Sabra'],
    ['تبرورة', 'Taparura'],
    ['المنستير', 'Monastir'],
    ['المهديّة', 'Mahdia'],
    ['القيروان', 'Kairouan'],
  ],
  pergola: [
    ['زريبة العليا', 'Zriba Olia'],
    ['تيبار', 'Thibar'],
    ['قربة', 'Korba'],
    ['سيليوم', 'Cillium'],
    ['أوذنة', 'Oudhna'],
    ['نيابوليس', 'Neapolis'],
    ['بوبوت', 'Pupput'],
  ],
  tuile: [
    ['العالية', 'El Alia'],
    ['غار الملح', 'Ghar El Melh'],
    ['قلعة الأندلس', 'Kalâat el-Andalous'],
    ['مجاز الباب', 'Medjez el-Bab'],
    ['تبرسق', 'Téboursouk'],
    ['سليمان', 'Soliman'],
    ['تستور', 'Testour'],
  ],
  beton: [
    ['هرقلة', 'Hergla'],
    ['طينة', 'Thyna'],
    ['موستي', 'Musti'],
    ['عين تونقة', 'Aïn Tounga'],
    ['جيكتيس', 'Gightis'],
    ['سبيطلة', 'Sbeïtla'],
    ['الجمّ', 'El Jem'],
  ],
  djerba: [
    ['قلالة', 'Guellala'],
    ['توجان', 'Toujane'],
    ['مطماطة', 'Matmata'],
    ['الدويرات', 'Douiret'],
    ['شنني', 'Chenini'],
    ['قصر أولاد سلطان', 'Ksar Ouled Soltane'],
    ['منينكس', 'Meninx'],
  ],
  duplex: [
    ['ماغون', 'Magon'],
    ['رادس', 'Radès'],
    ['الكوثون', 'Cothon'],
    ['صلامبو', 'Salammbô'],
    ['الحنايا', 'El Hanaya'],
    ['قصر السعيد', 'Ksar Saïd'],
    ['بيرصا', 'Byrsa'],
  ],
  jardin: [
    ['قربص', 'Korbous'],
    ['منوبة', 'Manouba'],
    ['أريانة', 'Ariana'],
    ['طبربة', 'Tebourba'],
    ['قرقنة', 'Kerkennah'],
    ['تاكابس', 'Tacapae'],
    ['زغوان', 'Zaghouan'],
  ],
}

const TAGLINES: Record<StyleId, L> = {
  // no arch, no dome, no curve in the words (Saif 15/12/2026: «anything that has a curve, remove it completely»)
  medina: { ar: 'بلّار وألمنيوم وعود، جردة بالغازون، ووسط دار يجمع العيلة', fr: 'Verre, aluminium et bois, jardin engazonné, un séjour central' },
  cube: { ar: 'كوب أبيض، بلّار كبير وضوء من كلّ جيهة', fr: 'Cube blanc, grandes baies, lumière partout' },
  pierre: { ar: 'حجر طبيعي وتراس محمي على شكل L', fr: 'Pierre naturelle et terrasse abritée en L' },
  brique: { ar: 'طوب أحمر ظاهر، دار مجموعة وما تضيّعش بلاصة', fr: 'Brique apparente, plan compact sans perte' },
  bois: { ar: 'أبيض وخشب، الغرف بعيد على الصالون', fr: 'Blanc et bois, nuit séparée du jour' },
  patio: { ar: 'دار عربي عصرية: الغرف داير بوسط الدار', fr: 'Dar arbi moderne : les pièces autour du patio' },
  pergola: { ar: 'تراس بعريشة قدّام الصالون، القعدة برّا', fr: 'Terrasse sous pergola devant le séjour' },
  tuile: { ar: 'سقف قرميد وبرطال قدّام وسط الدار', fr: 'Toit de tuiles et porche devant le séjour' },
  beton: { ar: 'بيتون رمادي، خطوط صافية، كلّ شي في بلاصتو', fr: 'Béton gris, lignes pures, tout à sa place' },
  djerba: { ar: 'جدران بيضاء وسطوح، حوش قدّام الدار', fr: 'Volumes blanchis, toits plats et cour devant' },
  duplex: { ar: 'زوز طوابق: النهار لوطة والليل فوق', fr: 'Deux niveaux : le jour en bas, la nuit en haut' },
  jardin: { ar: 'طابق واحد على الجنينة وتراس كبير', fr: 'Plain-pied sur jardin, grande terrasse' },
}

/** Two selling points per style; the size adds its own. */
const STYLE_POINTS: Record<StyleId, [L, L]> = {
  medina: [
    { ar: 'بلّار وألمنيوم وعود', fr: 'Verre, aluminium et bois' },
    { ar: 'كلّ الغرف على وسط الدار', fr: 'Toutes les pièces sur le séjour' },
  ],
  cube: [
    { ar: 'بلّار كبير على الصالون', fr: 'Grandes baies sur le séjour' },
    { ar: 'ممرّ واحد يفرز الليل على النهار', fr: 'Un couloir sépare jour et nuit' },
  ],
  pierre: [
    { ar: 'واجهة حجر', fr: 'Façade en pierre' },
    { ar: 'تراس في زاوية الدار', fr: "Terrasse dans l'angle" },
  ],
  brique: [
    { ar: 'طوب ظاهر ما يحتاجش دهن', fr: 'Brique apparente sans peinture' },
    { ar: 'أقلّ ممرّات، أكثر غرف', fr: 'Moins de couloirs, plus de pièces' },
  ],
  bois: [
    { ar: 'تلبيس خشب', fr: 'Bardage bois' },
    { ar: 'الغرف في جيهة وحدها', fr: 'Les chambres à part' },
  ],
  patio: [
    { ar: 'وسط دار مفتوح للسماء', fr: 'Patio ouvert sur le ciel' },
    { ar: 'هواء وضوء في كلّ غرفة', fr: 'Air et lumière dans chaque pièce' },
  ],
  pergola: [
    { ar: 'عريشة على التراس', fr: 'Pergola sur la terrasse' },
    { ar: 'سطح تنجم تطلعلو', fr: 'Toit-terrasse accessible' },
  ],
  tuile: [
    { ar: 'سقف قرميد', fr: 'Toiture en tuiles' },
    { ar: 'برطال قدّام الباب', fr: "Porche à l'entrée" },
  ],
  beton: [
    { ar: 'بيتون ظاهر', fr: 'Béton apparent' },
    { ar: 'دار مجموعة، ساهلة في الصيانة', fr: 'Compacte, facile à entretenir' },
  ],
  djerba: [
    { ar: 'سطوح وجدران بيضاء', fr: 'Toits plats et murs blanchis' },
    { ar: 'حوش قدّام الدار', fr: 'Cour devant la maison' },
  ],
  duplex: [
    { ar: 'بلكون في الطابق', fr: "Balcon à l'étage" },
    { ar: 'الدروج في الوسط', fr: 'Escalier central' },
  ],
  jardin: [
    { ar: 'تراس كبير على الجنينة', fr: 'Grande terrasse sur jardin' },
    { ar: 'بلاصة لبيسين صغير', fr: 'Place pour une petite piscine' },
  ],
}

// Delivery: a range, 60 to 90 days, for every design (owner 14/12). buildDays = its max.
export { BUILD_RANGE, formatBuildRange } from './delivery'

/** Mood per style is spread: each style starts on its own mood and turns with the size. */
const MOOD_START: Record<StyleId, number> = {
  medina: 0, cube: 0, pierre: 1, brique: 1, bois: 1, patio: 0,
  pergola: 1, tuile: 1, beton: 2, djerba: 0, duplex: 2, jardin: 0,
}

function sizePoint(size: Size, style: StyleId): L {
  const p = programOf(size, style)
  if (p.levels === 2) return { ar: `${p.beds} غرف في الطابق`, fr: `${p.beds} chambres, sur 2 niveaux` }
  if (p.suite) return { ar: 'جناح للوالدين بحمّامو', fr: 'Suite parentale avec salle de bain' }
  if (p.office) return { ar: 'مكتب للخدمة من الدار', fr: 'Un bureau pour télétravailler' }
  return { ar: `${p.beds} غرف ونهار مفتوح`, fr: `${p.beds} chambres et un séjour ouvert` }
}

function makeDesign(size: Size, style: StyleId): Design {
  const si = SIZES.indexOf(size)
  const [ar, fr] = NAMES[style][si]
  const plan = buildPlan(size, style)
  const prog = programOf(size, style)
  return {
    id: `${size}-${style}`,
    size,
    style,
    mood: MOODS[(MOOD_START[style] + si) % MOODS.length],
    name: { ar, fr },
    tagline: TAGLINES[style],
    bedrooms: prog.beds,
    bathrooms: prog.bathrooms,
    levels: prog.levels,
    footprint: plan.footprint,
    rooms: plan.rooms,
    walls: plan.walls,
    openings: plan.openings,
    buildDays: BUILD_RANGE.max,
    highlights: [
      ...STYLE_POINTS[style],
      sizePoint(size, style),
      { ar: `الهيكل جاهز ${formatBuildRange('ar')}`, fr: `Gros œuvre livré en ${formatBuildRange('fr')}` },
    ],
  }
}

/**
 * Each design is drawn once, on first use (speed round 18, 21/12/2026: building the 84 plans when the module loaded cost
 * ~0.4 s of a phone's CPU on every click to /maison-eco, for one house shown). The site asks for its houses by id.
 */
const BUILT = new Map<string, Design>()
function designOf(size: Size, style: StyleId): Design {
  const id = `${size}-${style}`
  let d = BUILT.get(id)
  if (!d) {
    d = makeDesign(size, style)
    BUILT.set(id, d)
  }
  return d
}

/** The whole catalogue, 84 designs: sizes in order, styles in STYLE_IDS order. Not all on the site (SHOWN_IDS). */
export const allDesigns = (): Design[] => SIZES.flatMap((size) => STYLE_IDS.map((style) => designOf(size, style)))

/**
 * The houses on the site. Saif 15/12/2026: «use them to create the one house and remove all the other houses»: one
 * example house, «باب البحر» (100 m², one level), its build shown step by step in the pictures made from his real
 * site photos (hollow blocks, poutrelles + entrevous). The other 83 come back by adding their ids here.
 */
export const SHOWN_IDS: readonly string[] = ['100-medina']

/** The 12 designs of a size in the catalogue, in STYLE_IDS order. */
export const designsForSize = (size: Size): Design[] => STYLE_IDS.map((style) => designOf(size, style))

/** A design of the catalogue by id ('100-patio'), or null (the site's own lookup: components/maison-eco/ui/data.ts). */
export const designById = (id: string | null | undefined): Design | null => {
  const m = id ? /^(\d+)-([a-z]+)$/.exec(id) : null
  if (!m) return null
  const size = Number(m[1]) as Size
  const style = m[2] as StyleId
  return SIZES.includes(size) && STYLE_IDS.includes(style) ? designOf(size, style) : null
}

/** The houses on the site, in the catalogue's order. A removed house's link (?d=) opens nothing; it cannot be asked for. */
export const shownDesigns = (): Design[] =>
  SHOWN_IDS.map((id) => designById(id))
    .filter((d): d is Design => !!d)
    .sort((a, b) => SIZES.indexOf(a.size) - SIZES.indexOf(b.size) || STYLE_IDS.indexOf(a.style) - STYLE_IDS.indexOf(b.style))

/** True when n is one of the sizes on offer (for reading ?taille= from the URL). */
export const isSize = (n: unknown): n is Size => SIZES.includes(Number(n) as Size)
