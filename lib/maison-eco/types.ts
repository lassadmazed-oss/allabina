// «المنزل الاقتصادي السريع» / «Maison Éco Rapide» — shared contract (manager, 13/12).
// Owner + boss brief: the client picks a size, then one of 10–15 ready designs for that size,
// then a payment plan (e.g. half at the start, the rest in instalments). The price per m² comes from the admin's rates (rates.ts).
// Link-only section (noindex, not in sitemap, not linked from the site). Mock: no DB writes yet.
//
// Ownership: agent 2 owns lib/maison-eco/{catalog,plans,pricing}.ts + components/maison-eco/plan/*.
//            agent 1 owns app/[locale]/maison-eco/** + components/maison-eco/ui/**.
//            manager owns public/maison-eco/** + lib/maison-eco/images.ts.
// Change this file only by telling the others.

export type L = { ar: string; fr: string }

/** Gross sizes on offer (m²). 70 = 2 bedrooms + living (boss). 200/250 = big family houses. */
export const SIZES = [70, 85, 100, 110, 120, 200, 250] as const
export type Size = (typeof SIZES)[number]

/** Exterior style families. Each has AI renders in public/maison-eco/ext/<id>.webp (+ -480/-960). */
export const STYLE_IDS = [
  'medina', // Tunisian white + blue shutters, flat roof, straight openings (no arches, Saif 15/12/2026)
  'cube', // modern white cube, big glazing, wood accents
  'pierre', // contemporary with stone cladding
  'brique', // exposed terracotta brick, modern
  'bois', // white render + timber cladding
  'patio', // modern dar arbi around an inner courtyard
  'pergola', // flat roof terrace with pergola, outdoor living
  'tuile', // pitched terracotta-tile roof villa
  'beton', // architectural grey concrete, minimal
  'djerba', // Djerbian-inspired whitewashed volumes, soft domes
  'duplex', // two-storey modern with balcony
  'jardin', // single storey with garden + small pool
] as const
export type StyleId = (typeof STYLE_IDS)[number]

/** Interior moods. Renders in public/maison-eco/int/<room>-<mood>.webp (+ -480/-960). */
export const MOODS = ['clair', 'chaud', 'gris'] as const
export type Mood = (typeof MOODS)[number]
export type InteriorRoom = 'salon' | 'cuisine' | 'chambre' | 'sdb'

export type RoomKind =
  | 'salon' | 'sejour' | 'cuisine' | 'chambre' | 'suite' | 'sdb' | 'wc' | 'entree'
  | 'couloir' | 'terrasse' | 'patio' | 'buanderie' | 'bureau' | 'escalier' | 'garage' | 'dressing'

/** A room on the plan, in metres, origin = top-left of the footprint. */
export type Room = { id: string; kind: RoomKind; name: L; x: number; y: number; w: number; h: number; level: 0 | 1 }

/** A wall segment in metres. loadBearing = mur porteur (drawn thick / highlighted). */
export type Wall = { x1: number; y1: number; x2: number; y2: number; loadBearing: boolean; level: 0 | 1 }
export type Opening = { kind: 'door' | 'window' | 'baie'; x: number; y: number; len: number; vertical: boolean; level: 0 | 1 }

export type Design = {
  id: string // e.g. '100-patio'
  size: Size
  style: StyleId
  mood: Mood
  name: L // a historical Tunisian place («باب البحر» / «Bab Bhar»), Saif 15/12/2026
  tagline: L
  bedrooms: number
  bathrooms: number
  levels: 1 | 2
  footprint: { w: number; h: number } // metres, ground floor
  rooms: Room[]
  walls: Wall[]
  openings: Opening[]
  buildDays: number // «سريع»: delivery promise in days
  highlights: L[] // 3–4 short selling points
}

export type PaymentPlan = {
  id: string
  name: L
  upfrontPct: number // 0.3 = 30 % at signature, 1 = everything (cash)
  discountPct: number // e.g. cash discount
  badge?: L
}
