// «المنزل الاقتصادي السريع» — real floor plans, generated (agent 2, 13/12).
//
// How it works: each style uses a layout family (linear, compact, central hall, L, patio U/front, duplex).
// A family is a "slicing" tree: the footprint is cut into bands and cells whose sizes follow the target
// area of each room (or a fixed width for a corridor / a staircase). Walls are then found from the cells:
//   - outer walls, walls on a spine (refend) and walls facing a patio/terrace = murs porteurs (loadBearing);
//   - the other walls between two rooms = cloisons.
// Room rectangles are NET (inside faces of the walls): their areas add up to ~82–90% of the gross size.
// Coordinates in metres, origin top-left; the street (front, entrance) is the bottom edge (y = footprint.h).
import type { L, Opening, Room, RoomKind, Size, StyleId, Wall } from './types'

/** Wall thicknesses used for the net areas and the drawing (m). */
export const WALL = { bearing: 0.25, partition: 0.1 } as const

/** A door opening of this length or more is an open passage (no leaf), e.g. corridor → living. */
export const PASSAGE_MIN = 1.1

export const isOutdoor = (k: RoomKind): boolean => k === 'terrasse' || k === 'patio'
const isCirculation = (k: RoomKind): boolean => k === 'couloir' || k === 'entree' || k === 'escalier'
const isDay = (k: RoomKind): boolean => k === 'salon' || k === 'sejour'

export const ROOM_NAMES: Record<RoomKind, L> = {
  salon: { ar: 'صالون', fr: 'Salon' },
  sejour: { ar: 'وسط الدار', fr: 'Séjour' },
  cuisine: { ar: 'كوجينة', fr: 'Cuisine' },
  chambre: { ar: 'بيت', fr: 'Chambre' },
  suite: { ar: 'جناح الوالدين', fr: 'Suite parentale' },
  sdb: { ar: 'حمّام', fr: 'Salle de bain' },
  wc: { ar: 'بيت الراحة', fr: 'WC' },
  entree: { ar: 'مدخل', fr: 'Entrée' },
  couloir: { ar: 'ممرّ', fr: 'Couloir' },
  terrasse: { ar: 'تراس', fr: 'Terrasse' },
  patio: { ar: 'صحن الدار', fr: 'Patio' },
  buanderie: { ar: 'بيت الغسيل', fr: 'Buanderie' },
  bureau: { ar: 'مكتب', fr: 'Bureau' },
  escalier: { ar: 'دروج', fr: 'Escalier' },
  garage: { ar: 'قاراج', fr: 'Garage' },
  dressing: { ar: 'دريسينغ', fr: 'Dressing' },
}

export const roomArea = (r: Pick<Room, 'w' | 'h'>): number => Math.round(r.w * r.h * 10) / 10

/** Net living area (indoor rooms, all levels or one level), m², 1 decimal. */
export function netArea(d: { rooms: Room[] }, level?: 0 | 1): number {
  const s = d.rooms
    .filter((r) => !isOutdoor(r.kind) && (level === undefined || r.level === level))
    .reduce((a, r) => a + r.w * r.h, 0)
  return Math.round(s * 10) / 10
}

/** Outdoor area on the plan (terrace, patio, balcony), m². */
export const outdoorArea = (d: { rooms: Room[] }): number =>
  Math.round(d.rooms.filter((r) => isOutdoor(r.kind)).reduce((a, r) => a + r.w * r.h, 0) * 10) / 10

// ───────────────────────────── programme (what rooms a size gets) ─────────────────────────────

export type Program = {
  levels: 1 | 2
  beds: number // bedrooms, the suite included
  suite: boolean
  office: boolean
  wc: boolean
  laundry: boolean
  entry: boolean
  bathrooms: number // full bathrooms, the suite's included
  living: number
  kitchen: number
  parent: number
  bed: number
}

const TWO_LEVEL_BIG: StyleId[] = ['medina', 'cube', 'pierre', 'brique', 'bois', 'pergola', 'tuile', 'beton', 'duplex']
const ODD: StyleId[] = ['cube', 'brique', 'patio', 'tuile', 'djerba', 'jardin']

export function programOf(size: Size, style: StyleId): Program {
  const levels: 1 | 2 = style === 'duplex' || ((size === 200 || size === 250) && TWO_LEVEL_BIG.includes(style)) ? 2 : 1
  const odd = ODD.includes(style)
  switch (size) {
    case 70:
      return { levels, beds: 2, suite: false, office: false, wc: false, laundry: false, entry: false, bathrooms: 1, living: 19, kitchen: 8.5, parent: 12, bed: 11.5 }
    case 85:
      return odd
        ? { levels, beds: 3, suite: false, office: false, wc: false, laundry: false, entry: false, bathrooms: 1, living: 20, kitchen: 9, parent: 12, bed: 11 }
        : { levels, beds: 2, suite: false, office: false, wc: true, laundry: true, entry: false, bathrooms: 1, living: 24, kitchen: 10, parent: 14, bed: 12 }
    case 100:
      return { levels, beds: 3, suite: false, office: false, wc: true, laundry: false, entry: true, bathrooms: 1, living: 26, kitchen: 11, parent: 13.5, bed: 11 }
    case 110:
      return { levels, beds: 3, suite: false, office: true, wc: true, laundry: false, entry: true, bathrooms: 2, living: 27, kitchen: 11.5, parent: 14, bed: 11 }
    case 120:
      return odd
        ? { levels, beds: 4, suite: false, office: false, wc: true, laundry: false, entry: true, bathrooms: 2, living: 27, kitchen: 11.5, parent: 13.5, bed: 10.5 }
        : { levels, beds: 3, suite: true, office: false, wc: true, laundry: false, entry: true, bathrooms: 2, living: 28, kitchen: 12, parent: 15, bed: 11 }
    case 200:
      return { levels, beds: 4, suite: true, office: false, wc: true, laundry: true, entry: true, bathrooms: 3, living: 38, kitchen: 15, parent: 17, bed: 13 }
    case 250:
      return { levels, beds: 5, suite: true, office: true, wc: true, laundry: true, entry: true, bathrooms: 3, living: 44, kitchen: 17, parent: 18, bed: 13.5 }
  }
}

