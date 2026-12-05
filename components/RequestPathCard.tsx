import Link from 'next/link'
import { Card, Pill, btnGhost, btnPrimary } from '@/components/ui'
import { estimativeFromRequestAction, projectFromRequestAction } from '@/lib/actions/request-project'
import { ltr } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import { currentStep, type RequestPath } from '@/lib/request-project'
import Icon from '@/components/Icon'

/**
 * «من المطلب للديفي» في صفحة المطلب (26/11/2026): الخطوات الأربعة، وين وصلنا، والزرّ متاع كلّ خطوة.
 * سيف: «جيت نلوج على وين الدفي شنو مشي نعمل، ما فهمت شيء».
 */
export default function RequestPathCard({
  path,
  requestId,
  locale,
  t,
  canCreate,
  canSeeProjects,
  canSeeEstimates,
  canEstimate = false,
}: {
  path: RequestPath
  requestId: string
  locale: Locale
  t: Dict
  canCreate: boolean
  canSeeProjects: boolean
  canSeeEstimates: boolean
  /** «اعمل ديفي تقديري» (29/11/2026): لمن يحضّر الديفي */
  canEstimate?: boolean
}) {
  const p = t.requestPath
  const now = currentStep(path)
  const projectHref = path.project ? `/${locale}/admin/projets/${path.project.id}` : ''

  const row = (n: 1 | 2 | 3 | 4, label: string, body: React.ReactNode) => {
    const state = n < now ? 'done' : n === now ? 'now' : 'later'
    return (
      <li id={`path-step-${n}`} className="flex flex-wrap items-start gap-3 border-b border-line py-3 last:border-b-0">
        <span
          className={`num flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
            state === 'done' ? 'bg-ok text-white' : state === 'now' ? 'bg-brand text-white' : 'bg-line text-muted'
          }`}
          aria-hidden
        >
          {state === 'done' ? <Icon name="check" className="size-4" /> : n}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`font-semibold ${state === 'later' ? 'text-muted' : 'text-ink'}`}>{label}</span>
            <Pill tone={state === 'done' ? 'green' : state === 'now' ? 'gold' : 'gray'}>{state === 'done' ? p.done : state === 'now' ? p.now : p.later}</Pill>
          </div>
          <div className="mt-1 text-sm text-ink-soft">{body}</div>
        </div>
      </li>
    )
  }

  return (
    <div id="chemin" className="mb-4 scroll-mt-4">
      <Card title={p.title} hint={p.hint} className="border-brand/30">
        <ol className="grid">
          {row(
            1,
            p.steps.project,
            path.project ? (
              canSeeProjects ? (
                <Link id="path-project" href={projectHref} className="font-semibold text-brand underline-offset-4 hover:underline">
                  {path.project.name} <span className="text-xs text-faint">{ltr(path.project.ref)}</span>
                </Link>
              ) : (
                <span className="font-semibold">
                  {path.project.name} <span className="text-xs text-faint">{ltr(path.project.ref)}</span>
                </span>
              )
            ) : canCreate ? (
              <form action={projectFromRequestAction} className="grid gap-2">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="request_id" value={requestId} />
                <p className="text-xs leading-6 text-muted">{p.createHint}</p>
                <div>
                  <button id="path-create-project" type="submit" className={btnPrimary}>
                    {p.create}
                  </button>
                </div>
              </form>
            ) : (
              <span className="text-muted">{p.noRight}</span>
            )
          )}
          {row(
            2,
            p.steps.metre,
            path.project && canSeeEstimates ? (
              <span className="flex flex-wrap items-center gap-3">
                <span>
                  {path.metres.total === 0 ? (
                    p.noMetre
                  ) : (
                    <>
                      <span className="num font-semibold">{path.metres.total}</span> {p.metres} · <span className="num font-semibold">{path.metres.validated}</span> {p.validated}
                    </>
                  )}
                </span>
                <Link id="path-open-metre" href={`${projectHref}#metres`} className={path.metres.total === 0 ? btnPrimary : btnGhost}>
                  {path.metres.total === 0 ? p.newMetre : p.openMetre}
                </Link>
              </span>
            ) : (
              <span className="text-muted">{p.noMetre}</span>
            )
          )}
          {row(
            3,
            p.steps.estimate,
            path.estimate && canSeeEstimates ? (
              <span className="flex flex-wrap items-center gap-3">
                <span className="num text-xs text-faint">{ltr(path.estimate.ref)}</span>
                <span>{(t.estimates.status as Record<string, string>)[path.estimate.status] ?? path.estimate.status}</span>
                <Link id="path-open-estimate" href={`/${locale}/admin/devis/${path.estimate.id}`} className={btnGhost}>
                  {p.openEstimate}
                </Link>
              </span>
            ) : canEstimate ? (
              // الديفي التقديري بضغطة (29/11/2026): المشروع كان ما فماش، الكمّيات بالنسب، الأسوام من البارام
              <form action={estimativeFromRequestAction} className="grid gap-2">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="request_id" value={requestId} />
                <p className="text-xs leading-6 text-muted">{t.metres.estimative.createHint}</p>
                <div>
                  <button id="path-estimative" type="submit" className={btnPrimary}>
                    {t.metres.estimative.create}
                  </button>
                </div>
              </form>
            ) : (
              <span className="text-muted">{p.noEstimate}</span>
            )
          )}
          {row(
            4,
            p.steps.offer,
            path.offers > 0 ? (
              <span className="flex flex-wrap items-center gap-3">
                <span>
                  <span className="num font-semibold">{path.offers}</span> {p.offersSent}
                </span>
                <a href="#offre" className={btnGhost}>
                  {p.seeOffers}
                </a>
              </span>
            ) : (
              <span className="text-muted">{p.offerHow}</span>
            )
          )}
        </ol>
      </Card>
    </div>
  )
}
