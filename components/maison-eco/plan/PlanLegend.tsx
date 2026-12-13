// «المنزل الاقتصادي السريع» — plan legend, design system v2 (agent 2, 13/12 → 14/12). Server-safe.
// One 11 px row of small swatches; wraps only when the box is too narrow.
import { T, type PlanLocale } from './tokens'

export type PlanLegendProps = { locale: PlanLocale; showBearing?: boolean; className?: string }

const ITEMS = [
  { id: 'porteur', ar: 'جدار حامل', fr: 'Mur porteur' },
  { id: 'cloison', ar: 'حيط داخلي', fr: 'Cloison' },
  { id: 'fenetre', ar: 'شبّاك', fr: 'Fenêtre' },
  { id: 'porte', ar: 'باب', fr: 'Porte' },
  { id: 'exterieur', ar: 'تراس / صحن', fr: 'Terrasse / patio' },
] as const

function Swatch({ id, showBearing }: { id: (typeof ITEMS)[number]['id']; showBearing?: boolean }) {
  return (
    <svg viewBox="0 0 16 10" width={16} height={10} aria-hidden="true" style={{ flex: 'none', display: 'block' }}>
      {id === 'porteur' && <rect x={0} y={3} width={16} height={4} fill={showBearing ? T.accent : T.ink} />}
      {id === 'cloison' && <rect x={0} y={4.25} width={16} height={1.5} fill={showBearing ? '#D4D4D8' : '#8E8E96'} />}
      {id === 'fenetre' && (
        <g>
          <rect x={0} y={3} width={3} height={4} fill={T.ink} />
          <rect x={13} y={3} width={3} height={4} fill={T.ink} />
          <rect x={3.5} y={3.5} width={9} height={3} fill={T.bg} stroke={T.ink} strokeWidth={0.6} />
          <line x1={3.5} y1={5} x2={12.5} y2={5} stroke={T.ink} strokeWidth={0.6} />
        </g>
      )}
      {id === 'porte' && (
        <g fill="none">
          <path d="M3 9.5 V1.5" stroke={T.ink} strokeWidth={1} />
          <path d="M3 1.5 A8 8 0 0 1 11 9.5" stroke={T.faint} strokeWidth={0.6} />
        </g>
      )}
      {id === 'exterieur' && (
        <g>
          <rect x={0.5} y={0.5} width={15} height={9} fill={T.bg} stroke={T.faint} strokeWidth={0.6} strokeDasharray="2 1.5" />
          {[3, 7, 11, 15].map((x) => (
            <line key={x} x1={x - 3} y1={9.5} x2={x + 1} y2={0.5} stroke="#C9C9CF" strokeWidth={0.6} />
          ))}
        </g>
      )}
    </svg>
  )
}

export function PlanLegend({ locale, showBearing, className }: PlanLegendProps) {
  return (
    <ul
      className={className}
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '4px 12px',
        listStyle: 'none',
        margin: 0,
        padding: 0,
        fontSize: 11,
        lineHeight: 1.25,
        color: T.muted,
      }}
    >
      {ITEMS.map((it) => (
        <li key={it.id} style={{ display: 'flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap' }}>
          <Swatch id={it.id} showBearing={showBearing} />
          <span>{it[locale]}</span>
        </li>
      ))}
    </ul>
  )
}

export default PlanLegend
