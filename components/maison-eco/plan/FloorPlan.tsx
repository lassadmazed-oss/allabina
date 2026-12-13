'use client'
// «المنزل الاقتصادي السريع» — architect floor plan, design system v2 (agent 2, 13/12 → 14/12).
// Refined blueprint: ink poché for the murs porteurs, light partitions, rooms nearly white, hairline openings,
// cotes and scale. The drawing is in centimetres; text and hairlines are in real pixels (12 px names, 11 px m²).
// variant 'stage' fills its parent box (centred, on --bg-2), 'inline' flows at full width.
import { useId, useState } from 'react'
import { PASSAGE_MIN, WALL, isOutdoor } from '@/lib/maison-eco/plans'
import type { Design, Opening, Room, RoomKind, Wall } from '@/lib/maison-eco/types'
import { Frame, NUM, T, svgStyle, useDrawingScale, type PlanLocale, type PlanVariant } from './drawing'
import { fitLabel } from './fit'

export type { PlanLocale, PlanVariant } from './drawing'

export type FloorPlanProps = {
  design: Pick<Design, 'footprint' | 'rooms' | 'walls' | 'openings' | 'name'>
  locale: PlanLocale
  /** 'stage' fills the parent box (give it a height); 'inline' (default) is full width, height from the drawing. */
  variant?: PlanVariant
  /** Controlled floor. Leave out to let the plan keep its own (with defaultLevel). */
  level?: 0 | 1
  defaultLevel?: 0 | 1
  onLevelChange?: (level: 0 | 1) => void
  /** Tiny «RDC / Étage» control in the top corner, only for 2-floor designs. Default true. */
  levelToggle?: boolean
  /** Murs porteurs in the accent colour. */
  showBearing?: boolean
  /** Room id to highlight (e.g. from a list hover). */
  highlightRoom?: string | null
  onRoomHover?: (id: string | null) => void
  className?: string
}

const K = 100 // cm per metre
const PART = '#8E8E96' // cloisons: lighter than the ink poché
const PART_SOFT = '#D4D4D8' // cloisons when the murs porteurs are shown

// nearly white, a breath of tint per use
const FILL: Record<RoomKind, string> = {
  salon: '#FFFFFF',
  sejour: '#FFFFFF',
  cuisine: '#FCFCFB',
  chambre: '#FFFFFF',
  suite: '#FFFFFF',
  bureau: '#FFFFFF',
  sdb: '#F5F8F9',
  wc: '#F5F8F9',
  buanderie: '#F5F8F9',
  dressing: '#FAFAFA',
  entree: '#FAFAFA',
  couloir: '#FAFAFA',
  escalier: '#FAFAFA',
  garage: '#F4F4F5',
  terrasse: 'none',
  patio: 'none',
}

// Who a door opens into: the room with the higher rank.
const RANK: Record<RoomKind, number> = {
  terrasse: 0, patio: 0, couloir: 1, entree: 1, escalier: 1, salon: 2, sejour: 2, garage: 2, cuisine: 3,
  chambre: 4, suite: 4, bureau: 4, sdb: 5, wc: 5, dressing: 5, buanderie: 5,
}

const LEVEL_LABEL = { ar: ['الأرضي', 'الطابق'], fr: ['RDC', 'Étage'] } as const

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

const HAIR = { vectorEffect: 'non-scaling-stroke' as const }

