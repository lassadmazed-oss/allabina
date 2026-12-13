'use client'

// Plan / Murs porteurs / Coupe économique inside the design sheet, drawn by agent 2's components/maison-eco/plan/*.
// The sheet passes the hovered room so the rooms list and the plan light up together.
import { FloorPlan, PlanLegend, SectionCut } from '@/components/maison-eco/plan'
import type { Design } from './data'
import type { MeLocale } from './texts'

export type PlanTab = 'plan' | 'walls' | 'cut'

export default function PlanView({
  design,
  tab,
  level,
  locale,
  hot,
  onHot,
}: {
  design: Design
  tab: PlanTab
  level: 0 | 1
  locale: MeLocale
  hot?: string | null
  onHot?: (id: string | null) => void
}) {
  if (tab === 'cut') return <SectionCut design={design} locale={locale} className="me-plan-svg" />
  return (
    <div className="me-plan-wrap">
      <FloorPlan
        design={design}
        level={level}
        locale={locale}
        showBearing={tab === 'walls'}
        highlightRoom={hot ?? null}
        onRoomHover={onHot}
        className="me-plan-svg"
      />
      <PlanLegend locale={locale} showBearing={tab === 'walls'} className="me-plan-legend" />
    </div>
  )
}
