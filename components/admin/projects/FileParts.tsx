import Link from 'next/link'
import { btn, Facts, Money, Steps, withN } from '@/components/admin/kit'
import { displayPhone } from '@/lib/citizens'
import { formatDate, formatNumber, ltr } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import { cleanScope } from '@/lib/price-status'
import { FILE_STAGES, type FileStage, type FileStep, type NextAction } from '@/lib/project-file'
import type { ProjectClient } from '@/lib/project-queries'

/**
 * Parts of the project file (V4, agent 3, 07/12/2026), drawn with the admin kit:
 * - `FileStages`: the 7 stages as a strip (bars only on a phone; the "next" band says which one it is).
 * - `FileNext`: ONE dark band with the next step, who has it, since when, and its one button.
 * - `FileFacts`: the project card (what, for whom, where, when) as label → value lines; an empty field is not shown.
 *   The technical lead is not on it: the band shows it on every tab (never twice on one screen).
 * No amount in the head: the numbers live in the tabs, each behind its own permission.
 */

/** the 7 stages a project goes through (archived is a status, not a step) */
export const FILE_PATH: readonly FileStage[] = FILE_STAGES.filter((s) => s !== 'archive')

type Named = { name_ar: string; name_fr: string }

/** where the project is: done · now · next. An archived project shows the 7 done. */
export function FileStages({ step, t }: { step: FileStep; t: Dict }) {
  const at = step.stage === 'archive' ? FILE_PATH.length : FILE_PATH.indexOf(step.stage)
  return (
    <div id="file-stages" data-stage={step.stage}>
      <Steps
        bars
        label={t.admin3.file.stage}
        words={t.v4admin.kit}
        steps={FILE_PATH.map((s, i) => ({ label: t.projectFile.stages[s], state: i < at ? 'done' : i === at ? 'now' : 'next' }))}
      />
    </div>
  )
}

/** the next step of the file in one band: what, how many, at whom, since when, the technical lead, and one button */
export function FileNext({ step, lead, href, t, goLabels }: { step: FileStep; lead: string; href: string | null; t: Dict; goLabels?: Partial<Record<NextAction, string>> }) {
  // «استوديو التصميم» (A3, origin/v1): the gold button says the step in its own words («ولّد العرض وابعث للحريف», «حوّله لورشة»)
  const f = goLabels ? { ...t.projectFile, go: { ...t.projectFile.go, ...goLabels } } : t.projectFile
  const v = t.admin3.file
  const at = FILE_PATH.indexOf(step.stage)
  const counted = step.next === 'prices_confirm' || step.next === 'report_validate' ? step.count : 0
  const line = [
    step.who ? `${f.at}: ${f.who[step.who]}` : null,
    step.since ? `${step.next === 'site_follow' ? f.lastReport : f.since} ${formatDate(step.since)}` : null,
  ].filter(Boolean)
  return (
    <section id="file-head" className="ak-next" aria-labelledby="file-next">
      <div className="ak-next-txt">
        <small>
          {v.next} · <span id="file-stage">{f.stages[step.stage]}</span>
          {at >= 0 ? <span className="num"> ({withN(t.v4admin.projects.progress, at + 1)})</span> : null}
        </small>
        <b id="file-next" data-next={step.next ?? ''}>
          {step.next ? f.actions[step.next] : v.noNext}
          {counted > 0 ? (
            <span className="ak-next-n">
              {' '}
              (<span className="num">{formatNumber(counted)}</span> {f.counts[step.next as 'prices_confirm' | 'report_validate']})
            </span>
          ) : null}
        </b>
        <span>
          {line.length ? `${line.join(' · ')} · ` : null}
          <span id="file-lead">
            {v.lead}: <strong>{lead}</strong>
          </span>
        </span>
      </div>
      {href ? (
        <Link id="file-next-open" href={href} className={btn('gold')}>
          <span>{step.next ? f.go[step.next] : f.open}</span>
        </Link>
      ) : null}
    </section>
  )
}

export type FileFactsData = {
  address: string | null
  built_area_m2: number | null
  floors: number | null
  dwellings: number | null
  land_reference: string | null
  planned_start: string | null
  planned_end: string | null
  notes: string | null
  work_scope: string[] | null
  budget_amount: number | null
  linear_meters: number | null
  space_kind: string | null
  rooms: number | null
  bathrooms: number | null
  created_at: string
}