function OpeningMark({ o, walls, rooms }: { o: Opening; walls: Wall[]; rooms: Room[] }) {
  const w = wallOf(o, walls)
  const t = w?.loadBearing === false ? WALL.partition : WALL.bearing
  const v = o.vertical
  const x0 = v ? o.x - t / 2 : o.x
  const y0 = v ? o.y : o.y - t / 2
  const ww = v ? t : o.len
  const hh = v ? o.len : t
  if (o.kind === 'window' || o.kind === 'baie') {
    // frame + glass line(s), all hairlines
    const glass = o.kind === 'window' ? [0.5] : [0.38, 0.62]
    return (
      <g stroke={T.ink} strokeWidth={1}>
        <rect x={x0 * K} y={y0 * K} width={ww * K} height={hh * K} fill={T.bg} {...HAIR} />
        {glass.map((f) =>
          v ? (
            <line key={f} x1={(x0 + t * f) * K} y1={y0 * K} x2={(x0 + t * f) * K} y2={(y0 + hh) * K} {...HAIR} />
          ) : (
            <line key={f} x1={x0 * K} y1={(y0 + t * f) * K} x2={(x0 + ww) * K} y2={(y0 + t * f) * K} {...HAIR} />
          ),
        )}
      </g>
    )
  }
  const cx = v ? o.x : o.x + o.len / 2
  const cy = v ? o.y + o.len / 2 : o.y
  const plus = roomAt(rooms, cx + (v ? 0.4 : 0), cy + (v ? 0 : 0.4))
  const minus = roomAt(rooms, cx - (v ? 0.4 : 0), cy - (v ? 0 : 0.4))
  if (o.len >= PASSAGE_MIN) {
    // open passage: the lintel, dashed hairlines on both faces
    return (
      <g stroke={T.faint} strokeWidth={1} strokeDasharray="3 3" fill="none">
        {v ? (
          <>
            <line x1={(o.x - t / 2) * K} y1={o.y * K} x2={(o.x - t / 2) * K} y2={(o.y + o.len) * K} {...HAIR} />
            <line x1={(o.x + t / 2) * K} y1={o.y * K} x2={(o.x + t / 2) * K} y2={(o.y + o.len) * K} {...HAIR} />
          </>
        ) : (
          <>
            <line x1={o.x * K} y1={(o.y - t / 2) * K} x2={(o.x + o.len) * K} y2={(o.y - t / 2) * K} {...HAIR} />
            <line x1={o.x * K} y1={(o.y + t / 2) * K} x2={(o.x + o.len) * K} y2={(o.y + t / 2) * K} {...HAIR} />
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
    <g fill="none">
      <path d={arc} stroke={T.faint} strokeWidth={1} {...HAIR} />
      <path d={leaf} stroke={T.ink} strokeWidth={1.5} {...HAIR} />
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
        <line key={i} x1={(r.x + d) * K} y1={r.y * K} x2={(r.x + d) * K} y2={(r.y + r.h) * K} {...HAIR} />
      ) : (
        <line key={i} x1={r.x * K} y1={(r.y + d) * K} x2={(r.x + r.w) * K} y2={(r.y + d) * K} {...HAIR} />
      ),
    )
  }
  const mid = along === 'x' ? r.y + r.h / 2 : r.x + r.w / 2
  return (
    <g stroke={T.faint} strokeWidth={1}>
      {lines}
      {along === 'x' ? (
        <line x1={r.x * K} y1={mid * K} x2={(r.x + r.w) * K} y2={mid * K} stroke={T.muted} {...HAIR} />
      ) : (
        <line x1={mid * K} y1={r.y * K} x2={mid * K} y2={(r.y + r.h) * K} stroke={T.muted} {...HAIR} />
      )}
    </g>
  )
}

/** Positions (m) where walls of the given orientation meet a facade, for the chain of cotes. */
function chain(walls: Wall[], vertical: boolean, edge: number, size: number): number[] {
  const TB = WALL.bearing
  const pts = new Set<number>([0, size])
  walls.forEach((w) => {
    if (isVertical(w) !== vertical) return
    const pos = vertical ? w.x1 : w.y1
    if (pos < TB || pos > size - TB) return
    const hi = vertical ? Math.max(w.y1, w.y2) : Math.max(w.x1, w.x2)
    if (Math.abs(hi - (edge - TB / 2)) < 0.02) pts.add(+pos.toFixed(2))
  })
  return [...pts].sort((a, b) => a - b)
}

export function FloorPlan({
  design,
  locale,
  variant = 'inline',
  level: levelProp,
  defaultLevel = 0,
  onLevelChange,
  levelToggle = true,
  showBearing = false,
  highlightRoom = null,
  onRoomHover,
  className,
}: FloorPlanProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const [own, setOwn] = useState<0 | 1>(defaultLevel)
  const twoLevels = design.rooms.some((r) => r.level === 1)
  const level: 0 | 1 = twoLevels ? (levelProp ?? own) : 0
  const setLevel = (l: 0 | 1) => {
    if (levelProp === undefined) setOwn(l)
    onLevelChange?.(l)
  }

  const W = design.footprint.w
  const H = design.footprint.h
  const M = 0.3 + 0.085 * Math.max(W, H) // margin for the cotes (m), grows with the house
  const bottom = 1.35 * M
  const vbW = (W + 2 * M) * K
  const vbH = (H + M + bottom) * K
  const [ref, s] = useDrawingScale(vbW, vbH, variant)
  const px = (n: number) => n / s // n screen pixels in viewBox units

  const rooms = design.rooms.filter((r) => r.level === level)
  const walls = design.walls.filter((w) => w.level === level)
  const openings = design.openings.filter((o) => o.level === level)
  const bottomChain = chain(walls, true, H, W)
  const rightChain = chain(walls, false, W, H)
  const hatch = `h${uid}`
  const dots = `d${uid}`
  const levelName = locale === 'ar' ? (level ? 'الطابق' : 'الطابق الأرضي') : level ? 'Étage' : 'Rez-de-chaussée'
  const title = `${design.name[locale]} — ${levelName}`

  const tick = px(4)
  const cote = (a: number, b: number, at: number, vertical: boolean, strong?: boolean) => {
    if (b - a < 0.3) return null
    const fs = px(strong ? 11 : 10)
    const fill = strong ? T.ink2 : T.muted
    const label = fmt(b - a, locale)
    if (!vertical) {
      return (
        <g key={`c${a}-${b}-${at}`}>
          <line x1={a * K} y1={at * K} x2={b * K} y2={at * K} stroke={T.faint} strokeWidth={1} {...HAIR} />
          {[a, b].map((p) => (
            <line key={p} x1={p * K - tick} y1={at * K + tick} x2={p * K + tick} y2={at * K - tick} stroke={T.muted} strokeWidth={1} {...HAIR} />
          ))}
          <text x={((a + b) / 2) * K} y={at * K - px(3)} textAnchor="middle" fontSize={fs} fill={fill} direction="ltr" style={NUM}>
            {label}
          </text>
        </g>
      )
    }
    const cx = at * K
    const cy = ((a + b) / 2) * K
    return (
      <g key={`c${a}-${b}-${at}v`}>
        <line x1={cx} y1={a * K} x2={cx} y2={b * K} stroke={T.faint} strokeWidth={1} {...HAIR} />
        {[a, b].map((p) => (
          <line key={p} x1={cx - tick} y1={p * K + tick} x2={cx + tick} y2={p * K - tick} stroke={T.muted} strokeWidth={1} {...HAIR} />
        ))}
        <text x={cx - px(3)} y={cy} textAnchor="middle" fontSize={fs} fill={fill} direction="ltr" style={NUM} transform={`rotate(-90 ${cx - px(3)} ${cy})`}>
          {label}
        </text>
      </g>
    )
  }

  const yRow = (H + 0.95 * M) * K // street · scale · north
  const showToggle = twoLevels && levelToggle
  const top = showToggle ? 32 : 0 // px kept free for the floor toggle
  const bar = Math.min(5, Math.max(2, Math.round(W / 3))) // scale bar length (m)

  return (
    <Frame variant={variant} className={className} top={top}>
      <svg
        ref={ref}
        viewBox={`${-M * K} ${-M * K} ${vbW} ${vbH}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={title}
        style={svgStyle(variant, top)}
        onMouseLeave={onRoomHover ? () => onRoomHover(null) : undefined}
      >
        <title>{title}</title>
        <defs>
          <pattern id={hatch} width={px(7)} height={px(7)} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1={0} y1={0} x2={0} y2={px(7)} stroke="#C9C9CF" strokeWidth={px(1)} />
          </pattern>
          <pattern id={dots} width={px(8)} height={px(8)} patternUnits="userSpaceOnUse">
            <circle cx={px(4)} cy={px(4)} r={px(0.8)} fill="#B4B4BB" />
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
              fill={hl ? T.accent : out ? `url(#${r.kind === 'patio' ? dots : hatch})` : FILL[r.kind]}
              fillOpacity={hl ? 0.3 : 1}
              stroke={out ? T.faint : 'none'}
              strokeWidth={out ? 1 : 0}
              strokeDasharray={out ? '4 3' : undefined}
              {...HAIR}
              onMouseEnter={onRoomHover ? () => onRoomHover(r.id) : undefined}
              style={onRoomHover ? { cursor: 'pointer' } : undefined}
            >
              <title>{`${r.name[locale]} · ${fmtArea(r.w * r.h, locale)}`}</title>
            </rect>
          )
        })}
        {rooms.filter((r) => r.kind === 'escalier').map((r) => <Stairs key={`s${r.id}`} r={r} />)}

        {/* walls: cloisons light, murs porteurs ink poché (accent when asked) */}
        <g fill={showBearing ? PART_SOFT : PART}>
          {walls.filter((w) => !w.loadBearing).flatMap((w, i) => wallPieces(w, openings).map((p, j) => <rect key={`p${i}-${j}`} x={p.x} y={p.y} width={p.w} height={p.h} />))}
        </g>
        <g fill={showBearing ? T.accent : T.ink}>
          {walls.filter((w) => w.loadBearing).flatMap((w, i) => wallPieces(w, openings).map((p, j) => <rect key={`b${i}-${j}`} x={p.x} y={p.y} width={p.w} height={p.h} />))}
        </g>

        {openings.map((o, i) => (
          <OpeningMark key={i} o={o} walls={walls} rooms={rooms} />
        ))}

        {/* labels: 12 px name (500) + 11 px m² (muted), in real pixels */}
        {rooms.map((r) => {
          const fit = fitLabel(r.name[locale], r.w * K * s, r.h * K * s)
          if (!fit) return null
          const fs = px(fit.fs)
          const lh = fs * 1.2
          const cx = (r.x + r.w / 2) * K
          const cy = (r.y + r.h / 2) * K
          const showArea = fit.area && (!isOutdoor(r.kind) || r.w * r.h > 6)
          const block = fit.lines.length * lh + (showArea ? fs * 1.1 : 0)
          const top = cy - block / 2 + fs * 0.9
          return (
            <g key={`l${r.id}`} textAnchor="middle" pointerEvents="none" transform={fit.rotate ? `rotate(-90 ${cx} ${cy})` : undefined}>
              {fit.lines.map((ln, i) => (
                <text key={i} x={cx} y={fit.rotate ? cy + fs * 0.35 : top + i * lh} fontSize={fs} fontWeight={500} fill={T.ink}>
                  {ln}
                </text>
              ))}
              {showArea ? (
                <text x={cx} y={top + fit.lines.length * lh} fontSize={px(fit.fs - 1)} fill={T.muted} direction="ltr" style={NUM}>
                  {fmtArea(r.w * r.h, locale)}
                </text>
              ) : null}
            </g>
          )
        })}

        {/* cotes: overall on top / left, chains at the bottom / right */}
        {cote(0, W, -0.62 * M, false, true)}
        {cote(0, H, -0.62 * M, true, true)}
        {bottomChain.slice(1).map((p, i) => cote(bottomChain[i], p, H + 0.42 * M, false))}
        {rightChain.slice(1).map((p, i) => cote(rightChain[i], p, W + 0.42 * M, true))}
        <g stroke={T.line} strokeWidth={1}>
          <line x1={0} y1={-0.72 * M * K} x2={0} y2={-px(4)} {...HAIR} />
          <line x1={W * K} y1={-0.72 * M * K} x2={W * K} y2={-px(4)} {...HAIR} />
          <line x1={-0.72 * M * K} y1={0} x2={-px(4)} y2={0} {...HAIR} />
          <line x1={-0.72 * M * K} y1={H * K} x2={-px(4)} y2={H * K} {...HAIR} />
        </g>

        {/* street · scale bar · north, on one row */}
        <text x={(W / 2) * K} y={yRow + px(3.5)} textAnchor="middle" fontSize={px(10)} fill={T.faint} letterSpacing={px(1.5)}>
          {locale === 'ar' ? 'الشارع' : 'RUE'}
        </text>
        <g transform={`translate(0 ${yRow})`}>
          {Array.from({ length: bar }, (_, i) => (
            <rect key={i} x={i * K} y={-px(2)} width={K} height={px(4)} fill={i % 2 ? T.bg : T.ink2} stroke={T.ink2} strokeWidth={1} {...HAIR} />
          ))}
          <text x={(bar + 0.15) * K} y={px(3.5)} fontSize={px(10)} fill={T.muted} direction="ltr" style={NUM}>
            {`${bar} m`}
          </text>
        </g>
        <g transform={`translate(${W * K - px(10)} ${yRow})`}>
          <circle r={px(9)} fill="none" stroke={T.faint} strokeWidth={1} {...HAIR} />
          <path d={`M0 ${-px(7)} L${px(3.5)} ${px(4)} L0 ${px(2)} L${-px(3.5)} ${px(4)} Z`} fill={T.ink} />
          <text x={-px(16)} y={px(3.5)} fontSize={px(10)} fontWeight={600} textAnchor="middle" fill={T.ink2}>
            N
          </text>
        </g>
      </svg>

      {showToggle ? (
        <div
          role="group"
          aria-label={locale === 'ar' ? 'الطابق' : 'Niveau'}
          style={{
            position: 'absolute',
            insetBlockStart: 8,
            insetInlineStart: 8,
            display: 'flex',
            border: `1px solid ${T.line}`,
            borderRadius: 6,
            background: T.bg,
            overflow: 'hidden',
            fontSize: 11,
            lineHeight: 1,
          }}
        >
          {([0, 1] as const).map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={level === l}
              onClick={() => setLevel(l)}
              style={{
                appearance: 'none',
                border: 0,
                margin: 0,
                padding: '0 10px',
                height: 24,
                font: 'inherit',
                fontWeight: 500,
                cursor: 'pointer',
                background: level === l ? T.ink : 'transparent',
                color: level === l ? '#fff' : T.muted,
                transition: 'background-color 160ms cubic-bezier(.2,.7,.2,1), color 160ms cubic-bezier(.2,.7,.2,1)',
              }}
            >
              {LEVEL_LABEL[locale][l]}
            </button>
          ))}
        </div>
      ) : null}
    </Frame>
  )
}

export default FloorPlan
