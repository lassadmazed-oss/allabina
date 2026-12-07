import Link from 'next/link'
import { Pill, type Tone } from '@/components/ui'
import { formatDate } from '@/lib/format'
import type { Dict } from '@/lib/i18n'
import { FILE_STAGES, type FileStage, type FileStep, type FileTab, type NextAction } from '@/lib/project-file'

/**
 * ملفّ المشروع الواحد (26/11/2026): فوق الصفحة المطلوب الجاي، المسؤول وتاريخو؛ وتحتها أربع خانات كيما الماكيتة V3
 * (05/12/2026)، كلّ وحدة شاشة («?tab=»). ما فيها حتّى مبلغ: الأرقام في الخانات، كلّ وحدة بصلاحيتها.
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

/**
 * رأس الملفّ كيما النموذج V3 (صاحب المشروع، 02/12/2026): بطاقة داكنة «الخطوة الجاية» — شنوّة، علاش، شكون، وزرّ واحد
 * اسمو يقول شنوّة يعمل («كمّل الديفي»، «اكتب مبلغ العقد»…، 05/12/2026). مرحلة المشروع ولّات في «نظرة عامّة».
 */
export function ProjectFileHead({ step, lead, href, t, goLabels }: { step: FileStep; lead: string; href: string | null; t: Dict; goLabels?: Partial<Record<NextAction, string>> }) {
  // «استوديو التصميم» (A3، 07/12/2026): الزرّ الذهبي يقول الخطوة بكلامها — «ولّد العرض وابعث للحريف»، «حوّله لورشة»
  const f = goLabels ? { ...t.projectFile, go: { ...t.projectFile.go, ...goLabels } } : t.projectFile
  const v = t.admin3.file
  const counted = step.next === 'prices_confirm' || step.next === 'report_validate' ? step.count : 0
  return (
    <section id="file-head" className="mb-4 grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-brand px-5 py-4 text-white">
        <div className="min-w-0">
          <span className="text-sm font-bold text-gold-light">{v.next}</span>
          <h2 id="file-next" data-next={step.next ?? ''} className="mt-1 text-xl leading-8 font-extrabold text-white sm:text-2xl">
            {step.next ? f.actions[step.next] : v.noNext}
            {counted > 0 && (
              <span className="ms-2 text-base font-semibold text-white/80">
                (<span className="num font-bold">{counted}</span> {f.counts[step.next as 'prices_confirm' | 'report_validate']})
              </span>
            )}
          </h2>
          {!step.next && <p className="mt-1 text-white/80">{v.noNextHint}</p>}
          <p className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-white/85">
            {step.who && (
              <span>
                {f.at}: <strong className="text-white">{f.who[step.who]}</strong>
              </span>
            )}
            <span id="file-lead">
              {v.lead}: <strong className="text-white">{lead}</strong>
            </span>
            {step.since && (
              <span>
                {step.next === 'site_follow' ? f.lastReport : f.since} <span className="num">{formatDate(step.since)}</span>
              </span>
            )}
          </p>
        </div>
        {href && (
          <Link id="file-next-open" href={href} className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-gold-light px-5 font-bold text-brand-deep transition hover:bg-gold-soft">
            {step.next ? f.go[step.next] : f.open}
          </Link>
        )}
      </div>
    </section>
  )
}

/** مرحلة المشروع: شريط، «مرحلة 3 من 8»، والمراحل الثمانية مطويّة («ثمانية»، ما تلمّوش في ستّة) — في «نظرة عامّة» */
export function ProjectStagePanel({ step, t }: { step: FileStep; t: Dict }) {
  const f = t.projectFile
  const v = t.admin3.file
  const at = FILE_STAGES.indexOf(step.stage)
  const progress = Math.round(((at + 1) / FILE_STAGES.length) * 100)
  return (
    <section id="file-stage-panel" className="rounded-2xl border border-line bg-surface px-4 py-3.5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-ink">{v.stage}</h2>
          <span id="file-stage" data-stage={step.stage} className="flex items-center gap-2 text-sm text-muted">
            <FileStagePill stage={step.stage} t={t} />
            <span>
              {v.stepOf} <span className="num">{at + 1}</span> {v.of} <span className="num">{FILE_STAGES.length}</span>
            </span>
          </span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-brand-soft" aria-hidden="true">
          <span className="block h-full rounded-full bg-ok" style={{ width: `${progress}%` }} />
        </div>
        <details className="mt-3 rounded-lg bg-canvas">
          <summary className="cursor-pointer px-3 py-2.5 text-sm font-bold text-ink">{v.allStages}</summary>
          <ol id="file-stages" className="grid gap-1.5 px-3 pb-3 sm:grid-cols-2 lg:grid-cols-4">
            {FILE_STAGES.map((s, i) => (
              <li key={s} aria-current={i === at ? 'step' : undefined} className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-sm ${i === at ? 'border-brand bg-brand text-white font-bold' : i < at ? 'border-line bg-surface text-ink-soft' : 'border-dashed border-line text-muted'}`}>
                <span className={`num grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${i === at ? 'bg-gold-light text-brand-deep' : i < at ? 'bg-ok-soft text-ok' : 'bg-surface-2 text-muted'}`}>{i + 1}</span>
                {f.stages[s]}
              </li>
            ))}
          </ol>
        </details>
      </div>
    </section>
  )
}

/** الخانات: روابط (كلّ خانة شاشة)، والحاليّة مميّزة — في التليفون جوز جوز، الأربعة باينين بلا سكرول */
export function ProjectFileTabs({ tabs, active, base, t }: { tabs: readonly FileTab[]; active: FileTab; base: string; t: Dict }) {
  return (
    <nav aria-label={t.projectFile.tabsLabel} className="mb-5">
      <ul id="file-tabs" className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap">
        {tabs.map((tab) => {
          const on = tab === active
          return (
            <li key={tab}>
              <Link
                id={`file-tab-${tab}`}
                href={`${base}?tab=${tab}`}
                aria-current={on ? 'page' : undefined}
                className={`flex min-h-10 items-center justify-center rounded-lg border px-3.5 text-sm font-bold transition sm:inline-flex ${on ? 'border-brand bg-brand text-white' : 'border-line bg-surface text-ink hover:bg-brand-soft'}`}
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
