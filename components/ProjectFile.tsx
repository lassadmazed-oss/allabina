import Link from 'next/link'
import { Pill, btnPrimary, btnSmall, type Tone } from '@/components/ui'
import { formatDate } from '@/lib/format'
import type { Dict } from '@/lib/i18n'
import type { FileStage, FileStep, FileTab } from '@/lib/project-file'

/**
 * ملفّ المشروع الواحد (26/11/2026): فوق الصفحة المرحلة، المسؤول، المطلوب الجاي وتاريخو؛ وتحتها
 * خمس خانات، كلّ وحدة شاشة («?tab=»). ما فيها حتّى مبلغ: الأرقام في الخانات، كلّ وحدة بصلاحيتها.
 */

const STAGE_TONE: Record<FileStage, Tone> = {
  demande: 'gray',
  etude: 'blue',
  devis: 'amber',
  offre: 'gold',
  contrat: 'blue',
  chantier: 'green',
  livre: 'green',
  archive: 'gray',
}

export function FileStagePill({ stage, t }: { stage: FileStage; t: Dict }) {
  return <Pill tone={STAGE_TONE[stage]}>{t.projectFile.stages[stage]}</Pill>
}

/** الخطوة الجاية في سطر: شنوّة، كم، عند شكون، ومن وقتاش */
export function NextActionLine({ step, t, compact = false }: { step: FileStep; t: Dict; compact?: boolean }) {
  const f = t.projectFile
  if (!step.next) return <span className="text-sm text-muted">{f.none}</span>
  const counted = step.next === 'prices_confirm' || step.next === 'report_validate' ? step.count : 0
  return (
    <span className={compact ? 'text-sm' : 'text-base'}>
      <span className="font-semibold text-ink">{f.actions[step.next]}</span>
      {counted > 0 && (
        <span className="ms-2 text-sm text-ink-soft">
          (<span className="num font-bold">{counted}</span> {f.counts[step.next as 'prices_confirm' | 'report_validate']})
        </span>
      )}
      <span className={`block text-xs text-muted ${compact ? '' : 'mt-1'}`}>
        {step.who && (
          <>
            {f.at}: <span className="font-medium text-ink-soft">{f.who[step.who]}</span>
          </>
        )}
        {step.since && (
          <>
            {step.who ? ' · ' : ''}
            {step.next === 'site_follow' ? f.lastReport : f.since} <span className="num">{formatDate(step.since)}</span>
          </>
        )}
      </span>
    </span>
  )
}

export function ProjectFileHead({ step, lead, href, t }: { step: FileStep; lead: string; href: string | null; t: Dict }) {
  const f = t.projectFile
  return (
    <section id="file-head" className="mb-4 rounded-lg border border-line-strong bg-surface p-4">
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[auto_auto_1fr] sm:items-start">
        <div>
          <dt className="text-xs text-muted">{f.stage}</dt>
          <dd id="file-stage" className="mt-1" data-stage={step.stage}>
            <FileStagePill stage={step.stage} t={t} />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">{f.responsible}</dt>
          <dd id="file-lead" className="mt-1 text-sm font-semibold">
            {lead}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-muted">{f.next}</dt>
          <dd id="file-next" className="mt-1 flex flex-wrap items-start justify-between gap-3" data-next={step.next ?? ''}>
            <NextActionLine step={step} t={t} />
            {href && (
              <Link id="file-next-open" href={href} className={`${btnPrimary} ${btnSmall}`}>
                {f.open}
              </Link>
            )}
          </dd>
        </div>
      </dl>
    </section>
  )
}

/** الخانات: روابط (كلّ خانة شاشة)، والحاليّة مميّزة */
export function ProjectFileTabs({ tabs, active, base, t }: { tabs: readonly FileTab[]; active: FileTab; base: string; t: Dict }) {
  return (
    <nav aria-label={t.projectFile.tabsLabel} className="mb-5 overflow-x-auto border-b border-line">
      <ul id="file-tabs" className="flex min-w-max gap-1">
        {tabs.map((tab) => {
          const on = tab === active
          return (
            <li key={tab}>
              <Link
                id={`file-tab-${tab}`}
                href={`${base}?tab=${tab}`}
                aria-current={on ? 'page' : undefined}
                className={`inline-flex min-h-10 items-center border-b-2 px-3 text-sm transition ${on ? 'border-brand font-semibold text-brand' : 'border-transparent text-muted hover:text-ink'}`}
              >
                {t.projectFile.tabs[tab]}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
