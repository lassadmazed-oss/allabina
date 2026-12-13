// «المنزل الاقتصادي السريع» — the catalogue: 12 ready designs per size (one per style), 7 sizes = 84 (agent 2, 13/12).
// Plans (rooms, walls, openings) come from plans.ts; prices from pricing.ts.
import { BUILD_RANGE, formatBuildRange } from './delivery'
import { buildPlan, programOf } from './plans'
import { MOODS, SIZES, STYLE_IDS, type Design, type L, type Mood, type Size, type StyleId } from './types'

/** Style family labels (exterior). */
export const STYLE_LABELS: Record<StyleId, L> = {
  medina: { ar: 'مدينة', fr: 'Médina' },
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

/** One name per size (in SIZES order: 70, 85, 100, 110, 120, 200, 250). All 84 are unique. */
const NAMES: Record<StyleId, [string, string][]> = {
  medina: [
    ['دار الياسمين', 'Maison Jasmin'],
    ['دار سيدي بوسعيد', 'Maison Sidi Bou Saïd'],
    ['دار القوس', "Maison de l'Arche"],
    ['دار الشبّاك الأزرق', 'Maison Fenêtre Bleue'],
    ['دار المدينة', 'Maison Médina'],
    ['دار البايات', 'Maison des Beys'],
    ['قصر الياسمين', 'Palais Jasmin'],
  ],
  cube: [
    ['كوب نور', 'Cube Lumière'],
    ['كوب صافي', 'Cube Pur'],
    ['كوب البحر', 'Cube Marine'],
    ['كوب الأفق', 'Cube Horizon'],
    ['كوب الشمس', 'Cube Soleil'],
    ['كوب العيلة', 'Cube Famille'],
    ['الكوب الكبير', 'Grand Cube'],
  ],
  pierre: [
    ['حجر قرطاج', 'Pierre de Carthage'],
    ['دار الصخرة', 'Maison du Rocher'],
    ['حجر الساحل', 'Pierre du Sahel'],
    ['دار زغوان', 'Maison Zaghouan'],
    ['حجر الجبل', 'Pierre de Montagne'],
    ['دار الحجر الكبيرة', 'Grande Maison Pierre'],
    ['قصر الحجر', 'Manoir de Pierre'],
  ],
  brique: [
    ['دار توزر', 'Maison Tozeur'],
    ['دار الفخّار', 'Maison Terre Cuite'],
    ['دار نابل', 'Maison Nabeul'],
    ['دار الطين', "Maison d'Argile"],
    ['دار المغرب', 'Maison Couchant'],
    ['دار الحرفي', "Maison de l'Artisan"],
    ['دار الطوب الكبيرة', 'Grande Maison Brique'],
  ],
  bois: [
    ['دار الخشب', 'Maison Bois'],
    ['دار الزيتونة', 'Maison Olivier'],
    ['دار الصنوبر', 'Maison Pin'],
    ['دار عين دراهم', 'Maison Aïn Draham'],
    ['دار الغابة', 'Maison Forêt'],
    ['دار طبرقة', 'Maison Tabarka'],
    ['دار الأرز', 'Maison Cèdre'],
  ],
  patio: [
    ['دار عربي', 'Dar Arbi'],
    ['دار الحوش', 'Maison Houch'],
    ['دار الفسقية', 'Maison Fontaine'],
    ['دار النارنج', 'Maison Bigaradier'],
    ['دار الليمون', 'Maison Citronnier'],
    ['دار الصحن', 'Maison Patio'],
    ['دار العيلة الكبيرة', 'Grande Maison de Famille'],
  ],
  pergola: [
    ['دار العريشة', 'Maison Pergola'],
    ['دار الظلّ', 'Maison Ombre'],
    ['دار الدالية', 'Maison Vigne'],
    ['دار السهريّة', 'Maison des Soirées'],
    ['دار الصيف', "Maison d'Été"],
    ['دار القعدة', 'Maison Qaada'],
    ['دار الحمّامات', 'Maison Hammamet'],
  ],
  tuile: [
    ['دار القرميد', 'Maison Tuile'],
    ['دار الريف', 'Maison Campagne'],
    ['دار بنزرت', 'Maison Bizerte'],
    ['دار العنب', 'Maison Treille'],
    ['دار الهناء', 'Maison Sérénité'],
    ['فيلا القرميد', 'Villa Tuile'],
    ['فيلا الضيعة', 'Villa Domaine'],
  ],
  beton: [
    ['دار الخطّ', 'Maison Ligne'],
    ['بيتون صافي', 'Béton Pur'],
    ['دار المعماري', "Maison d'Architecte"],
    ['دار الهدوء', 'Maison Calme'],
    ['ظلّ وضوء', 'Ombre et Lumière'],
    ['دار المستقبل', 'Maison Futur'],
    ['المونوليت', 'Monolithe'],
  ],
  djerba: [
    ['دار جربة', 'Maison Djerba'],
    ['منزل', 'Menzel'],
    ['دار القبّة', 'Maison Coupole'],
    ['دار حومة السوق', 'Maison Houmt Souk'],
    ['دار الرياض', 'Maison Erriadh'],
    ['دار الزيتون', 'Maison Oliveraie'],
    ['منزل الجزيرة', "Menzel de l'Île"],
  ],
  duplex: [
    ['دوبلكس نور', 'Duplex Nour'],
    ['دوبلكس البلكون', 'Duplex Balcon'],
    ['دوبلكس المرسى', 'Duplex La Marsa'],
    ['دوبلكس الحدائق', 'Duplex Jardins'],
    ['دوبلكس قمرت', 'Duplex Gammarth'],
    ['دوبلكس العيلة', 'Duplex Famille'],
    ['الدوبلكس الكبير', 'Grand Duplex'],
  ],
  jardin: [
    ['دار الجنينة', 'Maison Jardin'],
    ['دار الورد', 'Maison des Roses'],
    ['دار البرتقال', 'Maison Oranger'],
    ['دار الحديقة', 'Maison du Parc'],
    ['دار الماء', "Maison de l'Eau"],
    ['دار البستان', 'Maison Verger'],
    ['فيلا الجنينة', 'Villa Jardin'],
  ],
}

const TAGLINES: Record<StyleId, L> = {
  medina: { ar: 'أبيض وأزرق، أقواس وسطح، وسط دار يجمع العيلة', fr: 'Blanc et bleu, arches et toit-terrasse, un séjour central' },
  cube: { ar: 'كوب أبيض، بلّار كبير وضوء من كلّ جيهة', fr: 'Cube blanc, grandes baies, lumière partout' },
  pierre: { ar: 'حجر طبيعي وتراس محمي على شكل L', fr: 'Pierre naturelle et terrasse abritée en L' },
  brique: { ar: 'طوب أحمر ظاهر، دار مجموعة وما تضيّعش بلاصة', fr: 'Brique apparente, plan compact sans perte' },
  bois: { ar: 'أبيض وخشب، الغرف بعيد على الصالون', fr: 'Blanc et bois, nuit séparée du jour' },
  patio: { ar: 'دار عربي عصرية: الغرف داير بوسط الدار', fr: 'Dar arbi moderne : les pièces autour du patio' },
  pergola: { ar: 'تراس بعريشة قدّام الصالون، القعدة برّا', fr: 'Terrasse sous pergola devant le séjour' },
  tuile: { ar: 'سقف قرميد وبرطال قدّام وسط الدار', fr: 'Toit de tuiles et porche devant le séjour' },
  beton: { ar: 'بيتون رمادي، خطوط صافية، كلّ شي في بلاصتو', fr: 'Béton gris, lignes pures, tout à sa place' },
  djerba: { ar: 'جدران بيضاء وقبّة، حوش قدّام الدار', fr: 'Volumes blanchis, coupole et cour devant' },
  duplex: { ar: 'زوز طوابق: النهار لوطة والليل فوق', fr: 'Deux niveaux : le jour en bas, la nuit en haut' },
  jardin: { ar: 'طابق واحد على الجنينة وتراس كبير', fr: 'Plain-pied sur jardin, grande terrasse' },
}

/** Two selling points per style; the size adds its own. */
const STYLE_POINTS: Record<StyleId, [L, L]> = {
  medina: [
    { ar: 'شبابك زرق وأقواس', fr: 'Volets bleus et arches' },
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
    { ar: 'قبّة وجدران بيضاء', fr: 'Coupole et murs blanchis' },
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

/** All 84 designs: sizes in order, styles in STYLE_IDS order. */
export const DESIGNS: Design[] = SIZES.flatMap((size) => STYLE_IDS.map((style) => makeDesign(size, style)))

const BY_ID = new Map(DESIGNS.map((d) => [d.id, d]))

/** The 12 designs of a size, in STYLE_IDS order. */
export const designsForSize = (size: Size): Design[] => DESIGNS.filter((d) => d.size === size)

/** A design by id ('100-patio'), or null. */
export const designById = (id: string | null | undefined): Design | null => (id ? BY_ID.get(id) ?? null : null)

/** True when n is one of the sizes on offer (for reading ?taille= from the URL). */
export const isSize = (n: unknown): n is Size => SIZES.includes(Number(n) as Size)