// ───────────────────────────── slicing tree ─────────────────────────────

type LeafN = { t: 'leaf'; kind: RoomKind; a: number; fixed?: number; name?: L; via?: RoomKind }
type SplitN = { t: 'split'; dir: 'x' | 'y'; parts: Node[]; bearing?: boolean; fixed?: number; w?: number }
type Node = LeafN | SplitN

const leaf = (kind: RoomKind, a: number, opt: Partial<Omit<LeafN, 't' | 'kind' | 'a'>> = {}): LeafN => ({ t: 'leaf', kind, a, ...opt })
/** Side by side along x (vertical walls between). */
const row = (parts: Node[], bearing = false): SplitN => ({ t: 'split', dir: 'x', parts: parts.filter(Boolean), bearing })
/** Stacked along y (horizontal walls between). */
const col = (parts: Node[], bearing = false): SplitN => ({ t: 'split', dir: 'y', parts: parts.filter(Boolean), bearing })
const fixedPart = <T extends Node>(n: T, m: number): T => ({ ...n, fixed: m })
const mirror = (n: SplitN, on: boolean): SplitN => (on ? { ...n, parts: [...n.parts].reverse() } : n)

const weight = (n: Node): number => (n.t === 'leaf' ? n.a : n.w ?? n.parts.reduce((s, p) => s + weight(p), 0))

type Cell = { leaf: LeafN; x: number; y: number; w: number; h: number }
type Line = { vertical: boolean; pos: number; from: number; to: number }

const snap = (v: number) => Math.round(v / 0.05) * 0.05
const EPS = 0.001

function slice(n: Node, x: number, y: number, w: number, h: number, cells: Cell[], spines: Line[]) {
  if (n.t === 'leaf') {
    cells.push({ leaf: n, x, y, w, h })
    return
  }
  const along = n.dir === 'x' ? w : h
  const start = n.dir === 'x' ? x : y
  const fixedSum = n.parts.reduce((s, p) => s + (p.fixed ?? 0), 0)
  const rest = Math.max(0, along - fixedSum)
  const ws = n.parts.reduce((s, p) => s + (p.fixed === undefined ? weight(p) : 0), 0) || 1
  let cur = 0
  n.parts.forEach((p, i) => {
    const size = p.fixed ?? (rest * weight(p)) / ws
    const a = i === 0 ? start : snap(start + cur)
    const b = i === n.parts.length - 1 ? start + along : snap(start + cur + size)
    cur += size
    if (i > 0 && n.bearing) {
      spines.push(n.dir === 'x' ? { vertical: true, pos: a, from: y, to: y + h } : { vertical: false, pos: a, from: x, to: x + w })
    }
    if (n.dir === 'x') slice(p, a, y, b - a, h, cells, spines)
    else slice(p, x, a, w, b - a, cells, spines)
  })
}

// ───────────────────────────── room groups ─────────────────────────────

function bedLeaves(p: Program, onlyBeds = false): Node[] {
  const out: Node[] = []
  for (let i = 0; i < p.beds; i++) {
    if (i === 0 && p.suite) {
      out.push(row([leaf('suite', p.parent), col([leaf('sdb', 4.5, { via: 'suite' }), leaf('dressing', 3.5, { via: 'suite' })])]))
    } else {
      out.push(leaf('chambre', i === 0 ? p.parent : p.bed - (i > 2 ? 0.5 : 0)))
    }
  }
  if (onlyBeds) return out
  const sharedBaths = p.bathrooms - (p.suite ? 1 : 0)
  for (let i = 0; i < Math.max(1, sharedBaths); i++) out.push(leaf('sdb', 5.5))
  if (p.office) out.push(leaf('bureau', 8.5))
  return out
}

/** Split items into two rows of balanced weight (largest first). */
function balance(items: Node[]): [Node[], Node[]] {
  const a: Node[] = []
  const b: Node[] = []
  let wa = 0
  let wb = 0
  ;[...items].sort((m, n) => weight(n) - weight(m)).forEach((it) => {
    if (wa <= wb) {
      a.push(it)
      wa += weight(it)
    } else {
      b.push(it)
      wb += weight(it)
    }
  })
  return [a, b]
}

/** Night block with a horizontal corridor in the middle: every room touches it; its end meets the day zone. */
function nightH(items: Node[], corridorLen: number): SplitN {
  const [top, bot] = balance(items)
  const avg = items.reduce((s, n) => s + weight(n), 0) / 2
  const rows = [top, bot].filter((r) => r.length).map((r) => ({ ...row(r), w: avg }))
  return col([rows[0], fixedPart(leaf('couloir', 1.2 * corridorLen), 1.2), rows[1]].filter(Boolean) as Node[], true)
}

/** Night block with a vertical corridor in the middle (its bottom end meets the day zone). */
function nightV(items: Node[], corridorLen: number): SplitN {
  const [l, r] = balance(items)
  const avg = items.reduce((s, n) => s + weight(n), 0) / 2
  return row([{ ...col(l), w: avg }, fixedPart(leaf('couloir', 1.2 * corridorLen), 1.2), { ...col(r), w: avg }], true)
}

