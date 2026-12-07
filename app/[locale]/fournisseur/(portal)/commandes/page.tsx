import { notFound } from 'next/navigation'
import { OrderStatusPill } from '@/components/gestion'
import { DoorHead, Empty, Money, Row } from '@/components/espaces/kit'
import RequestsTabs from '@/components/espaces/partner/RequestsTabs'
import { requireSupplier } from '@/lib/auth'
import { formatDate, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { getOrdersFor } from '@/lib/supplier-rfq'
import { countLeadTabs } from '@/components/espaces/server/leads'
import { getPartnerState } from '../../_lib/state'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).portal.ordersTitle }
}

/** Partner space, door 2 «Requests», confirmed orders tab (supplier only): the orders sent to him — drafts stay inside (§2.3) */
export default async function SupplierOrdersPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const r = t.v4espaces.requests
  const session = await requireSupplier(locale)
  const [state, leadTabs, orders] = await Promise.all([getPartnerState(session.supplierId, session.supplierStatus), countLeadTabs(session.supplierId), getOrdersFor(session.supplierId)])
  if (state.kind !== 'supplier') notFound()

  return (
    <>
      <DoorHead kicker={t.v4espaces.partner.doors.requests} title={t.portal.ordersTitle} lead={r.ordersLead} />
      <RequestsTabs locale={locale} t={t} kind={state.kind} on="orders" counts={{ clients: leadTabs.new, rfq: state.counts.rfqAwaiting, missions: 0 }} />
      {orders.length === 0 ? (
        <Empty icon="toolbox" title={t.portal.ordersEmpty} />
      ) : (
        <div className="es-rows" id="orders">
          {orders.map((o) => (
            <Row
              key={o.id}
              href={`/${locale}/fournisseur/commandes/${o.id}`}
              icon="toolbox"
              title={<span className="num">{ltr(o.ref)}</span>}
              sub={[`${t.portal.sentOn} ${formatDate(o.sent_at)}`, o.expected_date ? `${t.portal.expectedOn} ${formatDate(o.expected_date)}` : null].filter(Boolean).join(' · ')}
              end={
                <>
                  <OrderStatusPill status={o.status} t={t} />
                  <Money amount={o.total_ttc} locale={locale} />
                </>
              }
            />
          ))}
        </div>
      )}
    </>
  )
}
