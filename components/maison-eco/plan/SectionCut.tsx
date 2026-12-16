'use client'
// «المنزل الاقتصادي السريع» — «coupe économique» (agent 2, 13/12 → 14/12, design system v3 «Showroom»).
// One bay, facade to facade, drawn with the owner's system (14/12): semelle filante 60 cm, soubassement in hollow blocks
// 20×20×50, poteau (béton armé, hatched) on one side and a 25 cm wall with a rough opening + précadre on the other,
// plancher in poutrelles + entrevous (T-ribs, hollow blocks, compression slab), roof étanchéité, the acrotère on
// single-storey houses only, conduits + boîtiers, and the render (التلبيس) on the inside and outside faces.
// Semi-finished: the render is the only finish layer, nothing else is drawn or named.
// Monochrome (greys + ink hairlines) on light paper. Title 16 px 700, callouts 14 px 600, levels and heights 14 px, in
// real pixels; margins sized in pixels and callouts kept ≥ 24 px apart, so nothing overlaps or gets cut on a phone.
// The labels use the same words as the package list (facts.ts). variant 'stage' fills its parent box, 'inline' flows.
import { useId } from 'react'
import { ltr } from '@/lib/format'
import type { Design } from '@/lib/maison-eco/types'
import { Frame, NUM, T, svgStyle, useDrawingScale, type PlanLocale, type PlanVariant } from './drawing'

export type SectionCutProps = {
  design: Pick<Design, 'footprint' | 'levels' | 'name'>
  locale: PlanLocale
  variant?: PlanVariant
  className?: string
}

const K = 100
const CONC = '#E4E4E7' // concrete
const WALLF = '#D4D4D8' // masonry
const EARTH = '#EDEDEF'
const RIB = '#A1A1AA' // precast poutrelle foot

const LABELS = {
  acrotere: { ar: 'الأكروتير', fr: 'Acrotère' },
  etancheite: { ar: 'العزل متاع السطح', fr: 'Étanchéité de la toiture' },
  plancher: { ar: 'الصبّة: بوترال وأونتروفو', fr: 'Poutrelles + entrevous' },
  mur: { ar: 'الحيط 25 صم', fr: 'Mur 25 cm' },
  precadre: { ar: 'البريكادر', fr: 'Précadre' },
  poteau: { ar: 'العرصة', fr: 'Poteau' },
  boitiers: { ar: 'الكيسونات والتمديدات', fr: 'Boîtiers + gaines' },
  // the size isolated left to right: never «50×20×20» inside the Arabic label (Saif: never a flipped number)
  soubassement: { ar: `الساس: بلوك كرو ${ltr('20×20×50')}`, fr: 'Soubassement 20×20×50' },
  semelle: { ar: 'المايدة: سمال فيلانت 60 صم', fr: 'Semelle filante 60 cm' },
  enduit: { ar: 'التلبيس', fr: 'Enduit' },
  title: { ar: 'القطعة الاقتصادية', fr: 'Coupe économique' },
} as const
type LabelId = Exclude<keyof typeof LABELS, 'title'>

const HAIR = { vectorEffect: 'non-scaling-stroke' as const }

const fmt = (m: number, locale: PlanLocale) => {
  const s = (m > 0 ? '+' : m < 0 ? '−' : '±') + Math.abs(m).toFixed(2)
  return locale === 'fr' ? s.replace('.', ',') : s
}

