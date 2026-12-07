import { notFound } from 'next/navigation'
import { DoorHead, Empty } from '@/components/espaces/kit'
import LeadCard from '@/components/espaces/partner/LeadCard'
import { requireSupplier } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { getPartnerLeads } from '@/components/espaces/server/leads'
import { getPartnerState } from '../../_lib/state'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).v4espaces.clients.title }
}

/**
 * Partner space, door 3 for a bank «My clients» (V4, the manager's answer of 07/12/2026: the accepted requests):
 * the financing requests marked «went ahead», with the bank's answer.
 */
export default async function BankClientsPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const c = t.v4espaces.clients
  const session = await requireSupplier(locale)
  const state = await getPartnerState(session.supplierId, session.supplierStatus)
  if (state.kind !== 'bank') notFound()
  const won = (await getPartnerLeads(session.supplierId, 'closed', 200)).filter((l) => l.status === 'won')

  return (
    <>
      <DoorHead kicker={t.v4espaces.partner.doors.clients} title={c.title} lead={c.lead} />
      {won.length === 0 ? (
        <Empty icon="handshake" title={c.empty} />
      ) : (
        <div className="es-grid-2" id="bank-clients">
          {won.map((l) => (
            <LeadCard key={l.id} lead={l} locale={locale} t={t} back={`/${locale}/fournisseur/clients`} />
          ))}
        </div>
      )}
    </>
  )
}
