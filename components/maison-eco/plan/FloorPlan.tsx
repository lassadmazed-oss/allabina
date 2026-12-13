'use client'
// «المنزل الاقتصادي السريع» — architect floor plan (agent 2, 13/12).
// Technical drawing in SVG (not an icon): poché walls, door swings, windows, room names + m², cotes, north, scale.
// Units: the viewBox is in centimetres (1 m = 100), so it stays crisp at any width.
import { useId } from 'react'
import { PASSAGE_MIN, WALL, isOutdoor } from '@/lib/maison-eco/plans'
import type { Design, Opening, Room, RoomKind, Wall } from '@/lib/maison-eco/types'

export type PlanLocale = 'ar' | 'fr'

export type FloorPlanProps = {
  design: Pick<Design, 'footprint' | 'rooms' | 'walls' | 'openings' | 'name'>
  level?: 0 | 1
  /** Murs porteurs in amber. */
  showBearing?: boolean
  /** Room id to highlight (e.g. from a list hover). */
  highlightRoom?: string | null
  onRoomHover?: (id: string | null) => void
  locale: PlanLocale
  className?: string
}

const K = 100 // cm per metre
const INK = '#1d1d1f'
const PART = '#55595f'
const AMBER = '#e8a317'
const AMBER_EDGE = '#9a6a00'
const PAPER = '#ffffff'
const HL = '#ffd84d'

const FILL: Record<RoomKind, string> = {
  salon: '#f7efe1',
  sejour: '#f7efe1',
  cuisine: '#f3e7d3',
  chambre: '#eaf0f6',
  suite: '#e4ecf5',
  bureau: '#eef0e6',
  sdb: '#e3f1f1',
  wc: '#e3f1f1',
  buanderie: '#e9eef0',
  dressing: '#eef0f4',
  entree: '#f2f2f0',
  couloir: '#f2f2f0',
  escalier: '#f0efed',
  garage: '#eeeeee',
  terrasse: '#ffffff',
  patio: '#ffffff',
}

// Who a door opens into: the room with the higher rank.
const RANK: Record<RoomKind, number> = {
  terrasse: 0, patio: 0, couloir: 1, entree: 1, escalier: 1, salon: 2, sejour: 2, garage: 2, cuisine: 3,
  chambre: 4, suite: 4, bureau: 4, sdb: 5, wc: 5, dressing: 5, buanderie: 5,
}

const isVertical = (w: Wall) => Math.abs(w.x1 - w.x2) < 1e-6
const fmt = (m: number, locale: PlanLocale) => (locale === 'fr' ? m.toFixed(2).replace('.', ',') : m.toFixed(2))
// «m²» in both languages: «م²» breaks in right-to-left SVG text.
const fmtArea = (a: number, locale: PlanLocale) => `${locale === 'fr' ? a.toFixed(1).replace('.', ',') : a.toFixed(1)} m²`

function roomAt(rooms: Room[], x: number, y: number): Room | null {
  return rooms.find((r) => x >= r.x - 0.02 && x <= r.x + r.w + 0.02 && y >= r.y - 0.02 && y <= r.y + r.h + 0.02) ?? null
}

/** Wall pieces with the openings cut out; ends extended by half the thickness only at real wall ends. */
function wallPieces(w: Wall, openings: Opening[]) {
  const v = isVertical(w)
  const t = w.loadBearing ? WALL.bearing : WALL.partition
  const a = v ? Math.min(w.y1, w.y2) : Math.min(w.x1, w.x2)
  const b = v ? Math.max(w.y1, w.y2) : Math.max(w.x1, w.x2)
  const pos = v ? w.x1 : w.y1
  const cuts = openings
    .filter((o) => o.vertical === v && Math.abs((v ? o.x : o.y) - pos) < 0.01)
    .map((o) => [v ? o.y : o.x, (v ? o.y : o.x) + o.len] as const)
    .filter(([s, e]) => e > a - 0.01 && s < b + 0.01)
    .sort((m, n) => m[0] - n[0])
  const pieces: { p: number; q: number; ep: number; eq: number }[] = []
  let cur = a
  let curExt = t / 2
  cuts.forEach(([s, e]) => {
    if (s > cur + 0.005) pieces.push({ p: cur, q: s, ep: curExt, eq: 0 })
    cur = Math.max(cur, e)
    curExt = 0
  })
  if (b > cur + 0.005) pieces.push({ p: cur, q: b, ep: curExt, eq: t / 2 })
  return pieces.map(({ p, q, ep, eq }) =>
    v
      ? { x: (pos - t / 2) * K, y: (p - ep) * K, w: t * K, h: (q + eq - (p - ep)) * K }
      : { x: (p - ep) * K, y: (pos - t / 2) * K, w: (q + eq - (p - ep)) * K, h: t * K },
  )
}

