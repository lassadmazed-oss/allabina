// «المنزل الاقتصادي السريع» — «coupe économique»: cross-section of the house (agent 2, 13/12).
// Semelle filante, soubassement, dallage sur hérisson, murs porteurs 25 cm, plancher 16+4,
// isolation + étanchéité, acrotère; heights in metres. Server-safe (no hooks).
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
  semelle: { ar: 'الأساس (سمال 60×35)', fr: 'Semelle filante 60×35' },
  soubassement: { ar: 'السوباسمون', fr: 'Soubassement' },
  herisson: { ar: 'دالة على الحجر (هيريسون)', fr: 'Dallage sur hérisson' },
  mur: { ar: 'جدار حامل 25 صم', fr: 'Mur porteur 25 cm' },
  plancher: { ar: 'الدالة: هوردي 16+4', fr: 'Plancher 16+4' },
  isolation: { ar: 'عازل حراري', fr: 'Isolation thermique' },
  etancheite: { ar: 'عازل الماء (إيتونشيتي)', fr: 'Étanchéité' },
  acrotere: { ar: 'الأكروتار', fr: 'Acrotère' },
  tn: { ar: 'مستوى الأرض', fr: 'Terrain naturel' },
  title: { ar: 'الكوبة الاقتصادية', fr: 'Coupe économique' },
} as const

const fmt = (m: number, locale: PlanLocale) => {
  const s = (m > 0 ? '+' : m < 0 ? '−' : '±') + Math.abs(m).toFixed(2)
  return locale === 'fr' ? s.replace('.', ',') : s
}

