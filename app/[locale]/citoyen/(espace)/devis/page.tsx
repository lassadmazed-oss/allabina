import RequestsBlock from '@/components/client/RequestsBlock'
import DevisView, { type DevisViewProps } from '@/components/espaces/client/DevisView'
import { requireCitizen } from '@/lib/auth'
import { convertTax, versionTotals } from '@/lib/calc'
import { getOffersByRequest } from '@/lib/client-offer-queries'
import { canRespond } from '@/lib/client-offers'
import { monthsOf, offerSections } from '@/lib/client-space-calc'
import { getClientOverview } from '@/lib/client-space'
import { loadVersion } from '@/lib/estimates'
import { ltr } from '@/lib/format'
import { todayIso } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { SCOPE_PARTS } from '@/lib/price-status'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).clientSpace.doors.devis }
}

/**
 * C2 «الديفي والعقد», order F (07/12/2026, owner's go: one screen = one job). The latest quote of «مطلبي» read simply
 * (`DevisView`): the final amount with its words, without tax and the tax, the duration, the big parts as bars; ONE
 * gold «نوافق» and a quiet «عندي ملاحظات» open the same sheets as the offer page (`OfferSheets`, same action, same
 * rule); a quiet link to the full quote. The contract under it. «مطالبي» (requests, notifications, simulations) moved
 * into a sheet from «⋯» (`?demandes=1`, read only when asked), with «مطلب جديد». Nothing a client can do changed.
 *
 * The quote = the last one sent for «مطلبي» (lib/client-space.ts `mainRequestOf`), by the session's own file.
 */
export default async function ClientDevisPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ demandes?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const d = t.clientSpace
  const session = await requireCitizen(locale)
  const base = `/${locale}/citoyen`

  const { request, project } = await getClientOverview(session.citizenId)
  const offer = request ? ((await getOffersByRequest(request.id))[0] ?? null) : null
  const loaded = offer ? await loadVersion(offer.version_id) : null

  const quote: DevisViewProps['quote'] =
    offer && loaded
      ? (() => {
          const vat = loaded.version.vat_rate
          const ht = offer.amount_ht
          const ttc = convertTax(ht, 'HT', 'TTC', vat)
          const partOf = new Map(loaded.lots.map((l) => [l.id, l.stage_part]))
          const rows = Object.entries(versionTotals(loaded.items, loaded.version).saleByLot).map(([lot, parts]) => ({ part: partOf.get(lot) ?? 'gros_oeuvre', amount: Number(parts.total ?? 0) }))
          return {
            sheets: {
              offer,
              requestId: offer.request_id,
              amountTtc: ttc,
              estimateRef: ltr(`${loaded.estimate.ref} · v${loaded.version.version_no}`),
              estimateTitle: loaded.estimate.title,
            },
            status: offer.status,
            ht,
            ttc,
            tax: Math.round((ttc - ht) * 1000) / 1000,
            months: monthsOf(offer.duration_days),
            answerable: canRespond(offer, loaded.version.status, todayIso()),
            page: `${base}/demandes/${offer.request_id}/offre/${offer.id}`,
            sections: offerSections(rows, SCOPE_PARTS, ttc),
          }
        })()
      : null

  // no quote yet: the request being studied (quiet: the team holds it), or a first request to send (gold)
  const empty: DevisViewProps['empty'] = quote
    ? null
    : request
      ? { text: d.noOffer, action: { label: ltr(request.ref), href: `${base}/demandes/${request.id}`, gold: false, id: 'devis-request' } }
      : { text: d.noRequestBody, action: { label: d.newRequest, href: `${base}/demandes/nouvelle`, gold: true, id: 'devis-new' } }

  return (
    <DevisView
      locale={locale}
      t={t}
      quote={quote}
      empty={empty}
      contract={project ? { ref: project.contractRef ?? project.ref, signedOn: project.contractSignedOn } : null}
      more={[
        { id: 'more-requests', href: `${base}/devis?demandes=1`, label: d.myRequests },
        { id: 'client-new-request', href: `${base}/demandes/nouvelle`, label: d.newRequest },
      ]}
      requests={sp.demandes ? <RequestsBlock citizenId={session.citizenId} userId={session.userId} locale={locale} t={t} /> : null}
    />
  )
}
