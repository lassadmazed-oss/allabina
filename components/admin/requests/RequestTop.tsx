import Link from 'next/link'
import { btn, SheetButton, withN } from '@/components/admin/kit'
import { projectFromRequestAction } from '@/lib/actions/request-project'
import { formatDate } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import type { RequestAct, RequestNextKey } from './next'
import { startsSoon, wantedStartLabel } from './wanted'

/**
 * The top of one request (order F, F6.2, step 4b), next to the project parts (FileHero, FileWho, FileStages, FileStory):
 * - `RequestStart`: «يحبّ يبدا: مارس 2027», with «قريب» in gold when it is 3 months away or less; nothing when unknown.
 * - `RequestNext`: the same dark band as a project's next step, with its one gold button.
 */

export function RequestStart({ value, locale, t, now }: { value: string | null; locale: Locale; t: Dict; now?: Date }) {
  const label = wantedStartLabel(value, locale)
  if (!label) return null
  const soon = startsSoon(value, now)
  const w = t.v4admin.request
  return (
    <p id="request-start" className="ak-start" data-soon={soon ? '1' : undefined}>
      <span>{w.start}:</span> <b>{label}</b>
      {soon ? <span className="ak-start-soon">{w.soon}</span> : null}
    </p>
  )
}

export function RequestNext({
  next,
  hasProject,
  status,
  since,
  who,
  projectHref,
  requestId,
  moveSheet,
  decideSheet,
  locale,
  t,
}: {
  next: { key: RequestNextKey; act: RequestAct; to: string | null }
  hasProject: boolean
  /** the status in words */
  status: string
  /** since when (the last status change, else the day it came) */
  since: string
  /** who the request is given to */
  who: string | null
  projectHref: string | null
  requestId: string
  moveSheet: string
  decideSheet: string
  locale: Locale
  t: Dict
}) {
  const w = t.v4admin.request
  const f = t.projectFile
  const gold = btn('gold')
  return (
    <section id="file-head" className="ak-next" aria-labelledby="file-next">
      <div className="ak-next-txt">
        <small>
          {t.admin3.file.next}
          {hasProject ? null : (
            <>
              {' · '}
              <span id="file-stage">{f.stages.demande}</span>
              <span className="num"> ({withN(t.v4admin.projects.progress, 1)})</span>
            </>
          )}
        </small>
        <b id="file-next" data-next={next.key}>
          {w.next[next.key]}
        </b>
        <span>
          {t.common.status}: {status} · {f.since} <span className="num">{formatDate(since)}</span>
          {who ? (
            <>
              {' · '}
              {t.requests.assignedTo}: <strong>{who}</strong>
            </>
          ) : null}
        </span>
      </div>
      {next.act === 'project' && projectHref ? (
        <Link id="file-next-open" href={projectHref} className={gold}>
          <span>{w.go.project}</span>
        </Link>
      ) : next.act === 'decide' ? (
        <SheetButton target={decideSheet} className={gold}>
          <span>{w.go.decide}</span>
        </SheetButton>
      ) : next.act === 'make' ? (
        // «اعمل مشروع من المطلب»: the same form as the path card (the project opens on its metre)
        <form action={projectFromRequestAction} className="ak-next-form">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="request_id" value={requestId} />
          <button id="file-next-make" type="submit" className={gold}>
            <span>{w.go.make}</span>
          </button>
        </form>
      ) : next.act === 'move' && next.to ? (
        <SheetButton target={moveSheet} className={gold}>
          <span>{(w.moveTo as Record<string, string>)[next.to] ?? w.move}</span>
        </SheetButton>
      ) : null}
    </section>
  )
}
