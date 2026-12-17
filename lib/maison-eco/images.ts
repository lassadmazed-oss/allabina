// AI renders for «المنزل الاقتصادي السريع» (manager). Files: public/maison-eco/{ext,int}/…
// Every image has -480 and -960 WebP copies next to the full one (1344×756, 16:9). Use srcSet().
import type { InteriorRoom, Mood, StyleId } from './types'

const BASE = '/maison-eco'

export type Img = { src: string; srcSet: string; w: number; h: number }

function img(path: string, w = 1344, h = 756): Img {
  return {
    src: `${BASE}/${path}-960.webp`,
    srcSet: `${BASE}/${path}-480.webp 480w, ${BASE}/${path}-960.webp 960w, ${BASE}/${path}.webp 1344w`,
    w,
    h,
  }
}

/** A picture of public/maison-eco/<path> (+ -480/-960), 1344 wide; h for a tall one (a plan drawn on one sheet). */
export const picture = (path: string, h = 756): Img => img(path, 1344, h)

/**
 * The looks (style + storeys) whose new renders are in: ext/<style>-<levels>[-pool].webp. Saif 15/12/2026: «every
 * picture finished, and the pool in it when the client wants one», and «show me the pictures before you publish»: a
 * look goes in here only once he has seen its two renders.
 */
export const RENDERED: ReadonlySet<string> = new Set<string>([])

/** Exterior of a house: its look's new render (with the pool when asked) once approved, else the style's render. */
export const exteriorOf = (style: StyleId, levels: 1 | 2 = 1, pool = false): Img =>
  RENDERED.has(`${style}-${levels}`) ? img(`ext/${style}-${levels}${pool ? '-pool' : ''}`) : img(`ext/${style}`)

/**
 * More finished views of a look, right after its main façade (Saif 16/12/2026: «اعمل لها 2 ولا 3 تصاور من برا، من تروا
 * كوتي ولا من 4 كوتي»). Files: ext/<style>-<view>.webp (+ -480/-960). «باب البحر» (medina, one level): the main façade
 * is the modern villa at dusk (his pick, v4), then the same by day, from the side, and the back garden.
 */
export const EXTRA_VIEWS = ['jour', 'cote', 'jardin'] as const
export type ExtraView = (typeof EXTRA_VIEWS)[number]
const VIEWS_OF: Readonly<Record<string, readonly ExtraView[]>> = { 'medina-1': EXTRA_VIEWS }
export const viewsOf = (style: StyleId, levels: 1 | 2 = 1): { view: ExtraView; img: Img }[] =>
  (VIEWS_OF[`${style}-${levels}`] ?? []).map((view) => ({ view, img: img(`ext/${style}-${view}`) }))

/** Interior render of one room in a mood. */
export const interiorOf = (room: InteriorRoom, mood: Mood): Img => img(`int/${room}-${mood}`)

/** The four rooms shown inside a house, in this order. */
export const ROOMS_SHOWN: InteriorRoom[] = ['salon', 'cuisine', 'chambre', 'sdb']

/** Gallery for a design: exterior first (with the pool when asked), then 4 interiors in its mood. */
export function galleryOf(design: { style: StyleId; levels: 1 | 2; mood: Mood }, pool = false): Img[] {
  return [exteriorOf(design.style, design.levels, pool), ...ROOMS_SHOWN.map((r) => interiorOf(r, design.mood))]
}

/**
 * The construction steps in pictures (Saif 15/12/2026: «steps organized in the images: the plan, the 2D drawings, the
 * architect's model, the house in hollow blocks, the slab (poutrelles + entrevous), the pre-installations, the rendering
 * outside and inside, the slab's acrotère»). One set per look (style + storeys), like the façades, in this order.
 * Files: stages/<style>-<levels>/<stage>.webp (+ -480/-960). Only the looks in STAGED show them (first example: the
 * medina house on one level, «باب البحر», added once he has seen it).
 * Saif 16/12/2026: the foundations first («نحفروا وين باش نحطوا السمير… كيفاش نطلعوا 60 سنتيم اللي فوق الارض… كيفاش نصبوا
 * الميدة، ومن بعد كيفاش نبنيو الحيوط»): fouille → semelle → soubassement → dallage, then the block walls.
 */
export const STAGES = [
  'maquette',
  'fouille',
  'semelle',
  'soubassement',
  'dallage',
  'bloc',
  'dalle',
  'reseaux',
  'enduit-ext',
  'enduit-int',
  'acrotere',
] as const
export type Stage = (typeof STAGES)[number]
export const STAGED: ReadonlySet<string> = new Set<string>(['medina-1'])

/**
 * The steps of the houses with floors, a pool or three levels (Saif 17/12/2026, the models by plot size: «من الفونداسيون
 * حتى للصبة وللفينيسيون لو سيمي فيني»), made from his real site photos like the steps above: the first floor rising in
 * blocks, the concrete stair, the R+1 shell, the R+1 rendered, the R+2 shell, the pool's concrete shell.
 * Files: stages/plus/<step>.webp (+ -480/-960). Illustrations, shared by every house that has that step.
 */
export const MORE_STAGES = ['r1-etage', 'r1-escalier', 'r1-gros-oeuvre', 'r1-enduit', 'r2-gros-oeuvre', 'piscine-coque'] as const
export type MoreStage = (typeof MORE_STAGES)[number]
export type AnyStage = Stage | MoreStage
export const moreStageOf = (stage: MoreStage): Img => img(`stages/plus/${stage}`)

/** The step pictures of a look, in the STAGES order; null when that look has none yet. */
export function stagesOf(style: StyleId, levels: 1 | 2 = 1): { stage: Stage; img: Img }[] | null {
  const look = `${style}-${levels}`
  return STAGED.has(look) ? STAGES.map((stage) => ({ stage, img: img(`stages/${look}/${stage}`) })) : null
}

/**
 * The construction system of the offer (Saif 15/12/2026: «its construction is with blocks, poteaux, poutrelles and
 * entrevous: value them too and keep them present»): close-ups made from his real site photos, in build order.
 * Files: systeme/<part>.webp (+ -480/-960).
 * Saif 16/12/2026: + the pre-installations through the blocks («كيفاش نعديو البري انستالاسيون في البلوك»), electricity
 * then water.
 */
export const SYSTEM_PARTS = ['bloc', 'poteau', 'poutrelle', 'entrevous', 'elec', 'plomberie'] as const
export type SystemPart = (typeof SYSTEM_PARTS)[number]
export const systemOf = (part: SystemPart): Img => img(`systeme/${part}`)
/** The four structural parts (the home's round pictures and its «بلوك كرو، عرص، بوترال وأونتروفو» line name only these). */
export const CORE_PARTS = ['bloc', 'poteau', 'poutrelle', 'entrevous'] as const satisfies readonly SystemPart[]

/**
 * The state he receives (Saif 16/12/2026: «باش يعرف هو المرحلة اللي مش يوصل لها»): walls rendered, ceiling left raw
 * because the ceiling is done in plaster, not in the price. Same picture as the «enduit-int» step of the example house.
 */
export const DELIVERED: Img = img('stages/medina-1/enduit-int')

/** Hero of the landing (cinematic wide shot). */
export const HERO: Img = img('ext/hero')
