// «المنزل الاقتصادي السريع» — «coupe économique»: cross-section of the house (agent 2, 13/12).
// Semelle filante, soubassement, dallage sur hérisson, murs porteurs 25 cm, plancher 16+4,
// isolation + étanchéité, acrotère; heights in metres. Server-safe (no hooks).
// Made for phones: one bay drawn (not the whole house), thin layers drawn a little thicker, 5 big callouts
// (≥ 12 px at 375 px wide).
import type { Design } from '@/lib/maison-eco/types'
import type { PlanLocale } from './FloorPlan'

export type SectionCutProps = {
  design: Pick<Design, 'footprint' | 'levels' | 'name'>
  locale: PlanLocale
  className?: string
}

const K = 100
const INK = '#1d1d1f'
const CONC = '#c9c6bf'
const BRICK = '#d98b5f'
const EARTH = '#a58a64'
const INSUL = '#f3d36b'
const WATER = '#33566f'

const LABELS = {
  roof: { ar: 'أكروتار وعازل الماء', fr: 'Acrotère + étanchéité' },
  plancher: { ar: 'دالة 16+4 وعازل حراري', fr: 'Plancher 16+4 isolé' },
  mur: { ar: 'جدار حامل 25 صم', fr: 'Mur porteur 25 cm' },
  dallage: { ar: 'دالة على هيريسون', fr: 'Dallage sur hérisson' },
  fondation: { ar: 'سمال وسوباسمون', fr: 'Semelle + soubassement' },
  title: { ar: 'الكوبة الاقتصادية', fr: 'Coupe économique' },
} as const

const FS = 46 // label font (cm in the viewBox) ≈ 12–13 px at 375 px wide
const FS_SMALL = 38

const fmt = (m: number, locale: PlanLocale) => {
  const s = (m > 0 ? '+' : m < 0 ? '−' : '±') + Math.abs(m).toFixed(2)
  return locale === 'fr' ? s.replace('.', ',') : s
}

