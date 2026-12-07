import Link from 'next/link'
import NotificationLink from '@/components/NotificationLink'
import RenewalNotice from '@/components/RenewalNotice'
import { Ai } from '@/components/espaces/Ai'
import { SheetOpen } from '@/components/espaces/Sheet'
import { Card, DoorHead, Empty, Flash, Meter, Row, Stat, Steps, Pill } from '@/components/espaces/kit'
import StepSheets, { STEP_SHEET, type StepKey } from '@/components/espaces/partner/StepSheets'
import { markMyNotificationsReadAction } from '@/lib/actions/notifications'
import { requireSupplier } from '@/lib/auth'
import { formatDate, formatNumber, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { getMyNotifications } from '@/lib/notification-queries'
import { getRenewalState } from '@/lib/partner-queries'
import { isUnlimited, partnerSlug } from '@/lib/partners'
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
 * Partner space, door 1 «Today» (V4): how complete the page is and the one next thing to do, the three onboarding
 * steps (each opens in a sheet, the page stays), the newest client requests, and the four numbers of the doors.
 * The latest news stay at the bottom: the bell's «see all» lands here.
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
  const space = state.kind
  const c = state.counts
  const visible = state.status === 'active' && !!state.pack
  const unread = notifications.filter((n) => !n.read).length
  const next = state.next
  const nextStep = next ? stepOf(next) : null
  const of = (x: number, max: number) => `${formatNumber(x)} / ${isUnlimited(max) ? '∞' : formatNumber(max)}`

  const steps = (['details', 'place', 'work'] as const).map((key) => ({
    key,
    title: v.steps[key].title,
    text: v.steps[key].text,
    done: STEP_CHECKS[key].every((check) => state.checks[check]),
  }))

  return (
    <>
      <DoorHead kicker={v.partner.doors.today} title={w.hello.replace('{name}', state.name || session.fullName)} lead={visible ? w.leadLive : w.leadDraft}>
        {visible && state.ref && (
          <Link href={`/${locale}/partenaires/${partnerSlug(state.ref)}`} className="es-btn es-btn-line" id="partner-public-page">
            {w.viewPage}
          </Link>
        )}
      </DoorHead>
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <RenewalNotice state={renewal} locale={locale} t={t} />

      <div className="es-split">
        <div className="es-stack">
          {/* how complete the page is, and the one next thing */}
          <Card tone="dark" id="partner-progress">
            <Meter value={state.percent} label={w.completeOf} />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm leading-6">{next ? `${w.next} ${v.checks[next]}` : state.checks.active ? w.allDone : v.checks.active}</p>
              {nextStep ? (
                <SheetOpen target={STEP_SHEET[nextStep]} className="es-btn es-btn-yellow es-btn-sm">
                  {w.fix}
                </SheetOpen>
              ) : next === 'items' ? (
                <Link href={`${base}/articles`} className="es-btn es-btn-yellow es-btn-sm">
                  {w.fix}
                </Link>
              ) : null}
            </div>
          </Card>

          {/* the three onboarding steps, each in its sheet */}
          <section aria-labelledby="partner-steps-title" className="es-stack">
            <h2 id="partner-steps-title" className="es-kicker">
              <span className="es-brick" aria-hidden="true" />
              {v.steps.title}
            </h2>
            <Steps
              id="partner-steps"
              steps={steps}
              doneLabel={v.steps.done}
              render={(step, index, body, cls) => (
                <SheetOpen target={STEP_SHEET[steps[index].key]} className={cls}>
                  {body}
                </SheetOpen>
              )}
            />
          </section>

          {/* the newest client requests: answered from the Requests door */}
          <Card title={w.newest} icon="mail" more={{ href: `${base}/contacts`, label: w.allRequests }} id="partner-newest">
            {leads.length === 0 ? (
              <Empty icon="mail" title={w.noRequests} text={w.noRequestsText} />
            ) : (
              <div className="es-rows">
                {leads.map((l) => (
                  <Row
                    key={l.id}
                    href={`${base}/contacts#lead-${l.id}`}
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
          </Card>
        </div>

        {/* the doors' numbers, two by two */}
        <div className="es-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }} id="partner-stats">
          <Stat value={formatNumber(c.waiting)} label={w.waiting} hot={c.waiting > 0} href={`${base}/contacts`} />
          {space === 'supplier' ? (
            <Stat value={of(c.items, c.itemsMax)} label={w.items} href={`${base}/articles`} />
          ) : space === 'architect' ? (
            <Stat value={formatNumber(c.designs)} label={w.designs} href={`${base}/modeles`} />
          ) : (
            <Stat value={formatNumber(c.clients)} label={w.clients} href={`${base}/clients`} />
          )}
          <Stat value={of(c.photos, c.photosMax)} label={w.photos} href={`${base}/vitrine`} />
          <Stat
            value={state.pack?.daysLeft !== null && state.pack?.daysLeft !== undefined ? formatNumber(Math.max(0, state.pack.daysLeft)) : <Ai name="medal" size={30} />}
            label={state.pack?.daysLeft !== null && state.pack?.daysLeft !== undefined ? w.daysLeft : state.pack?.is_free ? w.free : w.noPack}
            href={`${base}/abonnement`}
          />
        </div>
      </div>

      {/* the latest news: the bell's «see all» lands here */}
      <Card title={t.space.notifications} icon="megaphone" className="mt-4" id="partner-news">
        {notifications.length === 0 ? (
          <p className="text-sm text-muted">{t.space.noNotifications}</p>
        ) : (
          <>
            <ul className="es-rows">
              {notifications.map((n) => (
                <li key={n.id} className={`es-row${n.read ? '' : ' is-unread'}`} style={{ gridTemplateColumns: '1fr auto' }}>
                  <NotificationLink id={n.id} href={n.href ?? base} locale={locale} read={n.read} className="min-w-0 text-sm leading-6">
                    {n.text} {n.ref && <span className="num">{ltr(n.ref)}</span>}
                  </NotificationLink>
                  <small className="es-words">{formatDate(n.at)}</small>
                </li>
              ))}
            </ul>
            {unread > 0 && (
              <form action={markMyNotificationsReadAction} className="mt-3">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="back" value={base} />
                <input type="hidden" name="space" value="company" />
                <button type="submit" className="es-btn es-btn-ghost es-btn-sm">
                  {t.space.markRead}
                </button>
              </form>
            )}
          </>
        )}
      </Card>

      <StepSheets locale={locale} t={t} state={state} governorates={governorates} back={base} />
    </>
  )
}
