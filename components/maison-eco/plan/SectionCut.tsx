'use client'
// «المنزل الاقتصادي السريع» — «coupe économique», design system v2 (agent 2, 13/12 → 14/12).
// One bay, facade to facade: semelle + soubassement, dallage sur hérisson, murs porteurs 25 cm, plancher 16+4,
// isolation + étanchéité, acrotère. Monochrome (greys + ink hairlines); callouts 12 px, levels 11 px, in real pixels.
// variant 'stage' fills its parent box (centred, on --bg-2), 'inline' flows at full width.
import { useId } from 'react'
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

const LABELS = {
  roof: { ar: 'أكروتار وعازل الماء', fr: 'Acrotère + étanchéité' },
  plancher: { ar: 'دالة 16+4 وعازل حراري', fr: 'Plancher 16+4 isolé' },
  mur: { ar: 'جدار حامل 25 صم', fr: 'Mur porteur 25 cm' },
  dallage: { ar: 'دالة على هيريسون', fr: 'Dallage sur hérisson' },
  fondation: { ar: 'سمال وسوباسمون', fr: 'Semelle + soubassement' },
  title: { ar: 'القطعة الاقتصادية', fr: 'Coupe économique' },
} as const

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
  const fh = 3.0 // floor to floor
  const top = floors * fh
  const TW = 0.3 // wall drawn (25 cm + render)
  const slab = 0.28
  const acro = 0.6
  const lx = span + 0.7 // callout text column
  const x0 = -1.45
  const x1 = span + 6.2
  const y0 = -(top + acro + 1.05)
  const y1 = 1.45
  const vbW = (x1 - x0) * K
  const vbH = (y1 - y0) * K
  const [ref, s] = useDrawingScale(vbW, vbH, variant)
  const px = (n: number) => n / s
  const earth = `e${uid}`
  const gravel = `g${uid}`
  const insul = `i${uid}`
  const title = `${L('title')} — ${design.name[locale]}`

  const callout = (pxm: number, pym: number, ty: number, text: string) => (
    <g>
      <polyline points={`${pxm * K},${pym * K} ${(lx - 0.25) * K},${ty * K} ${(lx - 0.05) * K},${ty * K}`} fill="none" stroke={T.muted} strokeWidth={1} {...HAIR} />
      <circle cx={pxm * K} cy={pym * K} r={px(2.5)} fill={T.ink} />
      <text x={lx * K} y={ty * K + px(4)} fontSize={px(12)} fontWeight={500} fill={T.ink} textAnchor={ar ? 'end' : 'start'} direction={ar ? 'rtl' : 'ltr'}>
        {text}
      </text>
    </g>
  )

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
          <pattern id={insul} width={px(5)} height={px(5)} patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
            <rect width={px(5)} height={px(5)} fill={T.bg} />
            <line x1={0} y1={0} x2={0} y2={px(5)} stroke={T.faint} strokeWidth={px(0.8)} />
          </pattern>
        </defs>

        {/* title, small, in the top corner on the reading side */}
        <text x={(ar ? x1 - 0.15 : x0 + 0.15) * K} y={y0 * K + px(18)} fontSize={px(12)} fontWeight={600} fill={T.ink2} textAnchor="start" direction={ar ? 'rtl' : 'ltr'}>
          {L('title')}
        </text>

        {/* ground */}
        <rect x={x0 * K} y={0} width={(span - x0 + 0.45) * K} height={y1 * K} fill={`url(#${earth})`} />
        <line x1={x0 * K} y1={0} x2={(span + 0.45) * K} y2={0} stroke={T.ink} strokeWidth={1.5} {...HAIR} />

        {/* footings + soubassement under both facades */}
        {[0, span - TW].map((x, i) => (
          <g key={`f${i}`} stroke={T.ink} strokeWidth={1}>
            <rect x={(x + TW / 2 - 0.35) * K} y={0.85 * K} width={0.7 * K} height={0.4 * K} fill={CONC} {...HAIR} />
            <rect x={x * K} y={-0.25 * K} width={TW * K} height={1.1 * K} fill={CONC} {...HAIR} />
          </g>
        ))}

        {/* hérisson + dallage */}
        <rect x={TW * K} y={-0.22 * K} width={(span - 2 * TW) * K} height={0.22 * K} fill={`url(#${gravel})`} stroke={T.ink} strokeWidth={1} {...HAIR} />
        <rect x={TW * K} y={-0.36 * K} width={(span - 2 * TW) * K} height={0.14 * K} fill={CONC} stroke={T.ink} strokeWidth={1} {...HAIR} />

        {/* floors */}
        {Array.from({ length: floors }, (_, f) => {
          const base = -0.36 - f * fh + (f ? 0.36 : 0)
          const ceil = -(f + 1) * fh
          return (
            <g key={`l${f}`}>
              {[0, span - TW].map((x, i) => (
                <rect key={i} x={x * K} y={(ceil + slab) * K} width={TW * K} height={(base - ceil - slab) * K} fill={WALLF} stroke={T.ink} strokeWidth={1} {...HAIR} />
              ))}
              {/* window in the left facade */}
              <rect x={0} y={(ceil + slab + 0.5) * K} width={TW * K} height={1.25 * K} fill={T.bg} stroke={T.ink} strokeWidth={1} {...HAIR} />
              <line x1={(TW / 2) * K} y1={(ceil + slab + 0.5) * K} x2={(TW / 2) * K} y2={(ceil + slab + 1.75) * K} stroke={T.ink} strokeWidth={1} {...HAIR} />
              {/* plancher 16+4 with hollow blocks */}
              <rect x={0} y={ceil * K} width={span * K} height={slab * K} fill={CONC} stroke={T.ink} strokeWidth={1} {...HAIR} />
              {Array.from({ length: Math.floor((span - 0.6) / 0.6) }, (_, j) => (
                <rect key={j} x={(0.4 + j * 0.6) * K} y={(ceil + 0.06) * K} width={0.45 * K} height={0.15 * K} fill={T.bg} stroke={T.faint} strokeWidth={1} {...HAIR} />
              ))}
            </g>
          )
        })}

        {/* roof: isolation, étanchéité (ink line), acrotère */}
        <rect x={TW * K} y={(-top - 0.12) * K} width={(span - 2 * TW) * K} height={0.12 * K} fill={`url(#${insul})`} stroke={T.ink} strokeWidth={1} {...HAIR} />
        <line x1={TW * K} y1={(-top - 0.14) * K} x2={(span - TW) * K} y2={(-top - 0.14) * K} stroke={T.ink} strokeWidth={2} {...HAIR} />
        {[0, span - TW].map((x, i) => (
          <rect key={`a${i}`} x={x * K} y={(-top - acro) * K} width={TW * K} height={acro * K} fill={WALLF} stroke={T.ink} strokeWidth={1} {...HAIR} />
        ))}

        {/* levels on the left */}
        {[0, ...Array.from({ length: floors }, (_, f) => (f + 1) * fh)].map((h, i) => (
          <g key={`h${i}`} transform={`translate(${-0.25 * K} ${-h * K})`}>
            <path d={`M0 0 L${-px(5)} ${-px(6)} L${px(5)} ${-px(6)} Z`} fill={T.ink} />
            <text x={-px(9)} y={-px(2)} fontSize={px(11)} fontWeight={500} textAnchor="end" fill={T.ink2} direction="ltr" style={NUM}>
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
              <rect x={xa - px(24)} y={((a + b) / 2) * K - px(8)} width={px(48)} height={px(16)} fill={T.bg} />
              <text x={xa} y={((a + b) / 2) * K + px(4)} fontSize={px(11)} fontWeight={500} fill={T.ink2} textAnchor="middle" direction="ltr" style={NUM}>
                {label}
              </text>
            </g>
          )
        })}

        {/* 5 callouts */}
        {callout(span - TW / 2, -top - acro / 2, -top - acro - 0.1, L('roof'))}
        {callout(span - 1.0, -top + slab / 2, -top + 0.6, L('plancher'))}
        {callout(span - TW / 2, -fh / 2 - 0.3, -fh / 2 + 0.2, L('mur'))}
        {callout(span - 1.0, -0.3, -0.5 + (floors === 1 ? 0.1 : 0), L('dallage'))}
        {callout(span - TW / 2, 1.0, 0.95, L('fondation'))}
      </svg>
    </Frame>
  )
}

export default SectionCut