/** Day zone: living at the back (garden), kitchen + entry (+ wc, laundry) on the street side. */
// Small service rooms get fixed sizes (gross, walls included) so none comes out as a strip:
// net wc ≥ 0.9 m, entrée ≥ 1.2 m, buanderie ≥ 1.4 m wide, even against an outer wall.
const WC_W = 1.35
const SAS_W = 1.7
const LAUNDRY_W = 1.9
/** Below 100 m² there is no room for a separate laundry on the street side: the kitchen takes the washing machine. */
const KITCHEN_LAUNDRY: L = { ar: 'كوجينة وغسيل', fr: 'Cuisine + buanderie' }
const kitchenOf = (p: Program): LeafN =>
  p.laundry && !p.entry ? leaf('cuisine', p.kitchen + 2.5, { name: KITCHEN_LAUNDRY }) : leaf('cuisine', p.kitchen)

/**
 * Street strip: entry (+ wc) · kitchen · laundry; its weight counts the fixed rooms' real area.
 * narrow day block (linear): fixed depth, the wc over the entry; wide one (L): depth by weight, the wc beside the entry.
 */
function frontService(p: Program, flip: boolean, narrow = true): SplitN {
  const depth = p.entry ? 3.2 : 3.1
  const entryW = p.entry ? (narrow ? 2.2 : 1.9) : SAS_W
  const entree = leaf('entree', p.entry ? 4.5 : 3)
  const wc = p.wc ? fixedPart(leaf('wc', 3.2), WC_W) : null
  const entry = narrow
    ? fixedPart(wc ? col([wc, entree]) : entree, entryW)
    : wc ? fixedPart(row([wc, fixedPart(entree, entryW)]), WC_W + entryW) : fixedPart(entree, entryW)
  const laundry = p.laundry && p.entry ? fixedPart(leaf('buanderie', 3.5), LAUNDRY_W) : null
  const kitchen = kitchenOf(p)
  const strip = mirror(row([entry, kitchen, laundry].filter(Boolean) as Node[]), flip)
  const fixedW = (narrow ? entryW : (wc ? WC_W : 0) + entryW) + (laundry ? LAUNDRY_W : 0)
  return narrow ? { ...fixedPart(strip, depth), w: kitchen.a + fixedW * depth } : { ...strip, w: kitchen.a + fixedW * 2.8 }
}
function dayBlock(p: Program, flip: boolean): SplitN {
  return col([leaf('salon', p.living), frontService(p, flip)])
}

// ───────────────────────────── families ─────────────────────────────

type Family = { levels: Node[]; aspect: number }

function linear(p: Program, flip: boolean, terrace: number): Family {
  const night = nightH(bedLeaves(p), 6)
  const day = dayBlock(p, flip)
  const house = mirror(row([day, night], true), flip)
  return { levels: [terrace ? col([leaf('terrasse', terrace), house]) : house], aspect: 1.5 }
}

function compact(p: Program, flip: boolean): Family {
  const night = nightV(bedLeaves(p), 4)
  const kitchen = kitchenOf(p)
  const street = row([p.wc ? fixedPart(leaf('wc', 2.2), WC_W) : null, leaf('entree', p.entry ? 4.5 : 3)].filter(Boolean) as Node[])
  // below 100 m² the wc + sas band has a fixed depth; its weight is its real area (~1.8 × 3.6 m)
  const svc = p.entry ? col([kitchen, street]) : { ...col([kitchen, fixedPart(street, 1.8)]), w: kitchen.a + 6.5 }
  const front = mirror(row([leaf('salon', p.living), svc]), flip)
  return { levels: [col([night, front], true)], aspect: 1.1 }
}

/** Wet band of a wing: wc of fixed depth, or wc + laundry side by side (laundry takes the rest of the width). */
function wingWet(p: Program): Node | null {
  if (p.wc && p.laundry) return fixedPart(row([fixedPart(leaf('wc', 3.6), 1.45), leaf('buanderie', 3.5)]), 2.0)
  if (p.wc) return fixedPart(leaf('wc', 3.6), 1.45)
  if (p.laundry) return fixedPart(leaf('buanderie', 3.5), 2.0)
  return null
}

/** Central hall («وسط الدار» covered): rooms open on a full-depth séjour; front = entry (medina) or porch (tuile). */
function centralHall(p: Program, porch: boolean): Family {
  const beds = bedLeaves(p)
  // wc a bit bigger in a wing (wc + hand basin), else it comes out too narrow
  const service: Node[] = [leaf('cuisine', p.kitchen), wingWet(p)].filter(Boolean) as Node[]
  const all = [...beds, ...service]
  // left wing: bedrooms first; right wing: the kitchen side; balance by weight
  const left: Node[] = []
  const right: Node[] = [...service]
  let wl = 0
  let wr = right.reduce((s, n) => s + weight(n), 0)
  beds.forEach((b) => {
    if (wl <= wr) {
      left.push(b)
      wl += weight(b)
    } else {
      right.unshift(b)
      wr += weight(b)
    }
  })
  void all
  const front = porch ? leaf('terrasse', p.living * 0.35) : p.entry ? leaf('entree', 5) : null
  const center = col([leaf('sejour', p.living), front].filter(Boolean) as Node[])
  return { levels: [row([col(left), center, col(right)], true)], aspect: 1.35 }
}

/** L: terrace in the back corner (notch) off the living, kitchen + entry on the street, night block beside. */
function lShape(p: Program, flip: boolean, terrace: number): Family {
  const night = nightH(bedLeaves(p), 6)
  const dayCol = col([leaf('terrasse', terrace), leaf('salon', p.living), frontService(p, flip, false)])
  return { levels: [mirror(row([dayCol, night], true), flip)], aspect: 1.5 }
}

