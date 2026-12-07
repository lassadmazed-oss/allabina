import { notFound } from 'next/navigation'
import { DoorHead, Empty, Flash, Pill, Row } from '@/components/espaces/kit'
import RequestsTabs from '@/components/espaces/partner/RequestsTabs'
import { requireSupplier } from '@/lib/auth'
import { formatDate, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { getPartnerMissions } from '@/lib/mission-queries'
import { MISSION_TONE, isMissionStatus } from '@/lib/missions'
import { countLeadTabs } from '@/components/espaces/server/leads'
import { getPartnerState } from '../../_lib/state'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).missions.partnerTitle }
}

/** the shared mission colours, in the kit's tones */
const TONE = { gold: 'hot', amber: 'hot', blue: 'ink', green: 'ok', red: 'bad', gray: undefined } as const

/** Partner space, door 2 «Requests», missions tab (architects): the missions the team gave him, his own only */
export default async function PartnerMissionsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const m = t.missions
  const session = await requireSupplier(locale)
  const [state, leadTabs, missions] = await Promise.all([getPartnerState(session.supplierId, session.supplierStatus), countLeadTabs(session.supplierId), getPartnerMissions(session.supplierId)])
  if (state.kind !== 'architect') notFound()

  return (
    <>
      <DoorHead kicker={t.v4espaces.partner.doors.requests} title={m.partnerTitle} lead={t.v4espaces.requests.missionsLead} />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <RequestsTabs locale={locale} t={t} kind={state.kind} on="missions" counts={{ clients: leadTabs.new, rfq: 0, missions: state.counts.missionsAwaiting }} />
      {missions.length === 0 ? (
        <Empty icon="compass" title={m.none} />
      ) : (
        <div id="partner-missions" className="es-rows">
          {missions.map((x) => {
            const st = isMissionStatus(x.status) ? x.status : 'sent'
            return (
              <Row
                key={x.id}
                href={`/${locale}/fournisseur/missions/${x.ref}`}
                icon="blueprint"
                title={<bdi>{x.title}</bdi>}
                sub={
                  <>
                    {m.kinds[x.kind as keyof typeof m.kinds] ?? x.kind} · <span className="num">{ltr(x.ref)}</span> · {m.sentOn} {formatDate(x.created_at)}
                  </>
                }
                end={<Pill tone={TONE[MISSION_TONE[st]]}>{m.partnerStatuses[st]}</Pill>}
              />
            )
          })}
        </div>
      )}
    </>
  )
}
