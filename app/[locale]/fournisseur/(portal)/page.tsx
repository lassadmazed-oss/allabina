import Link from 'next/link'
import NotificationLink from '@/components/NotificationLink'
import { groupNotices } from '@/components/espaces/notices'
import RenewalNotice from '@/components/RenewalNotice'
import { SheetOpen } from '@/components/espaces/Sheet'
import { DoorHead, Empty, Flash, Pill, Row, Steps } from '@/components/espaces/kit'
import StepSheets, { STEP_SHEET, type StepKey } from '@/components/espaces/partner/StepSheets'
import { markMyNotificationsReadAction } from '@/lib/actions/notifications'
import { requireSupplier } from '@/lib/auth'
import { formatDate, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { getMyNotifications } from '@/lib/notification-queries'
import { getRenewalState } from '@/lib/partner-queries'
import { partnerSlug } from '@/lib/partners'
import { getGovernorates } from '@/lib/queries'
import { getPartnerLeads } from '@/components/espaces/server/leads'
import { STEP_CHECKS, getPartnerState, type Check } from '../_lib/state'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).nav.supplierSpace }
}

/** which onboarding step holds a missing check (items live in the catalogue, the account is the team's part) */
function stepOf(check: Check): StepKey | null {
  for (const [step, checks] of Object.entries(STEP_CHECKS) as [StepKey, readonly Check[]][]) if (checks.includes(check)) return step
  return null
}

/**
 * Partner space, door 1 «Today» (V4, compact): the three onboarding steps while one is missing (each opens in a
 * sheet, the page stays; the step that is next says what is missing), the newest client requests, the latest news
 * (the bell's «see all» lands here). How complete the page is shows on the door itself, not again here.
 */
export default async function PartnerToday({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const v = t.v4espaces
  const w = v.today
  const session = await requireSupplier(locale)
  const base = `/${locale}/fournisseur`

  const [state, leads, notifications, renewal, governorates] = await Promise.all([
    getPartnerState(session.supplierId, session.supplierStatus),
    getPartnerLeads(session.supplierId, 'new', 4),
    getMyNotifications(session.userId, t, locale, 'company', 10),
    getRenewalState(session.supplierId),
    getGovernorates(),
  ])
  const visible = state.status === 'active' && !!state.pack
  const unread = notifications.filter((n) => !n.read).length
  const news = groupNotices(notifications)
  const next = state.next
  const nextStep = next ? stepOf(next) : null

  // the step that holds the next missing thing says exactly what is missing
  const steps = (['details', 'place', 'work'] as const).map((key) => ({
    key,
    title: v.steps[key].title,
    text: key === nextStep && next ? v.checks[next] : v.steps[key].text,
    done: STEP_CHECKS[key].every((check) => state.checks[check]),
  }))

  // compact (owner, 07/12 night): the doors' numbers are on the doors, so no tiles and no big meter here; the page
  // is what to do next, the newest requests, the news
  return (
    <>
      <DoorHead title={w.hello.replace('{name}', state.name || session.fullName)} lead={visible ? w.leadLive : w.leadDraft}>
        {visible && state.ref && (
          <Link href={`/${locale}/partenaires/${partnerSlug(state.ref)}`} className="es-btn es-btn-line es-btn-sm" id="partner-public-page">
            {w.viewPage}
          </Link>
        )}
      </DoorHead>
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <RenewalNotice state={renewal} locale={locale} t={t} />

      {/* the three onboarding steps while one is missing, each in its sheet (the page stays) */}
      {nextStep && (
        <section aria-labelledby="partner-steps-title" id="partner-progress" className="mb-3">
          <div className="es-sec-h">
            {/* one measure, said once: the page's % here (the door carries no number); the cells only say which step is done */}
            <h2 id="partner-steps-title">{v.steps.title}</h2>
            <span className="es-words num" id="partner-percent" aria-label={`${w.completeOf} ${state.percent}%`}>
              {state.percent}%
            </span>
          </div>
          <Steps
            id="partner-steps"
            compact
            steps={steps}
            doneLabel={v.steps.done}
            render={(step, index, body, cls) => (
              <SheetOpen target={STEP_SHEET[steps[index].key]} className={cls}>
                {body}
              </SheetOpen>
            )}
          />
          {/* the one thing missing, said once */}
          <SheetOpen target={STEP_SHEET[nextStep]} className="es-steps-next">
            {w.next} <b>{steps.find((s) => s.key === nextStep)?.text}</b>
          </SheetOpen>
        </section>
      )}
      {/* the steps are done: what is left is in a door (items) or with the team (activation) */}
      {!nextStep && next && (
        <div className="es-rows mb-3" id="partner-progress">
          {next === 'items' ? (
            <Row href={`${base}/articles`} icon="pricetag" title={v.checks.items} sub={`${w.completeOf} ${state.percent}%`} end={<span className="es-btn es-btn-yellow es-btn-sm">{w.fix}</span>} />
          ) : (
            <p className="es-note is-warn">{v.checks[next]}</p>
          )}
        </div>
      )}

      {/* the newest client requests: answered from the Requests door */}
      <section aria-labelledby="partner-newest-title" id="partner-newest">
        <div className="es-sec-h">
          <h2 id="partner-newest-title">{w.newest}</h2>
          <Link href={`${base}/contacts`} className="es-btn es-btn-ghost es-btn-sm">
            {w.allRequests}
          </Link>
        </div>
        {leads.length === 0 ? (
          <Empty icon="mail" title={w.noRequests} />
        ) : (
          <div className="es-rows">
            {leads.map((l) => (
              <Row
                key={l.id}
                href={`${base}/contacts?lead=${l.id}`}
                img={l.cover}
                icon="avatar"
                title={l.full_name}
                sub={(locale === 'fr' ? (l.article?.name_fr ?? l.article?.name) : l.article?.name) ?? l.message ?? ''}
                end={
                  <>
                    {l.status === 'new' && <Pill tone="hot">{t.partners.newLead}</Pill>}
                    <small className="es-words">{formatDate(l.created_at)}</small>
                  </>
                }
              />
            ))}
          </div>
        )}
      </section>

      {/* the latest news: the bell's «see all» lands here */}
      <section aria-labelledby="partner-news-title" id="partner-news" className="mt-3">
        <div className="es-sec-h">
          <h2 id="partner-news-title">{t.space.notifications}</h2>
          {unread > 0 && (
            <form action={markMyNotificationsReadAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="back" value={base} />
              <input type="hidden" name="space" value="company" />
              <button type="submit" className="es-btn es-btn-ghost es-btn-sm">
                {t.space.markRead}
              </button>
            </form>
          )}
        </div>
        {news.length === 0 ? (
          <p className="es-words">{t.space.noNotifications}</p>
        ) : (
          <ul className="es-rows">
            {news.map((n) => (
              <li key={n.id} className={`es-row${n.read ? '' : ' is-unread'}`} style={{ gridTemplateColumns: '1fr auto' }}>
                <NotificationLink id={n.id} href={n.href ?? base} locale={locale} read={n.read} className="min-w-0 text-sm leading-6">
                  {n.text} {n.ref && <span className="num">{ltr(n.ref)}</span>}
                </NotificationLink>
                <small className="es-words">
                  {n.count > 1 && (
                    <span className="num" dir="ltr">
                      ×{n.count}{' '}
                    </span>
                  )}
                  {formatDate(n.at)}
                </small>
              </li>
            ))}
          </ul>
        )}
      </section>

      <StepSheets locale={locale} t={t} state={state} governorates={governorates} back={base} />
    </>
  )
}