/** Patio: wings around an open court; court at the back (U open to the garden) or at the front (Djerba cour). */
function patioU(p: Program, courtFront: boolean): Family {
  const beds = bedLeaves(p)
  // wc a bit bigger in a wing (wc + hand basin), else it comes out too narrow
  const service: Node[] = [leaf('cuisine', p.kitchen), wingWet(p)].filter(Boolean) as Node[]
  const left: Node[] = []
  const right: Node[] = courtFront ? [...service] : [...service].reverse()
  let wl = 0
  let wr = right.reduce((s, n) => s + weight(n), 0)
  beds.forEach((b) => {
    if (wl <= wr) {
      left.push(b)
      wl += weight(b)
    } else {
      if (courtFront) right.unshift(b)
      else right.push(b)
      wr += weight(b)
    }
  })
  const court = leaf('patio', Math.max(14, p.living * 0.8))
  const living = leaf('salon', p.living + (p.entry ? 4 : 0))
  const center = col(courtFront ? [living, court] : [court, living])
  return { levels: [row([col(left), center, col(right)], true)], aspect: 1.25 }
}

/** Two levels, same footprint: a staircase column on one side. Day below, night above, balcony on the stair column. */
function duplexF(p: Program, flip: boolean, small: boolean): Family {
  const sw = 2.4 // staircase width (two flights + well)
  const sl = 3.0 // staircase length
  const open: L = { ar: 'صالون وكوجينة مفتوحة', fr: 'Séjour + cuisine ouverte' }
  const beds = bedLeaves(p, true)
  if (small) {
    // stair at the back + landing; open kitchen below; the bedrooms above
    const svc0 = col([fixedPart(leaf('escalier', 7), sl), fixedPart(leaf('wc', 2.6), 1.2), leaf('entree', 5)])
    const svc1 = col([fixedPart(leaf('escalier', 7), sl), fixedPart(leaf('couloir', 2.6), 1.2), leaf('sdb', 5)])
    const main0 = leaf('sejour', p.living + p.kitchen, { name: open })
    // ~6 m wide: no inner bearing wall needed (the floor spans facade to facade)
    const main1 = col(beds.length > 2 ? [beds[0], row(beds.slice(1))] : beds)
    return {
      levels: [mirror(row([main0, fixedPart(svc0, sw)]), flip), mirror(row([main1, fixedPart(svc1, sw)]), flip)],
      aspect: 1.0,
    }
  }
  const big = p.beds >= 4 && (p.suite || p.beds >= 5) && p.living >= 38
  if (!big) {
    // 100–120 m²: the stair is inside the house. Upstairs = central corridor, two rooms behind, stair + room + bath
    // in front; downstairs = a 2.4 m column (kitchen or office · wc · stair) beside a big living room, with a covered
    // terrace under the upper floor at the front (that gives the upper floor the room it needs).
    const extra: Node[] = []
    for (let i = 1; i < Math.max(1, p.bathrooms - (p.suite ? 1 : 0)); i++) extra.push(leaf('sdb', 4.5))
    // bedrooms of even width (each ≥ 9 m²); the suite keeps its bathroom, its dressing goes
    const even = Math.max(p.parent, p.bed + 2)
    const room = (i: number): Node =>
      i === 0 && p.suite ? row([leaf('suite', even), leaf('sdb', 6, { via: 'suite' })]) : leaf('chambre', even)
    const top = [room(0), room(1)]
    const bot: Node[] = [...Array.from({ length: p.beds - 2 }, (_, i) => room(i + 2)), leaf('sdb', 6.5)]
    const stair = (a: number) => fixedPart(leaf('escalier', a), sw)
    const avg = (top.reduce((s, n) => s + weight(n), 0) + bot.reduce((s, n) => s + weight(n), 0) + 8) / 2
    const up = col(
      [
        { ...mirror(row(top), flip), w: avg },
        fixedPart(leaf('couloir', 8), 1.2),
        { ...mirror(row([stair(8), ...bot]), flip), w: avg },
      ],
      true,
    )
    // the second bathroom (110) is a shower room downstairs, in the wc's place
    const wet = extra.length
      ? leaf('sdb', 2.6, { name: { ar: 'دوش وبيت راحة', fr: 'Douche + WC' } })
      : leaf('wc', 2.6)
    const store = p.office ? leaf('bureau', avg) : leaf('buanderie', avg)
    const side = col([store, fixedPart(wet, 1.2), leaf('escalier', avg)])
    const living = leaf('sejour', p.living + p.kitchen, { name: open })
    const covered = leaf('terrasse', p.living * 0.7, { name: { ar: 'تراس مسقّف', fr: 'Terrasse couverte' } })
    const ground = mirror(row([fixedPart(side, sw), col([living, covered])], true), flip)
    return { levels: [ground, up], aspect: 0.9 }
  }
  // 100–120: one bedroom downstairs (parents), else the upper floor is too tight for 3 rooms
  const down = big || p.beds >= 3 ? 1 : 0
  const sharedBaths = Math.max(1, p.bathrooms - (p.suite ? 1 : 0) - down)
  const up: Node[] = beds.slice(0, beds.length - down)
  for (let i = 1; i < sharedBaths; i++) up.push(leaf('sdb', 5.5))
  if (p.office && !big) up.push(leaf('bureau', 8.5))
  // same split of the stair column on both levels (top 6 · stair · bottom 4) so the stair lines up
  const svc0 = col([p.laundry ? col([fixedPart(leaf('wc', 2), WC_W), leaf('buanderie', 4)]) : leaf('wc', 6), fixedPart(leaf('escalier', 7), sl), leaf('entree', 4)])
  const svc1 = col([leaf('sdb', 6), fixedPart(leaf('escalier', 7), sl), leaf('terrasse', 4, { name: { ar: 'بلكون', fr: 'Balcon' } })])
  const main0 = big
    ? col([row([leaf('cuisine', p.kitchen), ...beds.slice(beds.length - down), leaf('sdb', 5), p.office ? leaf('bureau', 9) : null].filter(Boolean) as Node[]), leaf('salon', p.living)])
    : down
      ? col([row([leaf('cuisine', p.kitchen), leaf('chambre', p.parent)]), leaf('salon', p.living)])
      : leaf('sejour', p.living + p.kitchen, { name: open })
  const main1 = nightH(up, 8)
  return {
    levels: [mirror(row([main0, fixedPart(svc0, sw)], true), flip), mirror(row([main1, fixedPart(svc1, sw)], true), flip)],
    aspect: 1.15,
  }
}