export function SectionCut({ design, locale, className }: SectionCutProps) {
  const span = Math.min(Math.max(design.footprint.w, 7), 12) // drawn width (m): one bay, readable on a phone
  const floors = design.levels
  const fh = 3.0 // floor to floor
  const top = floors * fh
  const T = 0.25
  const slab = 0.2
  const acro = 0.6
  const L = (k: keyof typeof LABELS) => LABELS[k][locale]
  const ar = locale === 'ar'
  const lx = span + 0.9 // labels column
  // drawing box: x from -0.6 (left) to span + 4.6 (labels), y from -(top + 1.6) to +1.6 (below ground)
  const x0 = -1.4
  const x1 = span + 6.2
  const y0 = -(top + acro + 1.0)
  const y1 = 1.7
  const vb = `${x0 * K} ${y0 * K} ${(x1 - x0) * K} ${(y1 - y0) * K}`
  const walls = [0, span - T, span / 2 - T / 2] // two facades + one inner bearing wall
  const lab = (x: number, y: number, ty: number, text: string) => (
    <g>
      <polyline points={`${x * K},${y * K} ${(lx - 0.35) * K},${ty * K} ${lx * K},${ty * K}`} fill="none" stroke={INK} strokeWidth={1} />
      <circle cx={x * K} cy={y * K} r={4.5} fill={INK} />
      <text x={(lx + 0.1) * K} y={ty * K + 9} fontSize={27} fill={INK} textAnchor={ar ? 'end' : 'start'} direction={ar ? 'rtl' : 'ltr'}>
        {text}
      </text>
    </g>
  )

  return (
    <svg viewBox={vb} width="100%" className={className} role="img" aria-label={`${L('title')} — ${design.name[locale]}`} style={{ display: 'block', fontFamily: 'inherit', background: '#fff' }}>
      <title>{`${L('title')} — ${design.name[locale]}`}</title>
      <defs>
        <pattern id="mec-earth" width={24} height={24} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={24} height={24} fill="#efe6d6" />
          <line x1={0} y1={0} x2={0} y2={24} stroke={EARTH} strokeWidth={2} />
        </pattern>
        <pattern id="mec-gravel" width={18} height={18} patternUnits="userSpaceOnUse">
          <rect width={18} height={18} fill="#ebe7df" />
          <circle cx={5} cy={6} r={3} fill="#a7a197" />
          <circle cx={13} cy={13} r={2.4} fill="#a7a197" />
        </pattern>
        <pattern id="mec-brick" width={30} height={16} patternUnits="userSpaceOnUse">
          <rect width={30} height={16} fill={BRICK} />
          <path d="M0 8H30M15 0V8M0 8V16" stroke="#b5683e" strokeWidth={1.4} />
        </pattern>
      </defs>

      {/* ground */}
      <rect x={-1.4 * K} y={0} width={(span + 2.8) * K} height={1.7 * K} fill="url(#mec-earth)" />
      <line x1={-1.4 * K} y1={0} x2={(span + 1.4) * K} y2={0} stroke={INK} strokeWidth={3} />

      {/* footings + soubassement under each bearing wall */}
      {walls.map((x, i) => (
        <g key={`f${i}`}>
          <rect x={(x + T / 2 - 0.3) * K} y={0.85 * K} width={0.6 * K} height={0.35 * K} fill={CONC} stroke={INK} strokeWidth={2} />
          <rect x={x * K} y={-0.2 * K} width={T * K} height={1.05 * K} fill={CONC} stroke={INK} strokeWidth={2} />
        </g>
      ))}

      {/* hérisson + dallage */}
      <rect x={T * K} y={-0.2 * K} width={(span - 2 * T) * K} height={0.2 * K} fill="url(#mec-gravel)" stroke={INK} strokeWidth={1} />
      <rect x={T * K} y={-0.3 * K} width={(span - 2 * T) * K} height={0.1 * K} fill={CONC} stroke={INK} strokeWidth={1.5} />

      {/* floors */}
      {Array.from({ length: floors }, (_, f) => {
        const base = -0.3 - f * fh
        const ceil = -(f + 1) * fh
        return (
          <g key={`l${f}`}>
            {walls.map((x, i) => (
              <rect key={i} x={x * K} y={ceil * K + slab * K} width={T * K} height={(base - ceil - slab) * K} fill="url(#mec-brick)" stroke={INK} strokeWidth={2} />
            ))}
            {/* window opening in the left facade */}
            <rect x={-0.01 * K} y={(base - 2.2) * K} width={(T + 0.02) * K} height={1.2 * K} fill="#fff" stroke={INK} strokeWidth={1.2} />
            <line x1={(T / 2) * K} y1={(base - 2.2) * K} x2={(T / 2) * K} y2={(base - 1.0) * K} stroke={INK} strokeWidth={2} />
            {/* plancher 16+4 with hollow blocks */}
            <rect x={0} y={ceil * K} width={span * K} height={slab * K} fill={CONC} stroke={INK} strokeWidth={2} />
            {Array.from({ length: Math.floor((span - 0.6) / 0.6) }, (_, j) => (
              <rect key={j} x={(0.35 + j * 0.6) * K} y={(ceil + 0.04) * K} width={0.45 * K} height={0.12 * K} fill="#fff" stroke="#8b877f" strokeWidth={1} />
            ))}
          </g>
        )
      })}

      {/* roof: isolation, étanchéité, acrotère */}
      <rect x={T * K} y={(-top - 0.08) * K} width={(span - 2 * T) * K} height={0.08 * K} fill={INSUL} stroke={INK} strokeWidth={1} />
      <rect x={T * K} y={(-top - 0.11) * K} width={(span - 2 * T) * K} height={0.03 * K} fill={WATER} />
      {[0, span - T].map((x, i) => (
        <rect key={`a${i}`} x={x * K} y={(-top - acro) * K} width={T * K} height={acro * K} fill="url(#mec-brick)" stroke={INK} strokeWidth={2} />
      ))}
      <line x1={0} y1={(-top - acro) * K} x2={span * K} y2={(-top - acro) * K} stroke={INK} strokeWidth={0} />

      {/* levels on the left */}
      {[0, ...Array.from({ length: floors }, (_, f) => (f + 1) * fh), top + acro].map((h, i) => (
        <g key={`h${i}`} transform={`translate(${-0.25 * K} ${-h * K})`}>
          <path d="M0 0 L-14 -16 L14 -16 Z" fill="none" stroke={INK} strokeWidth={1.6} />
          <text x={-22} y={-4} fontSize={24} textAnchor="end" fill={INK} direction="ltr">
            {fmt(h, locale)}
          </text>
        </g>
      ))}
      <g transform={`translate(${-0.25 * K} ${1.2 * K})`}>
        <text x={-22} y={-4} fontSize={24} textAnchor="end" fill={INK} direction="ltr">
          {fmt(-1.2, locale)}
        </text>
      </g>

      {/* height dimension 3.00 m per floor */}
      {Array.from({ length: floors }, (_, f) => {
        const xa = (span / 2 + 1.0) * K
        const a = -f * fh
        const b = -(f + 1) * fh
        return (
          <g key={`d${f}`} stroke={INK} strokeWidth={1}>
            <line x1={xa} y1={a * K} x2={xa} y2={b * K} />
            <line x1={xa - 9} y1={a * K + 9} x2={xa + 9} y2={a * K - 9} strokeWidth={1.8} />
            <line x1={xa - 9} y1={b * K + 9} x2={xa + 9} y2={b * K - 9} strokeWidth={1.8} />
            <text x={xa + 12} y={((a + b) / 2) * K} fontSize={26} fill={INK} stroke="none" direction="ltr">
              {locale === 'fr' ? '3,00 m' : '3.00 م'}
            </text>
          </g>
        )
      })}

      {/* labels */}
      {lab(span - T / 2, 1.02, 1.3, L('semelle'))}
      {lab(span - T / 2, 0.45, 0.75, L('soubassement'))}
      {lab(span - 1.4, -0.22, 0.2, L('herisson'))}
      {lab(span - T / 2, -1.6, -1.6, L('mur'))}
      {lab(span - 1.4, -top + 0.1, -top + 0.75, L('plancher'))}
      {lab(span - 1.8, -top - 0.04, -top + 0.25, L('isolation'))}
      {lab(span - 2.6, -top - 0.1, -top - 0.25, L('etancheite'))}
      {lab(span - T / 2, -top - acro / 2 - 0.05, -top - 0.75, L('acrotere'))}
      <text x={(span + 0.15) * K} y={-0.12 * K} fontSize={22} fill="#6b6f76">
        {L('tn')}
      </text>

      <text x={(ar ? span : 0) * K} y={(y0 + 0.55) * K} fontSize={34} fontWeight={700} fill={INK} textAnchor={ar ? 'end' : 'start'}>
        {L('title')}
      </text>
    </svg>
  )
}

export default SectionCut
