import Link from 'next/link'
import { DoorHead } from '@/components/espaces/kit'
import { PageSteps } from '@/components/partenaire/PartnerParts'
import { Pill } from '@/components/ui'
import type { PageStepNo } from '@/lib/esp-partenaire'
import type { EspPartenaire } from '@/lib/i18n/esp-partenaire'
import { fill } from '@/lib/lbina-text'

/**
 * راس خطوات «صفحتي وواجهتي» (P2): العنوان، «الخطوة 1 من 3»، حالة الصفحة، «شوف صفحتي كما يراها الحريف»،
 * وشريط الخطوات الثلاثة — كلّ خطوة شاشة.
 */
export default function StepHead({
  base,
  current,
  done,
  d,
  lede,
  state,
  publicHref,
}: {
  base: string
  current: PageStepNo
  done: Record<PageStepNo, boolean>
  d: EspPartenaire['page']
  lede: string
  state: { label: string; tone: 'gray' | 'amber' | 'green' }
  publicHref: string
}) {
  return (
    <>
      {/* compact (manager 09/12/2026): the space's one-row head; the step, the page's state and the lede on one line */}
      <DoorHead
        title={d.title}
        lead={
          <>
            <span id="step-of">{fill(d.stepOf, { n: String(current) })}</span>{' '}
            <span id="page-state">
              <Pill tone={state.tone}>{state.label}</Pill>
            </span>{' '}
            {lede}
          </>
        }
      >
        <Link id="view-public" href={publicHref} target="_blank" rel="opener" title={d.viewPublic} className="es-btn es-btn-line es-btn-sm">
          <span className="cs-label">{d.viewPublic}</span> <span aria-hidden="true">↗</span>
        </Link>
      </DoorHead>
      <PageSteps base={base} current={current} done={done} d={d} />
    </>
  )
}
