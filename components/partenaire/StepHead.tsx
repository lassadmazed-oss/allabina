import Link from 'next/link'
import { PageSteps } from '@/components/partenaire/PartnerParts'
import { Pill, btnGhost, btnSmall } from '@/components/ui'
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
      <header className="page-head mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <span className="page-brick mb-3 block h-[9px] w-4 rounded-[2px] bg-gold-light" aria-hidden="true" />
          <p className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted">
            <span id="step-of">{fill(d.stepOf, { n: String(current) })}</span>
            <span id="page-state">
              <Pill tone={state.tone}>{state.label}</Pill>
            </span>
          </p>
          <h1 className="display mt-1 text-2xl font-bold text-ink">{d.title}</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted">{lede}</p>
        </div>
        <Link id="view-public" href={publicHref} target="_blank" rel="noopener" className={`${btnGhost} ${btnSmall}`}>
          {d.viewPublic} <span aria-hidden="true">↗</span>
        </Link>
      </header>
      <PageSteps base={base} current={current} done={done} d={d} />
    </>
  )
}
