import Link from 'next/link'
import RequestsBlock from '@/components/client/RequestsBlock'
import DevisView, { type DevisViewProps } from '@/components/espaces/client/DevisView'
import { journeyWords } from '@/components/espaces/client/ProjectsHome'
import { getProjectCards } from '@/components/espaces/client/projects'
import { requireCitizen } from '@/lib/auth'
import { convertTax, versionTotals } from '@/lib/calc'
import { getOffersForClient } from '@/lib/client-offer-queries'
import { canRespond } from '@/lib/client-offers'
import { monthsOf, offerSections } from '@/lib/client-space-calc'
import { loadVersion } from '@/lib/estimates'
import { faciliteQuote } from '@/lib/facilite-quote'
import { chosenFacilite } from '@/lib/facilite-request'
import { ltr } from '@/lib/format'
import { todayIso } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { SCOPE_PARTS } from '@/lib/price-status'
import { workLabel } from '@/lib/work-kinds'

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
export default async function ClientDevisPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ demandes?: string; demande?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const d = t.clientSpace
  const session = await requireCitizen(locale)
  const base = `/${locale}/client`

  // every project of HIS (journey 09/12/2026): the one asked (?demande=, his own only), else the one with a project file,
  // else the newest — the same story as «مشروعي»: its contract, its offer, its next step
  const cards = await getProjectCards(session.citizenId)
  const request = cards.find((c) => c.id === sp.demande) ?? cards.find((c) => c.projectId) ?? cards[0] ?? null
  const offer = request ? ((await getOffersForClient(request.id))[0] ?? null) : null
  const [loaded, chosen] = offer ? await Promise.all([loadVersion(offer.version_id), chosenFacilite({ request: offer.request_id })]) : [null, null]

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
            facilite: faciliteQuote(loaded, chosen),
          }
        })()
      : null

  // no quote: a signed contract says it all (no «the offer comes…»); a request on its way says ITS next step; no request
  // yet: the public wizard, from its start (the same questions everywhere)
  const newProject = `/${locale}/commencer?nouveau=1`
  const empty: DevisViewProps['empty'] =
    quote || request?.contract
      ? null
      : request
        ? { text: journeyWords(request.journey, request.missing, t).next, action: { label: ltr(request.ref), href: `${base}/demandes/${request.id}`, gold: false, id: 'devis-request' } }
        : { text: d.noRequestBody, action: { label: d.newRequest, href: newProject, gold: true, id: 'devis-new' } }

  return (
    <DevisView
      locale={locale}
      t={t}
      quote={quote}
      empty={empty}
      contract={request?.contract ? { ref: request.contract.ref, signedOn: request.contract.signedOn, ttc: request.contract.ttc } : null}
      picker={
        cards.length > 1 ? (
          <nav className="cx-pickrow" id="devis-pick" aria-label={t.v4espaces.cx.home.titleMany}>
            {cards.map((c) => (
              <Link key={c.id} href={`${base}/devis?demande=${c.id}`} aria-current={c.id === request?.id ? 'page' : undefined} className="cx-pickchip">
                {workLabel(c, t)} <span className="num">{ltr(c.ref)}</span>
              </Link>
            ))}
          </nav>
        ) : null
      }
      more={[
        { id: 'more-requests', href: `${base}/devis?demandes=1`, label: d.myRequests },
        { id: 'client-new-request', href: newProject, label: d.newRequest },
      ]}
      requests={sp.demandes ? <RequestsBlock citizenId={session.citizenId} userId={session.userId} locale={locale} t={t} /> : null}
    />
  )
}
