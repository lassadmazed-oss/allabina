// AI renders for «المنزل الاقتصادي السريع» (manager). Files: public/maison-eco/{ext,int}/…
// Every image has -480 and -960 WebP copies next to the full one (1344×756, 16:9). Use srcSet().
import type { InteriorRoom, Mood, StyleId } from './types'

const BASE = '/maison-eco'

export type Img = { src: string; srcSet: string; w: number; h: number }

function img(path: string): Img {
  return {
    src: `${BASE}/${path}-960.webp`,
    srcSet: `${BASE}/${path}-480.webp 480w, ${BASE}/${path}-960.webp 960w, ${BASE}/${path}.webp 1344w`,
    w: 1344,
    h: 756,
  }
}

/**
 * The looks (style + storeys) whose new renders are in: ext/<style>-<levels>[-pool].webp. Saif 15/12/2026: «every
 * picture finished, and the pool in it when the client wants one», and «show me the pictures before you publish»: a
 * look goes in here only once he has seen its two renders.
 */
export const RENDERED: ReadonlySet<string> = new Set<string>([])

/** Exterior of a house: its look's new render (with the pool when asked) once approved, else the style's render. */
export const exteriorOf = (style: StyleId, levels: 1 | 2 = 1, pool = false): Img =>
  RENDERED.has(`${style}-${levels}`) ? img(`ext/${style}-${levels}${pool ? '-pool' : ''}`) : img(`ext/${style}`)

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
 */
export const STAGES = ['maquette', 'bloc', 'dalle', 'reseaux', 'enduit-ext', 'enduit-int', 'acrotere'] as const
export type Stage = (typeof STAGES)[number]
export const STAGED: ReadonlySet<string> = new Set<string>(['medina-1'])

/** The step pictures of a look, in the STAGES order; null when that look has none yet. */
export function stagesOf(style: StyleId, levels: 1 | 2 = 1): { stage: Stage; img: Img }[] | null {
  const look = `${style}-${levels}`
  return STAGED.has(look) ? STAGES.map((stage) => ({ stage, img: img(`stages/${look}/${stage}`) })) : null
}

/**
 * The construction system of the offer (Saif 15/12/2026: «its construction is with blocks, poteaux, poutrelles and
 * entrevous: value them too and keep them present»): close-ups made from his real site photos, in build order.
 * Files: systeme/<part>.webp (+ -480/-960).
 */
export const SYSTEM_PARTS = ['bloc', 'poteau', 'poutrelle', 'entrevous'] as const
export type SystemPart = (typeof SYSTEM_PARTS)[number]
export const systemOf = (part: SystemPart): Img => img(`systeme/${part}`)

/** Hero of the landing (cinematic wide shot). */
export const HERO: Img = img('ext/hero')