function familyOf(size: Size, style: StyleId, p: Program): Family {
  if (p.levels === 2) {
    const flip = ['cube', 'brique', 'pergola', 'beton'].includes(style)
    return duplexF(p, flip, size <= 85)
  }
  switch (style) {
    case 'cube':
      return linear(p, false, 0)
    case 'bois':
      return linear(p, true, 0)
    case 'pergola':
      return linear(p, false, Math.max(10, size * 0.14))
    case 'brique':
      return compact(p, false)
    case 'beton':
      return compact(p, true)
    case 'medina':
      return centralHall(p, false)
    case 'tuile':
      return centralHall(p, true)
    case 'pierre':
      return lShape(p, false, Math.max(9, size * 0.12))
    case 'jardin':
      return lShape(p, true, Math.max(14, size * 0.2))
    case 'patio':
      return patioU(p, false)
    case 'djerba':
      return patioU(p, true)
    default:
      return linear(p, false, 0)
  }
}

// ───────────────────────────── geometry → rooms, walls, openings ─────────────────────────────

type Plan = { footprint: { w: number; h: number }; rooms: Room[]; walls: Wall[]; openings: Opening[] }

type Adj = { i: number; j: number; vertical: boolean; pos: number; from: number; to: number }

function onSpine(spines: Line[], vertical: boolean, pos: number, from: number, to: number) {
  return spines.some((s) => s.vertical === vertical && Math.abs(s.pos - pos) < EPS && from >= s.from - EPS && to <= s.to + EPS)
}

function bedroomNames(cells: Cell[]): Map<Cell, L> {
  const names = new Map<Cell, L>()
  let n = 1
  const beds = cells.filter((c) => c.leaf.kind === 'chambre')
  const hasSuite = cells.some((c) => c.leaf.kind === 'suite')
  const parents = hasSuite ? null : beds.reduce<Cell | null>((m, c) => (!m || c.w * c.h > m.w * m.h ? c : m), null)
  beds.forEach((c) => {
    if (c === parents) names.set(c, { ar: 'بيت الوالدين', fr: 'Chambre parents' })
    else {
      n++
      names.set(c, { ar: `بيت ${n}`, fr: `Chambre ${n}` })
    }
  })
  return names
}