/**
 * The project card for reading (the old ProjectFacts' fields and rules): an empty field is not listed.
 * Compact (manager 07/12): the 6 key facts first (client, place, area, dates, the client's budget, method); everything else
 * behind «المزيد». The kind of building and the status are on the card's sub line, the technical lead on the band.
 * The client's budget is what the client said they can spend (projects.budget_amount, from the request): its own name, never
 * «الميزانية» alone (the adopted project budget is another number, on the money tab and the tiles).
 */
export function FileFacts({
  project,
  governorate,
  level,
  method,
  client,
  locale,
  t,
}: {
  project: FileFactsData
  governorate: Named | null
  level: Named | null
  method: Named | null
  /** the client: null when not written, or when this account may not see it */
  client: ProjectClient | null
  locale: Locale
  t: Dict
}) {
  const p = t.projects
  const s = t.scope
  const area = project.built_area_m2
  const num = (n: number) => formatNumber(n, Number.isInteger(n) ? 0 : 2)
  type Item = { label: string; value: React.ReactNode }
  const key: Item[] = [
    {
      label: p.cardClient,
      value: client ? (
        <>
          {client.name}
          {client.phone ? (
            <>
              {' · '}
              <a href={`tel:+216${client.phone}`} className="num">
                {ltr(displayPhone(client.phone))}
              </a>
            </>
          ) : null}
          {client.request ? (
            <>
              {' · '}
              <Link href={`/${locale}/admin/demandes/${client.request.id}`}>
                {p.fromRequest} <bdi className="num">{ltr(client.request.ref)}</bdi>
              </Link>
            </>
          ) : null}
        </>
      ) : (
        '—'
      ),
    },
    { label: p.place, value: [nameOf(locale, governorate), project.address].filter(Boolean).join(' · ') || '—' },
  ]
  if (area !== null) key.push({ label: p.area, value: <span className="num">{`${num(area)} ${p.squareMeters}`}</span> })
  key.push({
    label: p.cardCalendar,
    value:
      project.planned_start || project.planned_end ? (
        <span className="num">
          {/* the arrow follows the reading direction: from the start to the end */}
          {formatDate(project.planned_start)} {locale === 'fr' ? '→' : '←'} {formatDate(project.planned_end)}
        </span>
      ) : (
        '—'
      ),
  })
  if (project.budget_amount !== null) key.push({ label: t.v4admin.file.clientBudget, value: <Money value={project.budget_amount} locale={locale} size="sm" /> })
  if (method && (project.floors !== null || area !== null)) key.push({ label: t.build.label, value: nameOf(locale, method) })

  const rest: Item[] = []
  if (project.floors !== null) rest.push({ label: p.floors, value: <span className="num">{formatNumber(project.floors)}</span> })
  if (project.dwellings !== null) rest.push({ label: p.dwellings, value: <span className="num">{formatNumber(project.dwellings)}</span> })
  if (level) rest.push({ label: p.level, value: nameOf(locale, level) })
  if (project.land_reference) rest.push({ label: p.land, value: project.land_reference })
  // the works asked for (26/11/2026): the quote takes only their lots
  rest.push({
    label: s.title,
    value: (
      <span id="project-scope">
        {cleanScope(project.work_scope)
          ?.map((part) => s.parts[part])
          .join(' · ') ?? s.all}
      </span>
    ),
  })
  if (project.linear_meters !== null) rest.push({ label: s.linearMeters, value: <span className="num">{`${num(project.linear_meters)} ${s.meters}`}</span> })
  if (project.space_kind) rest.push({ label: s.spaceKind, value: (t.works.spaces as Record<string, string>)[project.space_kind] ?? project.space_kind })
  if (project.rooms !== null) rest.push({ label: s.rooms, value: <span className="num">{formatNumber(project.rooms)}</span> })
  if (project.bathrooms !== null) rest.push({ label: s.bathrooms, value: <span className="num">{formatNumber(project.bathrooms)}</span> })
  rest.push({ label: p.createdAt, value: <span className="num">{formatDate(project.created_at)}</span> })
  return (
    <div id="project-facts">
      <Facts items={key} />
      <details id="project-facts-more" className="ak-facts-more">
        <summary>{withN(t.v4admin.file.moreFacts, rest.length + (project.notes ? 1 : 0))}</summary>
        <Facts items={rest} />
        {project.notes ? (
          <p className="ak-file-notes">
            <b>{p.notes}</b>
            {project.notes}
          </p>
        ) : null}
      </details>
    </div>
  )
}
