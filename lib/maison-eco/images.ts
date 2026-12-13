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

/** Exterior render of a style family. */
export const exteriorOf = (style: StyleId): Img => img(`ext/${style}`)

/** Interior render of one room in a mood. */
export const interiorOf = (room: InteriorRoom, mood: Mood): Img => img(`int/${room}-${mood}`)

/** Gallery for a design: exterior first, then 4 interiors in its mood. */
export function galleryOf(style: StyleId, mood: Mood): Img[] {
  return [exteriorOf(style), ...(['salon', 'cuisine', 'chambre', 'sdb'] as const).map((r) => interiorOf(r, mood))]
}

/** Hero of the landing (cinematic wide shot). */
export const HERO: Img = img('ext/hero')

/** «عند الاستلام / À la livraison»: the semi-finished shell the client receives (owner 14/12: «نصف جاهز»). */
export const SHELL: { ext: Img; int: Img } = { ext: img('ext/shell'), int: img('int/shell') }