function buildLevel(node: Node, W: number, H: number, level: 0 | 1, startIdx: number) {
  const cells: Cell[] = []
  const spines: Line[] = []
  slice(node, 0, 0, W, H, cells, spines)
  const T = WALL.bearing
  const t = WALL.partition

  // adjacency
  const adj: Adj[] = []
  for (let i = 0; i < cells.length; i++) {
    for (let j = i + 1; j < cells.length; j++) {
      const a = cells[i]
      const b = cells[j]
      for (const [p, q] of [[a, b], [b, a]] as const) {
        if (Math.abs(p.x + p.w - q.x) < EPS) {
          const from = Math.max(p.y, q.y)
          const to = Math.min(p.y + p.h, q.y + q.h)
          if (to - from > EPS) adj.push({ i: cells.indexOf(p), j: cells.indexOf(q), vertical: true, pos: q.x, from, to })
        }
        if (Math.abs(p.y + p.h - q.y) < EPS) {
          const from = Math.max(p.x, q.x)
          const to = Math.min(p.x + p.w, q.x + q.w)
          if (to - from > EPS) adj.push({ i: cells.indexOf(p), j: cells.indexOf(q), vertical: false, pos: q.y, from, to })
        }
      }
    }
  }
  const out = (c: Cell) => isOutdoor(c.leaf.kind)
  const wallKind = (a: Adj): 'none' | 'bear' | 'part' => {
    const oa = out(cells[a.i])
    const ob = out(cells[a.j])
    if (oa && ob) return 'none'
    if (oa || ob) return 'bear'
    return onSpine(spines, a.vertical, a.pos, a.from, a.to) ? 'bear' : 'part'
  }
  const half = (k: 'none' | 'bear' | 'part') => (k === 'bear' ? T / 2 : k === 'part' ? t / 2 : 0)

  // net rectangles
  const inset = cells.map((c) => {
    const o = out(c)
    const s = { l: 0, r: 0, t: 0, b: 0 }
    if (!o) {
      if (c.x < EPS) s.l = T
      if (c.x + c.w > W - EPS) s.r = T
      if (c.y < EPS) s.t = T
      if (c.y + c.h > H - EPS) s.b = T
    }
    return s
  })
  adj.forEach((a) => {
    const h = half(wallKind(a))
    if (a.vertical) {
      inset[a.i].r = Math.max(inset[a.i].r, h)
      inset[a.j].l = Math.max(inset[a.j].l, h)
    } else {
      inset[a.i].b = Math.max(inset[a.i].b, h)
      inset[a.j].t = Math.max(inset[a.j].t, h)
    }
  })
  const names = bedroomNames(cells)
  const r2 = (v: number) => Math.round(v * 100) / 100
  const rooms: Room[] = cells.map((c, k) => ({
    id: `${level ? 'n1' : 'n0'}-${startIdx + k}-${c.leaf.kind}`,
    kind: c.leaf.kind,
    name: c.leaf.name ?? names.get(c) ?? ROOM_NAMES[c.leaf.kind],
    x: r2(c.x + inset[k].l),
    y: r2(c.y + inset[k].t),
    w: r2(c.w - inset[k].l - inset[k].r),
    h: r2(c.h - inset[k].t - inset[k].b),
    level,
  }))
  // number the bathrooms when there are several on the plan
  const sdbs = rooms.filter((r) => r.kind === 'sdb')
  if (sdbs.length > 1) sdbs.forEach((r, k) => (r.name = { ar: `حمّام ${k + 1}`, fr: `Salle de bain ${k + 1}` }))

  // walls (centre lines), clamped inside the footprint
  const cx = (v: number) => Math.min(W - T / 2, Math.max(T / 2, v))
  const cy = (v: number) => Math.min(H - T / 2, Math.max(T / 2, v))
  const raw: (Wall & { k: 'bear' | 'part' })[] = []
  adj.forEach((a) => {
    const k = wallKind(a)
    if (k === 'none') return
    if (a.vertical) raw.push({ x1: a.pos, y1: cy(a.from), x2: a.pos, y2: cy(a.to), loadBearing: k === 'bear', level, k })
    else raw.push({ x1: cx(a.from), y1: a.pos, x2: cx(a.to), y2: a.pos, loadBearing: k === 'bear', level, k })
  })
  cells.forEach((c) => {
    if (out(c)) return
    if (c.x < EPS) raw.push({ x1: T / 2, y1: cy(c.y), x2: T / 2, y2: cy(c.y + c.h), loadBearing: true, level, k: 'bear' })
    if (c.x + c.w > W - EPS) raw.push({ x1: W - T / 2, y1: cy(c.y), x2: W - T / 2, y2: cy(c.y + c.h), loadBearing: true, level, k: 'bear' })
    if (c.y < EPS) raw.push({ x1: cx(c.x), y1: T / 2, x2: cx(c.x + c.w), y2: T / 2, loadBearing: true, level, k: 'bear' })
    if (c.y + c.h > H - EPS) raw.push({ x1: cx(c.x), y1: H - T / 2, x2: cx(c.x + c.w), y2: H - T / 2, loadBearing: true, level, k: 'bear' })
  })
  const walls = mergeWalls(raw)

  // openings
  const openings: Opening[] = []
  const used = new Set<string>()
  const key = (i: number, j: number) => (i < j ? `${i}-${j}` : `${j}-${i}`)
  const sideOf = (a: Adj, i: number) => {
    // net overlap of the two rooms along the shared wall
    const ri = rooms[a.i]
    const rj = rooms[a.j]
    const lo = a.vertical ? Math.max(ri.y, rj.y) : Math.max(ri.x, rj.x)
    const hi = a.vertical ? Math.min(ri.y + ri.h, rj.y + rj.h) : Math.min(ri.x + ri.w, rj.x + rj.w)
    void i
    return { lo, hi }
  }
  const addDoor = (a: Adj, len: number, atStart: boolean) => {
    const { lo, hi } = sideOf(a, a.i)
    const span = hi - lo
    if (span < 0.75) return false
    const L = Math.min(len, span - 0.1)
    const s = len >= PASSAGE_MIN ? lo + (span - L) / 2 : atStart ? lo + 0.1 : hi - 0.1 - L
    openings.push({ kind: 'door', x: a.vertical ? a.pos : r2(s), y: a.vertical ? r2(s) : a.pos, len: r2(L), vertical: a.vertical, level })
    used.add(key(a.i, a.j))
    return true
  }
  const neighbours = (i: number) => adj.filter((a) => a.i === i || a.j === i).map((a) => ({ a, other: a.i === i ? a.j : a.i }))
  const ACCESS: Partial<Record<RoomKind, RoomKind[]>> = {
    chambre: ['couloir', 'entree', 'escalier', 'sejour', 'salon', 'patio', 'terrasse'],
    suite: ['couloir', 'entree', 'escalier', 'sejour', 'salon', 'patio', 'terrasse'],
    bureau: ['couloir', 'entree', 'sejour', 'salon', 'escalier', 'patio', 'terrasse'],
    sdb: ['couloir', 'escalier', 'entree', 'sejour', 'salon', 'patio', 'chambre'],
    wc: ['entree', 'couloir', 'escalier', 'salon', 'sejour', 'cuisine', 'patio'],
    cuisine: ['salon', 'sejour', 'entree', 'couloir', 'patio', 'terrasse'],
    buanderie: ['cuisine', 'couloir', 'entree', 'patio'],
    dressing: ['suite', 'chambre'],
    couloir: ['salon', 'sejour', 'entree', 'escalier'],
    entree: ['salon', 'sejour', 'couloir', 'escalier'],
    escalier: ['salon', 'sejour', 'entree', 'couloir'],
    salon: ['patio', 'terrasse', 'cuisine'],
    sejour: ['terrasse', 'patio'],
  }
  cells.forEach((c, i) => {
    const kind = c.leaf.kind
    const order = c.leaf.via ? [c.leaf.via] : ACCESS[kind]
    if (!order) return
    const nb = neighbours(i)
    for (const want of order) {
      const hit = nb.find(({ a, other }) => cells[other].leaf.kind === want && !used.has(key(a.i, a.j)) && sideOf(a, i).hi - sideOf(a, i).lo >= 0.75)
      if (!hit) continue
      const passage = (isCirculation(kind) && (isDay(cells[hit.other].leaf.kind) || isCirculation(cells[hit.other].leaf.kind))) || (isDay(kind) && isOutdoor(cells[hit.other].leaf.kind))
      const len = passage ? (isOutdoor(cells[hit.other].leaf.kind) ? 2.2 : 1.4) : kind === 'cuisine' ? 0.9 : kind === 'wc' || kind === 'dressing' || kind === 'buanderie' ? 0.7 : 0.8
      if (isDay(kind) && isOutdoor(cells[hit.other].leaf.kind)) {
        // big sliding glass onto the terrace / patio
        const { lo, hi } = sideOf(hit.a, i)
        const L = Math.min(2.6, hi - lo - 0.4)
        if (L > 1) openings.push({ kind: 'baie', x: hit.a.vertical ? hit.a.pos : r2(lo + (hi - lo - L) / 2), y: hit.a.vertical ? r2(lo + (hi - lo - L) / 2) : hit.a.pos, len: r2(L), vertical: hit.a.vertical, level })
        used.add(key(hit.a.i, hit.a.j))
        if (kind === 'salon' || kind === 'sejour') break
        continue
      }
      if (addDoor(hit.a, len, true)) break
    }
  })

  // entrance door on the street side (level 0 only)
  if (level === 0) {
    const pick = (kinds: RoomKind[]) => {
      for (const k of kinds) {
        const i = cells.findIndex((c) => c.leaf.kind === k && c.y + c.h > H - EPS)
        if (i >= 0) return i
      }
      return -1
    }
    let i = pick(['entree', 'salon', 'sejour'])
    if (i >= 0) {
      const r = rooms[i]
      const L = 1.0
      openings.push({ kind: 'door', x: r2(r.x + r.w / 2 - L / 2), y: H - T / 2, len: L, vertical: false, level })
    } else {
      // front is a terrace / court: enter from it
      i = cells.findIndex((c) => c.leaf.kind === 'entree' || isDay(c.leaf.kind))
      const a = adj.find((x) => (x.i === i || x.j === i) && isOutdoor(cells[x.i === i ? x.j : x.i].leaf.kind) && !x.vertical)
      if (a) {
        const r = rooms[i]
        openings.push({ kind: 'door', x: r2(r.x + 0.3), y: a.pos, len: 1.0, vertical: false, level })
      }
    }
  }

  // windows on outer walls (and walls facing a court / terrace)
  const WIN: Partial<Record<RoomKind, number>> = {
    salon: 1.8, sejour: 1.6, chambre: 1.2, suite: 1.4, bureau: 1.2, cuisine: 1.0, sdb: 0.6, wc: 0.5, buanderie: 0.6, escalier: 0.8, entree: 0.6,
  }
  cells.forEach((c, i) => {
    const len = WIN[c.leaf.kind]
    if (!len || out(c)) return
    const r = rooms[i]
    type Side = { vertical: boolean; pos: number; lo: number; hi: number; faces: 'out' | 'court' }
    const sides: Side[] = []
    if (c.x < EPS) sides.push({ vertical: true, pos: T / 2, lo: r.y, hi: r.y + r.h, faces: 'out' })
    if (c.x + c.w > W - EPS) sides.push({ vertical: true, pos: W - T / 2, lo: r.y, hi: r.y + r.h, faces: 'out' })
    if (c.y < EPS) sides.push({ vertical: false, pos: T / 2, lo: r.x, hi: r.x + r.w, faces: 'out' })
    if (c.y + c.h > H - EPS) sides.push({ vertical: false, pos: H - T / 2, lo: r.x, hi: r.x + r.w, faces: 'out' })
    neighbours(i).forEach(({ a, other }) => {
      if (!out(cells[other]) || used.has(key(a.i, a.j))) return
      const ro = rooms[other]
      const lo = a.vertical ? Math.max(r.y, ro.y) : Math.max(r.x, ro.x)
      const hi = a.vertical ? Math.min(r.y + r.h, ro.y + ro.h) : Math.min(r.x + r.w, ro.x + ro.w)
      sides.push({ vertical: a.vertical, pos: a.pos, lo, hi, faces: 'court' })
    })
    if (!sides.length) return
    const usable = (s: Side) => s.hi - s.lo >= Math.min(len + 0.5, 1.3)
    sides.sort((m, n) => (usable(n) ? 1 : 0) - (usable(m) ? 1 : 0) || (n.faces === 'court' ? 1 : 0) - (m.faces === 'court' ? 1 : 0) || n.hi - n.lo - (m.hi - m.lo))
    let left = c.leaf.kind === 'salon' || c.leaf.kind === 'sejour' ? 2 : 1
    sides.forEach((s) => {
      if (left <= 0) return
      const span = s.hi - s.lo
      const L = Math.min(len, span - 0.5)
      if (L < 0.4) return
      let start = s.lo + (span - L) / 2
      // keep clear of a door already on this wall
      const clash = openings.find((o) => o.level === level && o.vertical === s.vertical && Math.abs((o.vertical ? o.x : o.y) - s.pos) < EPS && (o.vertical ? o.y : o.x) < start + L && (o.vertical ? o.y : o.x) + o.len > start)
      if (clash) {
        const cs = clash.vertical ? clash.y : clash.x
        const after = cs + clash.len + 0.3
        if (after + L <= s.hi - 0.1) start = after
        else if (cs - 0.3 - L >= s.lo + 0.1) start = cs - 0.3 - L
        else return
      }
      openings.push({ kind: 'window', x: s.vertical ? s.pos : r2(start), y: s.vertical ? r2(start) : s.pos, len: r2(L), vertical: s.vertical, level })
      left--
    })
  })

  return { rooms, walls, openings, cells }
}