export function SectionCut({ design, locale, className }: SectionCutProps) {
  const ar = locale === 'ar'
  const L = (k: keyof typeof LABELS) => LABELS[k][locale]
  const span = 4.6 // one bay, facade to facade (m)
  const floors = design.levels
  const fh = 3.0 // floor to floor
  const top = floors * fh
  const T = 0.3 // wall drawn (25 cm + render)
  const slab = 0.3 // plancher drawn a little thicker than 20 cm so it reads on a phone
  const acro = 0.6
  const lx = span + 0.75 // callout text column
  const x0 = -1.75
  const x1 = span + 6.3
  const y0 = -(top + acro + 1.25)
  const y1 = 1.55
  const vb = `${x0 * K} ${y0 * K} ${(x1 - x0) * K} ${(y1 - y0) * K}`

  const callout = (px: number, py: number, ty: number, text: string) => (
    <g>
      <polyline points={`${px * K},${py * K} ${(lx - 0.3) * K},${ty * K} ${(lx - 0.05) * K},${ty * K}`} fill="none" stroke={INK} strokeWidth={2.4} />
      <circle cx={px * K} cy={py * K} r={9} fill={INK} />
      <text x={lx * K} y={ty * K + FS * 0.36} fontSize={FS} fontWeight={600} fill={INK} textAnchor={ar ? 'end' : 'start'} direction={ar ? 'rtl' : 'ltr'}>
        {text}
      </text>
    </g>
  )

  return (
    <svg viewBox={vb} width="100%" className={className} role="img" aria-label={`${L('title')} — ${design.name[locale]}`} style={{ display: 'block', fontFamily: 'inherit', background: '#fff' }}>
      <title>{`${L('title')} — ${design.name[locale]}`}</title>
      <defs>
        <pattern id="mec-earth" width={36} height={36} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={36} height={36} fill="#efe6d6" />
          <line x1={0} y1={0} x2={0} y2={36} stroke={EARTH} strokeWidth={3} />
        </pattern>
        <pattern id="mec-gravel" width={26} height={26} patternUnits="userSpaceOnUse">
          <rect width={26} height={26} fill="#ebe7df" />
          <circle cx={7} cy={8} r={4.5} fill="#a7a197" />
          <circle cx={19} cy={19} r={3.6} fill="#a7a197" />
        </pattern>
        <pattern id="mec-brick" width={40} height={22} patternUnits="userSpaceOnUse">
          <rect width={40} height={22} fill={BRICK} />
          <path d="M0 11H40M20 0V11M0 11V22" stroke="#b5683e" strokeWidth={2} />
        </pattern>
      </defs>

      {/* title */}
      <text x={(ar ? x1 - 0.2 : x0 + 0.2) * K} y={(y0 + 0.62) * K} fontSize={56} fontWeight={700} fill={INK} textAnchor="start" direction={ar ? 'rtl' : 'ltr'}>
        {L('title')}
      </text>

      {/* ground */}
      <rect x={x0 * K} y={0} width={(span - x0 + 0.5) * K} height={y1 * K} fill="url(#mec-earth)" />
      <line x1={x0 * K} y1={0} x2={(span + 0.5) * K} y2={0} stroke={INK} strokeWidth={5} />

      {/* footings + soubassement under both facades */}
      {[0, span - T].map((x, i) => (
        <g key={`f${i}`}>
          <rect x={(x + T / 2 - 0.35) * K} y={0.85 * K} width={0.7 * K} height={0.4 * K} fill={CONC} stroke={INK} strokeWidth={3} />
          <rect x={x * K} y={-0.25 * K} width={T * K} height={1.1 * K} fill={CONC} stroke={INK} strokeWidth={3} />
        </g>
      ))}

      {/* hérisson + dallage */}
      <rect x={T * K} y={-0.22 * K} width={(span - 2 * T) * K} height={0.22 * K} fill="url(#mec-gravel)" stroke={INK} strokeWidth={1.5} />
      <rect x={T * K} y={-0.36 * K} width={(span - 2 * T) * K} height={0.14 * K} fill={CONC} stroke={INK} strokeWidth={2.5} />

      {/* floors */}
      {Array.from({ length: floors }, (_, f) => {
        const base = -0.36 - f * fh + (f ? 0.36 : 0)
        const ceil = -(f + 1) * fh
        return (
          <g key={`l${f}`}>
            {[0, span - T].map((x, i) => (
              <rect key={i} x={x * K} y={(ceil + slab) * K} width={T * K} height={(base - ceil - slab) * K} fill="url(#mec-brick)" stroke={INK} strokeWidth={3} />
            ))}
            {/* window in the left facade */}
            <rect x={-0.01 * K} y={(ceil + slab + 0.5) * K} width={(T + 0.02) * K} height={1.25 * K} fill="#fff" stroke={INK} strokeWidth={2} />
            <line x1={(T / 2) * K} y1={(ceil + slab + 0.5) * K} x2={(T / 2) * K} y2={(ceil + slab + 1.75) * K} stroke={INK} strokeWidth={3} />
            {/* plancher 16+4 with hollow blocks */}
            <rect x={0} y={ceil * K} width={span * K} height={slab * K} fill={CONC} stroke={INK} strokeWidth={3} />
            {Array.from({ length: Math.floor((span - 0.6) / 0.6) }, (_, j) => (
              <rect key={j} x={(0.4 + j * 0.6) * K} y={(ceil + 0.06) * K} width={0.45 * K} height={0.17 * K} fill="#fff" stroke="#8b877f" strokeWidth={1.5} />
            ))}
          </g>
        )
      })}

      {/* roof: isolation, étanchéité, acrotère */}
      <rect x={T * K} y={(-top - 0.12) * K} width={(span - 2 * T) * K} height={0.12 * K} fill={INSUL} stroke={INK} strokeWidth={1.5} />
      <rect x={T * K} y={(-top - 0.17) * K} width={(span - 2 * T) * K} height={0.05 * K} fill={WATER} />
      {[0, span - T].map((x, i) => (
        <rect key={`a${i}`} x={x * K} y={(-top - acro) * K} width={T * K} height={acro * K} fill="url(#mec-brick)" stroke={INK} strokeWidth={3} />
      ))}

      {/* levels on the left */}
      {[0, ...Array.from({ length: floors }, (_, f) => (f + 1) * fh)].map((h, i) => (
        <g key={`h${i}`} transform={`translate(${-0.3 * K} ${-h * K})`}>
          <path d="M0 0 L-20 -24 L20 -24 Z" fill={INK} />
          <text x={-30} y={-6} fontSize={FS_SMALL} fontWeight={600} textAnchor="end" fill={INK} direction="ltr">
            {fmt(h, locale)}
          </text>
        </g>
      ))}

      {/* 3.00 m per floor */}
      {Array.from({ length: floors }, (_, f) => {
        const xa = (span / 2) * K
        const a = -f * fh
        const b = -(f + 1) * fh
        return (
          <g key={`d${f}`} stroke={INK} strokeWidth={2}>
            <line x1={xa} y1={a * K} x2={xa} y2={b * K} />
            <line x1={xa - 14} y1={a * K + 14} x2={xa + 14} y2={a * K - 14} strokeWidth={3} />
            <line x1={xa - 14} y1={b * K + 14} x2={xa + 14} y2={b * K - 14} strokeWidth={3} />
            <rect x={xa - 78} y={((a + b) / 2) * K - 30} width={156} height={56} fill="#fff" stroke="none" />
            <text x={xa} y={((a + b) / 2) * K + 14} fontSize={FS} fontWeight={700} fill={INK} stroke="none" textAnchor="middle" direction="ltr">
              {locale === 'fr' ? '3,00 m' : '3.00 m'}
            </text>
          </g>
        )
      })}

      {/* 5 callouts, spaced for a phone */}
      {callout(span - T / 2, -top - acro / 2, -top - acro - 0.1, L('roof'))}
      {callout(span - 1.0, -top + slab / 2, -top + 0.6, L('plancher'))}
      {callout(span - T / 2, -fh / 2 - 0.3, -fh / 2 + 0.2, L('mur'))}
      {callout(span - 1.0, -0.3, -0.5 + (floors === 1 ? 0.1 : 0), L('dallage'))}
      {callout(span - T / 2, 1.0, 0.95, L('fondation'))}
    </svg>
  )
}

export default SectionCut
