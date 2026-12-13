// «المنزل الاقتصادي السريع» — legend of the floor plan symbols (agent 2, 13/12). Server-safe.
import type { PlanLocale } from './FloorPlan'

export type PlanLegendProps = { locale: PlanLocale; showBearing?: boolean; className?: string }

const INK = '#1d1d1f'

const ITEMS = [
  { id: 'porteur', ar: 'جدار حامل', fr: 'Mur porteur' },
  { id: 'cloison', ar: 'حيط داخلي', fr: 'Cloison' },
  { id: 'fenetre', ar: 'شبّاك', fr: 'Fenêtre' },
  { id: 'baie', ar: 'بلّار كبير', fr: 'Baie vitrée' },
  { id: 'porte', ar: 'باب', fr: 'Porte' },
  { id: 'exterieur', ar: 'تراس / صحن', fr: 'Terrasse / patio' },
] as const

function Swatch({ id, showBearing }: { id: (typeof ITEMS)[number]['id']; showBearing?: boolean }) {
  return (
    <svg viewBox="0 0 48 24" width={40} height={20} aria-hidden="true" style={{ flex: 'none' }}>
      {id === 'porteur' && <rect x={2} y={8} width={44} height={9} fill={showBearing ? '#e8a317' : INK} stroke={showBearing ? '#9a6a00' : 'none'} />}
      {id === 'cloison' && <rect x={2} y={10.5} width={44} height={4} fill="#55595f" />}
      {id === 'fenetre' && (
        <g>
          <rect x={2} y={8} width={10} height={9} fill={INK} />
          <rect x={36} y={8} width={10} height={9} fill={INK} />
          <rect x={12} y={8} width={24} height={9} fill="#fff" stroke={INK} strokeWidth={0.8} />
          <line x1={12} y1={12.5} x2={36} y2={12.5} stroke={INK} strokeWidth={1} />
        </g>
      )}
      {id === 'baie' && (
        <g>
          <rect x={2} y={8} width={6} height={9} fill={INK} />
          <rect x={40} y={8} width={6} height={9} fill={INK} />
          <rect x={8} y={8} width={32} height={9} fill="#fff" stroke={INK} strokeWidth={0.8} />
          <line x1={8} y1={11.5} x2={30} y2={11.5} stroke={INK} strokeWidth={1} />
          <line x1={18} y1={13.5} x2={40} y2={13.5} stroke={INK} strokeWidth={1} />
        </g>
      )}
      {id === 'porte' && (
        <g fill="none" stroke={INK}>
          <rect x={2} y={18} width={8} height={5} fill={INK} stroke="none" />
          <rect x={38} y={18} width={8} height={5} fill={INK} stroke="none" />
          <path d="M10 20 L10 2" strokeWidth={2} />
          <path d="M10 2 A18 18 0 0 1 28 20" strokeWidth={0.8} strokeDasharray="3 2" />
        </g>
      )}
      {id === 'exterieur' && (
        <g>
          <rect x={2} y={3} width={44} height={18} fill="#fff" stroke="#b9b3a7" strokeDasharray="4 3" />
          {[8, 16, 24, 32, 40].map((x) => (
            <line key={x} x1={x - 6} y1={21} x2={x + 4} y2={3} stroke="#b9b3a7" />
          ))}
        </g>
      )}
    </svg>
  )
}

export function PlanLegend({ locale, showBearing, className }: PlanLegendProps) {
  return (
    <ul className={className} style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', listStyle: 'none', margin: 0, padding: 0, fontSize: 13, color: INK }}>
      {ITEMS.map((it) => (
        <li key={it.id} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Swatch id={it.id} showBearing={showBearing} />
          <span>{it[locale]}</span>
        </li>
      ))}
    </ul>
  )
}

export default PlanLegend