function mergeWalls(raw: (Wall & { k: string })[]): Wall[] {
  const groups = new Map<string, (Wall & { k: string })[]>()
  raw.forEach((w) => {
    const vertical = Math.abs(w.x1 - w.x2) < EPS
    const k = `${w.level}|${vertical ? 'v' : 'h'}|${(vertical ? w.x1 : w.y1).toFixed(3)}|${w.loadBearing}`
    const list = groups.get(k) ?? []
    list.push(w)
    groups.set(k, list)
  })
  const out: Wall[] = []
  groups.forEach((list, k) => {
    const vertical = k.split('|')[1] === 'v'
    const segs = list
      .map((w) => (vertical ? [Math.min(w.y1, w.y2), Math.max(w.y1, w.y2)] : [Math.min(w.x1, w.x2), Math.max(w.x1, w.x2)]))
      .sort((a, b) => a[0] - b[0])
    const pos = vertical ? list[0].x1 : list[0].y1
    let cur = [...segs[0]]
    const flush = () => {
      if (cur[1] - cur[0] < EPS) return
      out.push(
        vertical
          ? { x1: pos, y1: cur[0], x2: pos, y2: cur[1], loadBearing: list[0].loadBearing, level: list[0].level }
          : { x1: cur[0], y1: pos, x2: cur[1], y2: pos, loadBearing: list[0].loadBearing, level: list[0].level },
      )
    }
    segs.slice(1).forEach((s) => {
      if (s[0] <= cur[1] + EPS) cur[1] = Math.max(cur[1], s[1])
      else {
        flush()
        cur = [...s]
      }
    })
    flush()
  })
  // round for clean output
  return out.map((w) => ({ ...w, x1: +w.x1.toFixed(3), y1: +w.y1.toFixed(3), x2: +w.x2.toFixed(3), y2: +w.y2.toFixed(3) }))
}

