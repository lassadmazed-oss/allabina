import { DoorHead, Empty, Flash, TabLinks } from '@/components/espaces/kit'
import LeadCard from '@/components/espaces/partner/LeadCard'
import RequestsTabs from '@/components/espaces/partner/RequestsTabs'
import { markLeadsSeenAction } from '@/lib/actions/partners'
import { requireSupplier } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { countLeadTabs, getPartnerLeads, isLeadTab } from '@/components/espaces/server/leads'
import { getPartnerState } from '../../_lib/state'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).v4espaces.requests.title }
}

/**
 * Partner space, door 2 «Requests», clients tab (V4): requests from the company's page or an item of the catalogue,
 * the company's own only. Three tabs: to answer · answered · closed. The answer (price, delay, note) is sent inside
 * the platform; phone, WhatsApp and e-mail stay at hand (the request goes straight to the company, 04/12/2026).
 */
export default async function PartnerRequestsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ onglet?: string; ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const r = t.v4espaces.requests
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/contacts`
  const tab = isLeadTab(sp.onglet) ? sp.onglet : 'new'

  const [state, counts, leads] = await Promise.all([
    getPartnerState(session.supplierId, session.supplierStatus),
    countLeadTabs(session.supplierId),
    getPartnerLeads(session.supplierId, tab),
  ])
  const fresh = state.counts.leadsNew > 0

  return (
    <>
      <DoorHead kicker={t.v4espaces.partner.doors.requests} title={r.title} lead={state.kind === 'bank' ? r.leadBank : r.lead}>
        {fresh && (
          <form action={markLeadsSeenAction}>
            <input type="hidden" name="locale" value={locale} />
            <button type="submit" className="es-btn es-btn-line es-btn-sm">
              {r.seenAll}
            </button>
          </form>
        )}
      </DoorHead>
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <RequestsTabs locale={locale} t={t} kind={state.kind} on="clients" counts={{ clients: counts.new, rfq: state.counts.rfqAwaiting, missions: state.counts.missionsAwaiting }} />
      <TabLinks
        label={r.title}
        id="leads-tabs"
        tabs={(['new', 'replied', 'closed'] as const).map((k) => ({ href: k === 'new' ? page : `${page}?onglet=${k}`, label: r.sub[k], count: counts[k], hot: k === 'new' && counts.new > 0, on: tab === k }))}
      />
      {leads.length === 0 ? (
        <Empty icon="mail" title={r.empty[tab]} />
      ) : (
        <div id="leads" className="es-grid-2">
          {leads.map((l) => (
            <LeadCard key={l.id} lead={l} locale={locale} t={t} back={page} />
          ))}
        </div>
      )}
    </>
  )
}