export function SectionCut({ design, locale, variant = 'inline', className }: SectionCutProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const ar = locale === 'ar'
  const L = (k: keyof typeof LABELS) => LABELS[k][locale]
  const span = 4.6 // one bay (m)
  const floors = design.levels
  const plainPied = floors === 1
  const fh = 3.0 // floor to floor
  const top = floors * fh
  const TW = 0.3 // wall / poteau drawn a little thicker than 25 cm so it reads on a phone
  const slab = 0.28 // plancher 16+4, drawn a little thicker
  const table = 0.07 // compression slab
  const acro = plainPied ? 0.6 : 0
  const FLOOR = -0.36 // top of the ground-floor slab
  const SEM_Y = 0.85 // top of the semelle
  const lx = span + 0.7 // callout text column
  const openTop = (f: number) => -(f + 1) * fh + slab + 0.5 // rough opening, floor f
  const OPEN_H = 1.25
  const RD = 0.04 // render, drawn a little thicker than 1.5–2 cm so it reads

  // callouts: [anchor x, anchor y, wanted text y, label], top to bottom
  const wanted: [number, number, number, LabelId][] = [
    ...(plainPied ? [[span - TW / 2, -top - acro / 2, -top - acro - 0.1, 'acrotere'] as [number, number, number, LabelId]] : []),
    [span - 1.3, -top - 0.1, -top - 0.25, 'etancheite'],
    [span - 0.85, -top + table + 0.1, -top + 0.45, 'plancher'],
    [TW / 2, openTop(0) - 0.28, -2.45, 'mur'],
    [TW / 2, openTop(0) + 0.025, -2.1, 'precadre'],
    [span - TW / 2, -1.5, -1.5, 'poteau'],
    [span + RD / 2, -1.05, -1.1, 'enduit'],
    [TW / 2, -0.62, -0.75, 'boitiers'],
    [span - TW / 2, 0.35, 0.3, 'soubassement'],
    [span - TW / 2 + 0.2, SEM_Y + 0.17, 1.0, 'semelle'],
  ]
  /** Everything that depends on the scale k (px per cm): text rows pushed ≥ 24 px apart, then the frame. */
  const layout = (k: number, boxW: number) => {
    const m = (pxl: number) => pxl / k / K // px → metres
    const compact = boxW > 0 && boxW < 440 // a phone: no level marks (the 3.00 m heights stay), the drawing gets the width
    // rows ≥ 24 px apart, kept between the first and the last wanted row when they fit (down, then back up),
    // so on a small screen the labels spread along the drawing instead of piling up under it
    const gap = m(24)
    const n = wanted.length
    const lo = wanted[0][2]
    const hi = wanted[n - 1][2]
    const rows: number[] = []
    wanted.forEach(([, , ty], i) => rows.push(i ? Math.max(ty, rows[i - 1] + gap) : ty))
    rows[n - 1] = Math.max(Math.min(rows[n - 1], hi), lo + (n - 1) * gap)
    for (let i = n - 2; i >= 0; i--) rows[i] = Math.min(rows[i], rows[i + 1] - gap)
    const longest = Math.max(...wanted.map(([, , , id]) => LABELS[id][locale].length))
    // margins only as big as their text needs, so the drawing itself gets the room
    const x0 = compact ? -Math.max(0.35, m(12)) : -Math.max(0.6, 0.25 + m(76)) // level marks (+6.00) at 14 px
    const x1 = lx + m(longest * 14 * 0.54 + 14)
    const y0 = Math.min(-(top + acro + 0.4), rows[0] - m(48)) // 16 px title above the first callout
    const y1 = Math.max(1.35, rows[rows.length - 1] + m(16))
    return { compact, rows, x0, x1, y0, y1, w: (x1 - x0) * K, h: (y1 - y0) * K }
  }
  const [ref, s, boxW] = useDrawingScale(layout, variant, `${floors}-${locale}`)
  const { compact, rows, x0, x1, y0, y1, w: vbW, h: vbH } = layout(s, boxW)
  const px = (n: number) => n / s
  const earth = `e${uid}`
  const gravel = `g${uid}`
  const ba = `b${uid}`
  const title = `${L('title')} — ${design.name[locale]}`

  const callout = (pxm: number, pym: number, ty: number, text: string) => (
    <g>
      <polyline points={`${pxm * K},${pym * K} ${(lx - 0.25) * K},${ty * K} ${(lx - 0.05) * K},${ty * K}`} fill="none" stroke={T.muted} strokeWidth={1} {...HAIR} />
      <circle cx={pxm * K} cy={pym * K} r={px(3)} fill={T.ink} />
      <text x={lx * K} y={ty * K + px(5)} fontSize={px(14)} fontWeight={600} fill={T.ink} textAnchor={ar ? 'end' : 'start'} direction={ar ? 'rtl' : 'ltr'}>
        {text}
      </text>
    </g>
  )

  // plancher in poutrelles + entrevous: hollow blocks between precast T-ribs, under the compression slab
  const nBlocks = Math.floor((span - 2 * TW - 0.1) / 0.6)
  const blocksStart = (span - (nBlocks * 0.6 - 0.1)) / 2
  const plancher = (ceil: number, key: string) => (
    <g key={key}>
      <rect x={0} y={ceil * K} width={span * K} height={slab * K} fill={CONC} stroke={T.ink} strokeWidth={1} {...HAIR} />
      {Array.from({ length: nBlocks }, (_, j) => {
        const x = blocksStart + j * 0.6
        const y = ceil + table
        const h = slab - table
        return (
          <g key={j}>
            <rect x={x * K} y={y * K} width={0.5 * K} height={h * K} fill={T.bg} stroke={T.muted} strokeWidth={1} {...HAIR} />
            {[0.06, 0.27].map((dx) => (
              <rect key={dx} x={(x + dx) * K} y={(y + 0.04) * K} width={0.17 * K} height={(h - 0.08) * K} fill={CONC} stroke={T.faint} strokeWidth={1} {...HAIR} />
            ))}
            {/* poutrelle foot after each block */}
            {j < nBlocks - 1 ? <rect x={(x + 0.47) * K} y={(ceil + slab - 0.05) * K} width={0.16 * K} height={0.05 * K} fill={RIB} /> : null}
          </g>
        )
      })}
    </g>
  )

  // render (enduit): a thin layer on a vertical face, from y1 to y2 (y1 < y2), cut where an opening is
  const render = (x: number, y1: number, y2: number, holes: [number, number][], key: string) => {
    const cuts = holes.filter(([a, b]) => b > y1 && a < y2).sort((p, q) => p[0] - q[0])
    const segs: [number, number][] = []
    let from = y1
    for (const [a, b] of cuts) {
      if (a > from) segs.push([from, a])
      from = Math.max(from, b)
    }
    if (from < y2) segs.push([from, y2])
    return segs.map(([a, b], i) => (
      <rect key={`${key}${i}`} x={x * K} y={a * K} width={RD * K} height={(b - a) * K} fill={T.bg} stroke={T.ink2} strokeWidth={1} {...HAIR} />
    ))
  }
  const openings: [number, number][] = Array.from({ length: floors }, (_, f) => [openTop(f), openTop(f) + OPEN_H])

  return (
    <Frame variant={variant} className={className}>
      <svg ref={ref} viewBox={`${x0 * K} ${y0 * K} ${vbW} ${vbH}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={title} style={svgStyle(variant)}>
        <title>{title}</title>
        <defs>
          <pattern id={earth} width={px(7)} height={px(7)} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width={px(7)} height={px(7)} fill={EARTH} />
            <line x1={0} y1={0} x2={0} y2={px(7)} stroke="#C9C9CF" strokeWidth={px(1)} />
          </pattern>
          <pattern id={gravel} width={px(6)} height={px(6)} patternUnits="userSpaceOnUse">
            <rect width={px(6)} height={px(6)} fill={T.bg} />
            <circle cx={px(2)} cy={px(2)} r={px(1.1)} fill={T.faint} />
            <circle cx={px(5)} cy={px(4.6)} r={px(0.9)} fill={T.faint} />
          </pattern>
          {/* béton armé: concrete with a 45° hatch */}
          <pattern id={ba} width={px(6)} height={px(6)} patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
            <rect width={px(6)} height={px(6)} fill={CONC} />
            <line x1={0} y1={0} x2={0} y2={px(6)} stroke={T.faint} strokeWidth={px(1)} />
          </pattern>
        </defs>

        {/* title in the top corner on the reading side */}
        <text x={(ar ? x1 : x0) * K + px(ar ? -12 : 12)} y={y0 * K + px(26)} fontSize={px(16)} fontWeight={700} fill={T.ink} textAnchor="start" direction={ar ? 'rtl' : 'ltr'}>
          {L('title')}
        </text>

        {/* ground */}
        <rect x={x0 * K} y={0} width={(span - x0 + 0.45) * K} height={Math.max(y1, 1.45) * K} fill={`url(#${earth})`} />
        <line x1={x0 * K} y1={0} x2={(span + 0.45) * K} y2={0} stroke={T.ink} strokeWidth={1.5} {...HAIR} />

        {/* semelle filante 60 cm + soubassement in hollow blocks 20×20×50 (6 courses), under both facades */}
        {[TW / 2, span - TW / 2].map((c, i) => (
          <g key={`f${i}`}>
            <rect x={(c - 0.3) * K} y={SEM_Y * K} width={0.6 * K} height={0.35 * K} fill={`url(#${ba})`} stroke={T.ink} strokeWidth={1} {...HAIR} />
            {Array.from({ length: 6 }, (_, j) => {
              const y = SEM_Y - (j + 1) * 0.2
              return (
                <g key={j}>
                  <rect x={(c - 0.12) * K} y={y * K} width={0.24 * K} height={0.2 * K} fill={WALLF} stroke={T.ink} strokeWidth={1} {...HAIR} />
                  <rect x={(c - 0.075) * K} y={(y + 0.035) * K} width={0.15 * K} height={0.13 * K} fill={T.bg} stroke={T.muted} strokeWidth={1} {...HAIR} />
                </g>
              )
            })}
          </g>
        ))}

        {/* ground floor: hérisson + slab, between the soubassements (drawn, not named: not in the package list) */}
        <rect x={(TW / 2 + 0.12) * K} y={(FLOOR + 0.14) * K} width={(span - TW - 0.24) * K} height={0.22 * K} fill={`url(#${gravel})`} stroke={T.ink} strokeWidth={1} {...HAIR} />
        <rect x={(TW / 2 + 0.12) * K} y={FLOOR * K} width={(span - TW - 0.24) * K} height={0.14 * K} fill={CONC} stroke={T.ink} strokeWidth={1} {...HAIR} />

        {/* floors: wall + rough opening + précadre on the left, poteau on the right, plancher above */}
        {Array.from({ length: floors }, (_, f) => {
          const base = f ? -f * fh : FLOOR
          const ceil = -(f + 1) * fh
          const ot = openTop(f)
          return (
            <g key={`l${f}`}>
              <rect x={0} y={(ceil + slab) * K} width={TW * K} height={(base - ceil - slab) * K} fill={WALLF} stroke={T.ink} strokeWidth={1} {...HAIR} />
              <rect x={(span - TW) * K} y={(ceil + slab) * K} width={TW * K} height={(base - ceil - slab) * K} fill={`url(#${ba})`} stroke={T.ink} strokeWidth={1} {...HAIR} />
              <rect x={0} y={ot * K} width={TW * K} height={OPEN_H * K} fill={T.bg} stroke={T.ink} strokeWidth={1} {...HAIR} />
              {/* précadre at head and sill (the joinery itself stays at the client's charge) */}
              <rect x={0} y={ot * K} width={TW * K} height={0.05 * K} fill={T.ink2} />
              <rect x={0} y={(ot + OPEN_H - 0.05) * K} width={TW * K} height={0.05 * K} fill={T.ink2} />
              {plancher(ceil, `p${f}`)}
              {/* conduits + boîtiers: one in the allège, one under the slab, conduits in the floor and the slab */}
              <g stroke={T.ink2} strokeWidth={1} fill="none">
                <path d={`M${(TW / 2) * K} ${(base - 0.26) * K} V${(base + 0.07) * K} H${1.3 * K}`} strokeDasharray="4 3" {...HAIR} />
                <path d={`M${(TW / 2) * K} ${(ceil + slab) * K} V${(ceil + 0.035) * K} H${1.6 * K} V${(ceil + slab) * K}`} strokeDasharray="4 3" {...HAIR} />
              </g>
              <rect x={(TW / 2 - 0.06) * K} y={(base - 0.32) * K} width={0.12 * K} height={0.12 * K} fill={T.bg} stroke={T.ink} strokeWidth={1} {...HAIR} />
              <rect x={1.54 * K} y={(ceil + slab) * K} width={0.12 * K} height={0.07 * K} fill={T.bg} stroke={T.ink} strokeWidth={1} {...HAIR} />
            </g>
          )
        })}

        {/* roof: forme de pente + étanchéité (ink line), acrotère on single-storey houses only */}
        <rect x={(plainPied ? TW : 0) * K} y={(-top - 0.08) * K} width={(span - (plainPied ? 2 * TW : 0)) * K} height={0.08 * K} fill={CONC} stroke={T.ink} strokeWidth={1} {...HAIR} />
        <line x1={(plainPied ? TW : 0) * K} y1={(-top - 0.1) * K} x2={(plainPied ? span - TW : span) * K} y2={(-top - 0.1) * K} stroke={T.ink} strokeWidth={2.5} {...HAIR} />
        {plainPied
          ? [0, span - TW].map((x, i) => (
              <rect key={`a${i}`} x={x * K} y={(-top - acro) * K} width={TW * K} height={acro * K} fill={WALLF} stroke={T.ink} strokeWidth={1} {...HAIR} />
            ))
          : null}

        {/* levels on the left (not on a phone: the 3.00 m heights say it) */}
        {(compact ? [] : [0, ...Array.from({ length: floors }, (_, f) => (f + 1) * fh)]).map((h, i) => (
          <g key={`h${i}`} transform={`translate(${-0.25 * K} ${-h * K})`}>
            <path d={`M0 0 L${-px(6)} ${-px(8)} L${px(6)} ${-px(8)} Z`} fill={T.ink} />
            <text x={-px(11)} y={-px(2)} fontSize={px(14)} fontWeight={600} textAnchor="end" fill={T.ink} direction="ltr" style={NUM}>
              {fmt(h, locale)}
            </text>
          </g>
        ))}

        {/* 3.00 m per floor */}
        {Array.from({ length: floors }, (_, f) => {
          const xa = (span / 2) * K
          const a = -f * fh
          const b = -(f + 1) * fh
          const t = px(4)
          const label = locale === 'fr' ? '3,00 m' : '3.00 m'
          return (
            <g key={`d${f}`}>
              <line x1={xa} y1={a * K} x2={xa} y2={b * K} stroke={T.muted} strokeWidth={1} {...HAIR} />
              {[a, b].map((p) => (
                <line key={p} x1={xa - t} y1={p * K + t} x2={xa + t} y2={p * K - t} stroke={T.muted} strokeWidth={1} {...HAIR} />
              ))}
              <rect x={xa - px(32)} y={((a + b) / 2) * K - px(11)} width={px(64)} height={px(22)} rx={px(4)} fill={T.bg} />
              <text x={xa} y={((a + b) / 2) * K + px(5)} fontSize={px(14)} fontWeight={600} fill={T.ink} textAnchor="middle" direction="ltr" style={NUM}>
                {label}
              </text>
            </g>
          )
        })}

        {/* render: outside faces from the top (acrotère or roof) down to the ground-floor level, inside faces per floor */}
        <g>
          {render(-RD, -top - acro, FLOOR, openings, 'ro')}
          {render(span, -top - acro, FLOOR, [], 'rp')}
          {Array.from({ length: floors }, (_, f) => {
            const base = f ? -f * fh : FLOOR
            const under = -(f + 1) * fh + slab
            return (
              <g key={`ri${f}`}>
                {render(TW, under, base, openings, `rl${f}`)}
                {render(span - TW - RD, under, base, [], `rr${f}`)}
              </g>
            )
          })}
        </g>

        {/* callouts, text rows ≥ 24 px apart whatever the size */}
        {wanted.map(([ax, ay, , id], i) => (
          <g key={id}>{callout(ax, ay, rows[i], L(id))}</g>
        ))}
      </svg>
    </Frame>
  )
}

export default SectionCut
