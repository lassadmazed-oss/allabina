import { DoorHead, Empty, Flash, Money, Pill, Row } from '@/components/espaces/kit'
import RequestsTabs from '@/components/espaces/partner/RequestsTabs'
import { requireSupplier } from '@/lib/auth'
import { arCount, formatDate, formatNumber, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { countLeadTabs } from '@/components/espaces/server/leads'
import { getPartnerState } from '../../_lib/state'
import { getGovernorates } from '@/lib/queries'
import { getRfqsFor, isRfqOpen } from '@/lib/supplier-rfq'
import { redirect } from 'next/navigation'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).portal.rfqTitle }
}

const QUOTE_TONE: Record<string, 'ink' | 'ok' | undefined> = { submitted: 'ink', accepted: 'ok' }

/**
 * Partner space, door 2 «Requests», team quotes tab (supplier only): every price request the team sent this supplier,
 * open or closed, with his quote and what became of it (§12.3, §2.3).
 */
export default async function SupplierRfqsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const r = t.v4espaces.requests
  const session = await requireSupplier(locale)
  const portal = `/${locale}/fournisseur`
  const base = `${portal}/demandes`

  const [state, leadTabs, rfqs, governorates] = await Promise.all([
    getPartnerState(session.supplierId, session.supplierStatus),
    countLeadTabs(session.supplierId),
    getRfqsFor(session.supplierId),
    getGovernorates(),
  ])
  // team price requests are a supplier's business only: the others land on their contacts (live P4, 07/12)
  if (state.kind !== 'supplier') redirect(`${portal}/contacts`)

  return (
    <>
      <DoorHead title={t.portal.rfqTitle} lead={r.rfqLead} />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <RequestsTabs locale={locale} t={t} kind={state.kind} on="rfq" counts={{ new: leadTabs.new, rfq: state.counts.rfqAwaiting, missions: 0 }} />
      {rfqs.length === 0 ? (
        <Empty icon="calculator" title={t.portal.rfqEmpty} />
      ) : (
        <div className="es-rows" id="rfqs">
          {rfqs.map((x) => {
            const open = isRfqOpen(x.status)
            const where = x.governorate_code ? nameOf(locale, governorates.find((g) => g.code === x.governorate_code)) : null
            return (
              <Row
                key={x.id}
                href={`${base}/${x.id}`}
                icon={open && !x.quote ? 'calculator' : 'addressbook'}
                title={<span className="num">{ltr(x.ref)}</span>}
                sub={[formatDate(x.submitted_at), where, x.needed_by ? `${r.neededBy} ${formatDate(x.needed_by)}` : null, `${formatNumber(x.items)} ${locale === 'fr' ? (x.items > 1 ? r.itemsMany : r.items) : arCount(x.items, r.items, r.itemsMany)}`].filter(Boolean).join(' · ')}
                end={
                  x.quote ? (
                    <>
                      <Pill tone={QUOTE_TONE[x.quote.status]}>{(t.portal.quoteStatus as Record<string, string>)[x.quote.status] ?? x.quote.status}</Pill>
                      <Money amount={x.quote.total} locale={locale} />
                    </>
                  ) : open ? (
                    <Pill tone="hot">{t.portal.answer}</Pill>
                  ) : (
                    <Pill>{t.portal.notAnswered}</Pill>
                  )
                }
              />
            )
          })}
        </div>
      )}
    </>
  )
}