function wallOf(o: Opening, walls: Wall[]): Wall | undefined {
  return walls.find((w) => {
    const v = isVertical(w)
    if (v !== o.vertical) return false
    const pos = v ? w.x1 : w.y1
    if (Math.abs((v ? o.x : o.y) - pos) > 0.01) return false
    const a = v ? Math.min(w.y1, w.y2) : Math.min(w.x1, w.x2)
    const b = v ? Math.max(w.y1, w.y2) : Math.max(w.x1, w.x2)
    const s = v ? o.y : o.x
    return s >= a - 0.01 && s + o.len <= b + 0.01
  })
}

function OpeningMark({ o, walls, rooms }: { o: Opening; walls: Wall[]; rooms: Room[] }) {
  const w = wallOf(o, walls)
  const t = w?.loadBearing === false ? WALL.partition : WALL.bearing
  const v = o.vertical
  // the opening as a rectangle across the wall
  const x0 = v ? o.x - t / 2 : o.x
  const y0 = v ? o.y : o.y - t / 2
  const ww = v ? t : o.len
  const hh = v ? o.len : t
  if (o.kind === 'window' || o.kind === 'baie') {
    const lines =
      o.kind === 'window'
        ? [0.15, 0.5, 0.85]
        : [0.12, 0.42, 0.58, 0.88]
    return (
      <g>
        <rect x={x0 * K} y={y0 * K} width={ww * K} height={hh * K} fill={PAPER} stroke={INK} strokeWidth={1.4} />
        {lines.map((f) =>
          v ? (
            <line key={f} x1={(x0 + t * f) * K} y1={y0 * K} x2={(x0 + t * f) * K} y2={(y0 + hh) * K} stroke={INK} strokeWidth={f === 0.5 || (o.kind === 'baie' && (f === 0.42 || f === 0.58)) ? 1.6 : 0.9} />
          ) : (
            <line key={f} x1={x0 * K} y1={(y0 + t * f) * K} x2={(x0 + ww) * K} y2={(y0 + t * f) * K} stroke={INK} strokeWidth={f === 0.5 || (o.kind === 'baie' && (f === 0.42 || f === 0.58)) ? 1.6 : 0.9} />
          ),
        )}
      </g>
    )
  }
  // door or passage
  const cx = v ? o.x : o.x + o.len / 2
  const cy = v ? o.y + o.len / 2 : o.y
  const plus = roomAt(rooms, cx + (v ? 0.4 : 0), cy + (v ? 0 : 0.4))
  const minus = roomAt(rooms, cx - (v ? 0.4 : 0), cy - (v ? 0 : 0.4))
  if (o.len >= PASSAGE_MIN) {
    // open passage: lintel shown dashed on both faces
    return (
      <g stroke={INK} strokeWidth={1} strokeDasharray="8 6" fill="none">
        {v ? (
          <>
            <line x1={(o.x - t / 2) * K} y1={o.y * K} x2={(o.x - t / 2) * K} y2={(o.y + o.len) * K} />
            <line x1={(o.x + t / 2) * K} y1={o.y * K} x2={(o.x + t / 2) * K} y2={(o.y + o.len) * K} />
          </>
        ) : (
          <>
            <line x1={o.x * K} y1={(o.y - t / 2) * K} x2={(o.x + o.len) * K} y2={(o.y - t / 2) * K} />
            <line x1={o.x * K} y1={(o.y + t / 2) * K} x2={(o.x + o.len) * K} y2={(o.y + t / 2) * K} />
          </>
        )}
      </g>
    )
  }
  const rp = plus ? RANK[plus.kind] : -1
  const rm = minus ? RANK[minus.kind] : -1
  const s = rp >= rm ? 1 : -1
  const L = o.len
  let leaf: string
  let arc: string
  if (!v) {
    const yf = o.y + (s * t) / 2
    leaf = `M${o.x * K},${yf * K} L${o.x * K},${(yf + s * L) * K}`
    arc = `M${o.x * K},${(yf + s * L) * K} A${L * K},${L * K} 0 0 ${s > 0 ? 0 : 1} ${(o.x + L) * K},${yf * K}`
  } else {
    const xf = o.x + (s * t) / 2
    leaf = `M${xf * K},${o.y * K} L${(xf + s * L) * K},${o.y * K}`
    arc = `M${(xf + s * L) * K},${o.y * K} A${L * K},${L * K} 0 0 ${s > 0 ? 1 : 0} ${xf * K},${(o.y + L) * K}`
  }
  return (
    <g fill="none" stroke={INK}>
      <path d={arc} strokeWidth={0.9} strokeDasharray="5 4" />
      <path d={leaf} strokeWidth={2.4} />
    </g>
  )
}