const MIN_SHORT: Partial<Record<RoomKind, number>> = { chambre: 2.8, suite: 3.2, salon: 3.5, sejour: 3.3, cuisine: 2.4, bureau: 2.3, sdb: 1.6, wc: 1.0, entree: 1.3, buanderie: 1.5, dressing: 1.2 }
const MAX_RATIO: Partial<Record<RoomKind, number>> = { chambre: 1.6, suite: 1.6, salon: 2.0, sejour: 2.2, cuisine: 2.2, bureau: 1.8, sdb: 2.4, wc: 2.6, entree: 3, buanderie: 2.6, dressing: 2.6, couloir: 99, escalier: 99 }
const MIN_AREA: Partial<Record<RoomKind, number>> = { chambre: 9, suite: 12, salon: 18, sejour: 18, cuisine: 7.5, sdb: 3.8, bureau: 6, wc: 1.4 }

/** Lower is better: rooms too narrow, too long or too small. */
function badness(rooms: Room[]): number {
  let pen = 0
  rooms.forEach((r) => {
    if (isOutdoor(r.kind)) return
    const s = Math.min(r.w, r.h)
    const l = Math.max(r.w, r.h)
    pen += 10 * Math.max(0, (MIN_SHORT[r.kind] ?? 0.9) - s)
    pen += 3 * Math.max(0, l / Math.max(s, 0.1) - (MAX_RATIO[r.kind] ?? 3))
    pen += 2 * Math.max(0, (MIN_AREA[r.kind] ?? 0) - r.w * r.h)
  })
  return pen
}

function planAt(size: Size, fam: Family, aspect: number): Plan {
  const outdoorW = (n: Node): number => (n.t === 'leaf' ? (isOutdoor(n.kind) ? n.a : 0) : n.parts.reduce((s, q) => s + outdoorW(q), 0))
  let F = size / fam.levels.length + outdoorW(fam.levels[0])
  let W = 0
  let H = 0
  for (let k = 0; k < 6; k++) {
    W = snap(Math.sqrt(F * aspect))
    H = snap(F / W)
    // built (covered) area = footprint minus the outdoor cells, summed over the levels
    let built = 0
    fam.levels.forEach((n) => {
      const cells: Cell[] = []
      slice(n, 0, 0, W, H, cells, [])
      built += cells.filter((c) => !isOutdoor(c.leaf.kind)).reduce((s, c) => s + c.w * c.h, 0)
    })
    if (Math.abs(built - size) < 0.6) break
    F *= size / built
  }
  const rooms: Room[] = []
  const walls: Wall[] = []
  const openings: Opening[] = []
  fam.levels.forEach((n, lv) => {
    const r = buildLevel(n, W, H, lv as 0 | 1, rooms.length)
    rooms.push(...r.rooms)
    walls.push(...r.walls)
    openings.push(...r.openings)
  })
  return { footprint: { w: +W.toFixed(2), h: +H.toFixed(2) }, rooms, walls, openings }
}

/**
 * Build the plan of a size × style. The footprint is sized so the built (covered) area matches the gross size;
 * its proportions are chosen among a range so no room comes out as a strip.
 */
export function buildPlan(size: Size, style: StyleId): Plan {
  const p = programOf(size, style)
  const fam = familyOf(size, style, p)
  let best: Plan | null = null
  let bestScore = Infinity
  for (let k = 0; k <= 14; k++) {
    const aspect = 0.8 + k * 0.12
    const plan = planAt(size, fam, aspect)
    const score = badness(plan.rooms) + 0.5 * Math.abs(Math.log(aspect / fam.aspect))
    if (score < bestScore) {
      best = plan
      bestScore = score
    }
  }
  return best as Plan
}
