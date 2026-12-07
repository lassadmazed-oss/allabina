import Link from 'next/link'
import RequestsHead from '@/components/partenaire/RequestsHead'
import { Card, Empty, Flash, Pill } from '@/components/ui'
import { getPartnerState } from '@/lib/esp-partenaire-queries'
import { ep } from '@/lib/i18n/esp-partenaire'
import { requireSupplier } from '@/lib/auth'
import { formatDate, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { getPartnerMissions } from '@/lib/mission-queries'
import { MISSION_TONE, isMissionStatus } from '@/lib/missions'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).missions.partnerTitle }
}

/** «المهام المسندة» في فضاء المعماري: مهامو هو برك. P4 (07/12/2026): تبويب «المهام المعمارية» في «طلبات الحرفاء» */
export default async function PartnerMissionsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const m = t.missions
  const session = await requireSupplier(locale)
  const portal = `/${locale}/fournisseur`
  const [missions, state] = await Promise.all([getPartnerMissions(session.supplierId), getPartnerState(session.supplierId, portal)])
  const d = ep(locale).req

  return (
    <>
      <RequestsHead base={portal} st={state} current="missions" counts={{ contacts: state.newContacts, missions: state.newMissions }} d={d} lede={d.missionsLede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      {missions.length === 0 ? (
        <Card>
          <Empty>{m.none}</Empty>
        </Card>
      ) : (
        <ul id="partner-missions" className="grid gap-3">
          {missions.map((x) => {
            const st = isMissionStatus(x.status) ? x.status : 'sent'
            return (
              <li key={x.id} className="rounded-xl border border-line bg-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="display text-lg font-bold text-brand">
                      <Link href={`/${locale}/fournisseur/missions/${x.ref}`} className="hover:underline">
                        <bdi>{x.title}</bdi>
                      </Link>{' '}
                      <span className="num text-xs font-normal text-muted">{ltr(x.ref)}</span>
                    </p>
                    <p className="mt-0.5 text-sm text-ink">{m.kinds[x.kind as keyof typeof m.kinds] ?? x.kind}</p>
                  </div>
                  <div className="text-end">
                    <Pill tone={MISSION_TONE[st]}>{m.partnerStatuses[st]}</Pill>
                    <p className="mt-1 text-xs text-muted">
                      {m.sentOn} <span className="num">{formatDate(x.created_at)}</span>
                    </p>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