function Stairs({ r }: { r: Room }) {
  const along = r.w >= r.h ? 'x' : 'y'
  const n = Math.floor((along === 'x' ? r.w : r.h) / 0.28)
  const lines = []
  for (let i = 1; i < n; i++) {
    const d = i * 0.28
    lines.push(
      along === 'x' ? (
        <line key={i} x1={(r.x + d) * K} y1={r.y * K} x2={(r.x + d) * K} y2={(r.y + r.h) * K} />
      ) : (
        <line key={i} x1={r.x * K} y1={(r.y + d) * K} x2={(r.x + r.w) * K} y2={(r.y + d) * K} />
      ),
    )
  }
  const mid = along === 'x' ? r.y + r.h / 2 : r.x + r.w / 2
  return (
    <g stroke={PART} strokeWidth={0.9}>
      {lines}
      {along === 'x' ? (
        <line x1={r.x * K} y1={mid * K} x2={(r.x + r.w) * K} y2={mid * K} strokeWidth={1.6} />
      ) : (
        <line x1={mid * K} y1={r.y * K} x2={mid * K} y2={(r.y + r.h) * K} strokeWidth={1.6} />
      )}
    </g>
  )
}

/** A dimension line (cote) between a and b, horizontal (at y) or vertical (at x), text in metres. */
function Cote({ a, b, at, vertical, locale, big }: { a: number; b: number; at: number; vertical: boolean; locale: PlanLocale; big?: boolean }) {
  const len = b - a
  if (len < 0.3) return null
  const fs = big ? 30 : 24
  const tick = 9
  if (!vertical) {
    return (
      <g stroke={INK} strokeWidth={1}>
        <line x1={a * K} y1={at * K} x2={b * K} y2={at * K} />
        {[a, b].map((p) => (
          <line key={p} x1={p * K - tick} y1={at * K + tick} x2={p * K + tick} y2={at * K - tick} strokeWidth={1.8} />
        ))}
        <text x={((a + b) / 2) * K} y={at * K - 9} textAnchor="middle" fontSize={fs} fill={INK} stroke="none" direction="ltr">
          {fmt(len, locale)}
        </text>
      </g>
    )
  }
  const cx = at * K
  const cy = ((a + b) / 2) * K
  return (
    <g stroke={INK} strokeWidth={1}>
      <line x1={cx} y1={a * K} x2={cx} y2={b * K} />
      {[a, b].map((p) => (
        <line key={p} x1={cx - tick} y1={p * K + tick} x2={cx + tick} y2={p * K - tick} strokeWidth={1.8} />
      ))}
      <text x={cx - 9} y={cy} textAnchor="middle" fontSize={fs} fill={INK} stroke="none" direction="ltr" transform={`rotate(-90 ${cx - 9} ${cy})`}>
        {fmt(len, locale)}
      </text>
    </g>
  )
}

