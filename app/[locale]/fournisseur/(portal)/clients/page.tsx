import { notFound } from 'next/navigation'
import { DoorHead } from '@/components/espaces/kit'
import LeadList from '@/components/espaces/partner/LeadList'
import { requireSupplier } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { getPartnerLeads } from '@/components/espaces/server/leads'
import { getPartnerState } from '../../_lib/state'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).v4espaces.clients.title }
}

/**
 * Partner space, door 3 for a bank «My clients» (V4, the manager's answer of 07/12/2026: the accepted requests).
 * Merged with the live statuses (new · seen · answered · declined, no «went ahead»): the financing requests the bank
 * answered with its offer, as rows; a row opens the request and the bank's answer in a sheet. (Owner's decision pending:
 * a real «went ahead» needs a live status the live database does not have.)
 */
export default async function BankClientsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ lead?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const c = t.v4espaces.clients
  const session = await requireSupplier(locale)
  const state = await getPartnerState(session.supplierId, session.supplierStatus)
  if (state.kind !== 'bank') notFound()
  const answered = await getPartnerLeads(session.supplierId, 'replied', 200)

  return (
    <>
      <DoorHead title={c.title} lead={c.lead} />
      <LeadList leads={answered} locale={locale} t={t} page={`/${locale}/fournisseur/clients`} open={sp.lead} empty={c.empty} id="bank-clients" />
    </>
  )
}
