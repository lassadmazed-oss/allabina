import { DoorHead, Flash } from '@/components/espaces/kit'
import LeadList from '@/components/espaces/partner/LeadList'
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
 * Partner space, door 2 «Requests», clients' requests (V4, compact): from the company's page or an item of the
 * catalogue, the company's own only, by state (to answer · answered · closed) in the door's one row of tabs. Rows; a
 * row opens the request in a sheet, where the answer (price, delay, note) is sent inside the platform and phone,
 * WhatsApp and e-mail stay at hand (the request goes straight to the company, 04/12/2026).
 */
export default async function PartnerRequestsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ onglet?: string; lead?: string; ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const r = t.v4espaces.requests
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/contacts`
  const tab = isLeadTab(sp.onglet) ? sp.onglet : 'new'
  const here = tab === 'new' ? page : `${page}?onglet=${tab}`

  const [state, counts, leads] = await Promise.all([
    getPartnerState(session.supplierId, session.supplierStatus),
    countLeadTabs(session.supplierId),
    getPartnerLeads(session.supplierId, tab),
  ])
  const fresh = state.counts.leadsNew > 0

  return (
    <>
      <DoorHead title={r.title} lead={state.kind === 'bank' ? r.leadBank : r.lead}>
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
      <RequestsTabs locale={locale} t={t} kind={state.kind} on={tab} counts={{ new: counts.new, replied: counts.replied, closed: counts.closed, rfq: state.counts.rfqAwaiting, missions: state.counts.missionsAwaiting }} />
      <LeadList leads={leads} locale={locale} t={t} page={here} open={sp.lead} empty={r.empty[tab]} id="leads" />
    </>
  )
}