/** Positions (m) where walls of the given orientation meet a facade, for the chain of cotes. */
function chain(walls: Wall[], vertical: boolean, edge: number, size: number): number[] {
  const T = WALL.bearing
  const pts = new Set<number>([0, size])
  walls.forEach((w) => {
    if (isVertical(w) !== vertical) return
    const pos = vertical ? w.x1 : w.y1
    if (pos < T || pos > size - T) return
    const lo = vertical ? Math.min(w.y1, w.y2) : Math.min(w.x1, w.x2)
    const hi = vertical ? Math.max(w.y1, w.y2) : Math.max(w.x1, w.x2)
    void lo
    if (Math.abs(hi - (edge - T / 2)) < 0.02) pts.add(+pos.toFixed(2))
  })
  return [...pts].sort((a, b) => a - b)
}

export function FloorPlan({ design, level = 0, showBearing = false, highlightRoom = null, onRoomHover, locale, className }: FloorPlanProps) {
  const uid = useId().replace(/[:]/g, '')
  const W = design.footprint.w
  const H = design.footprint.h
  const rooms = design.rooms.filter((r) => r.level === level)
  const walls = design.walls.filter((w) => w.level === level)
  const openings = design.openings.filter((o) => o.level === level)
  const M = 1.5 // margin for cotes (m)
  const bottomExtra = 1.3 // scale bar + north
  const vb = `${-M * K} ${-M * K} ${(W + 2 * M) * K} ${(H + 2 * M + bottomExtra) * K}`
  const bottomChain = chain(walls, true, H, W)
  const rightChain = chain(walls, false, W, H)
  const hatch = `h${uid}`
  const dots = `d${uid}`
  const title = `${design.name[locale]} — ${locale === 'ar' ? (level ? 'الطابق' : 'الطابق الأرضي') : level ? 'Étage' : 'Rez-de-chaussée'}`

  return (
    <svg
      viewBox={vb}
      className={className}
      width="100%"
      role="img"
      aria-label={title}
      style={{ display: 'block', fontFamily: 'inherit', background: PAPER }}
      onMouseLeave={onRoomHover ? () => onRoomHover(null) : undefined}
    >
      <title>{title}</title>
      <defs>
        <pattern id={hatch} width={22} height={22} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1={0} y1={0} x2={0} y2={22} stroke="#b9b3a7" strokeWidth={1.2} />
        </pattern>
        <pattern id={dots} width={40} height={40} patternUnits="userSpaceOnUse">
          <rect width={40} height={40} fill="#fbf8f1" />
          <path d="M0 20H40M20 0V40" stroke="#e3dccd" strokeWidth={1} />
        </pattern>
      </defs>

      {/* rooms */}
      {rooms.map((r) => {
        const out = isOutdoor(r.kind)
        const hl = highlightRoom === r.id
        return (
          <rect
            key={r.id}
            x={r.x * K}
            y={r.y * K}
            width={r.w * K}
            height={r.h * K}
            fill={hl ? HL : out ? (r.kind === 'patio' ? `url(#${dots})` : `url(#${hatch})`) : FILL[r.kind]}
            fillOpacity={hl ? 0.75 : 1}
            stroke={out ? '#b9b3a7' : 'none'}
            strokeWidth={out ? 1.5 : 0}
            strokeDasharray={out ? '10 6' : undefined}
            onMouseEnter={onRoomHover ? () => onRoomHover(r.id) : undefined}
            style={onRoomHover ? { cursor: 'pointer' } : undefined}
          />
        )
      })}
      {rooms.filter((r) => r.kind === 'escalier').map((r) => <Stairs key={`s${r.id}`} r={r} />)}

      {/* walls: partitions first, murs porteurs on top */}
      <g fill={PART}>
        {walls.filter((w) => !w.loadBearing).flatMap((w, i) => wallPieces(w, openings).map((p, j) => <rect key={`p${i}-${j}`} x={p.x} y={p.y} width={p.w} height={p.h} />))}
      </g>
      <g fill={showBearing ? AMBER : INK} stroke={showBearing ? AMBER_EDGE : 'none'} strokeWidth={showBearing ? 1.2 : 0}>
        {walls.filter((w) => w.loadBearing).flatMap((w, i) => wallPieces(w, openings).map((p, j) => <rect key={`b${i}-${j}`} x={p.x} y={p.y} width={p.w} height={p.h} />))}
      </g>

      {/* openings */}
      {openings.map((o, i) => (
        <OpeningMark key={i} o={o} walls={walls} rooms={rooms} />
      ))}

      {/* labels */}
      {rooms.map((r) => {
        if (r.kind === 'escalier' && r.w * r.h < 4) return null
        const name = r.name[locale]
        const area = fmtArea(r.w * r.h, locale)
        const fit = Math.min(0.42, (r.w - 0.15) / (Math.max(name.length, 6) * 0.5), r.h / 3.2)
        const fs = Math.max(0.16, fit) * K
        const cx = (r.x + r.w / 2) * K
        const cy = (r.y + r.h / 2) * K
        return (
          <g key={`l${r.id}`} textAnchor="middle" pointerEvents="none">
            <text x={cx} y={cy - fs * 0.15} fontSize={fs} fontWeight={600} fill={INK}>
              {name}
            </text>
            {!isOutdoor(r.kind) || r.w * r.h > 6 ? (
              <text x={cx} y={cy + fs * 1.05} fontSize={fs * 0.82} fill="#5b5f66" direction="ltr">
                {area}
              </text>
            ) : null}
          </g>
        )
      })}

      {/* cotes: overall on top / left, chains at the bottom / right */}
      <Cote a={0} b={W} at={-0.9} vertical={false} locale={locale} big />
      <Cote a={0} b={H} at={-0.9} vertical locale={locale} big />
      {bottomChain.slice(1).map((p, i) => (
        <Cote key={`bc${i}`} a={bottomChain[i]} b={p} at={H + 0.6} vertical={false} locale={locale} />
      ))}
      {rightChain.slice(1).map((p, i) => (
        <Cote key={`rc${i}`} a={rightChain[i]} b={p} at={W + 0.75} vertical locale={locale} />
      ))}
      {/* extension lines */}
      <g stroke="#8a8f96" strokeWidth={0.8}>
        <line x1={0} y1={-1.05 * K} x2={0} y2={-0.1 * K} />
        <line x1={W * K} y1={-1.05 * K} x2={W * K} y2={-0.1 * K} />
        <line x1={-1.05 * K} y1={0} x2={-0.1 * K} y2={0} />
        <line x1={-1.05 * K} y1={H * K} x2={-0.1 * K} y2={H * K} />
      </g>

      {/* street side */}
      <text x={(W / 2) * K} y={(H + 1.25) * K} textAnchor="middle" fontSize={24} fill="#8a8f96" letterSpacing={2}>
        {locale === 'ar' ? 'الشارع' : 'RUE'}
      </text>

      {/* scale bar 0–1–2–5 m */}
      <g transform={`translate(0 ${(H + 2.05) * K})`}>
        {[0, 1, 2, 3, 4].map((i) => (
          <rect key={i} x={i * K} y={0} width={K} height={14} fill={i % 2 ? PAPER : INK} stroke={INK} strokeWidth={1.2} />
        ))}
        {[0, 1, 2, 5].map((m) => (
          <text key={m} x={m * K} y={42} fontSize={22} textAnchor="middle" fill={INK} direction="ltr">
            {m}
          </text>
        ))}
        <text x={5.35 * K} y={14} fontSize={22} fill={INK} direction="ltr">
          m
        </text>
      </g>

      {/* north arrow */}
      <g transform={`translate(${(W + 0.75) * K} ${(H + 2.1) * K})`}>
        <circle r={34} fill={PAPER} stroke={INK} strokeWidth={1.4} />
        <path d="M0 -28 L12 14 L0 6 L-12 14 Z" fill={INK} />
        <text y={-40} fontSize={22} fontWeight={700} textAnchor="middle" fill={INK}>
          N
        </text>
      </g>
    </svg>
  )
}

export default FloorPlan
