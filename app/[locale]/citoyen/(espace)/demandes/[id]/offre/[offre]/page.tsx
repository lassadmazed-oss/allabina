import { notFound } from 'next/navigation'
import EstimateDocument from '@/components/EstimateDocument'
import PrintButton from '@/components/PrintButton'
import OfferView from '@/components/espaces/client/OfferView'
import { Flash } from '@/components/espaces/kit'
import { requireCitizen } from '@/lib/auth'
import { getOfferForCitizen } from '@/lib/client-offer-queries'
import { canRespond, offerExpired } from '@/lib/client-offers'
import { convertTax } from '@/lib/calc'
import { loadVersion } from '@/lib/estimates'
import { ltr } from '@/lib/format'
import { isUuid, todayIso } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { getItemExcludes } from '@/lib/metre-queries'
import { getAllUnits } from '@/lib/queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).v4espaces.offer.title }
}

/**
 * The client's quote (order F, owner's go 07/12/2026: "accept a quote: 3 pages → 1"). On top, `OfferView`: what it
 * costs, how long, the team's word, ONE gold «نوافق» and a quiet «عندي ملاحظات», each in its sheet on this page.
 * Under it, the full quote as it prints. The old addresses `?etape=accepter` · `?etape=remarques` (the C2 page's
 * buttons, e-mails) open the same sheet on arrival; nothing else changed in what the client can do.
 *
 * The offer is read by its id, its request's id and the session's own file together: another client's offer is
 * «not found».
 */
export default async function MyOfferPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string; offre: string }>
  searchParams: Promise<{ ok?: string; err?: string; etape?: string }>
}) {
  const { locale: rawLocale, id, offre } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const o = t.clientOffer
  const session = await requireCitizen(locale)
  if (!isUuid(id) || !isUuid(offre)) notFound()

  const offer = await getOfferForCitizen(offre, id, session.citizenId)
  if (!offer) notFound()
  const [loaded, units] = await Promise.all([loadVersion(offer.version_id), getAllUnits()])
  if (!loaded) notFound()

  const today = todayIso()
  const answerable = canRespond(offer, loaded.version.status, today)
  // the old screens' addresses open their sheet on arrival
  const step = answerable && (sp.etape === 'accepter' || sp.etape === 'remarques') ? sp.etape : null
  // زوز أسوام (سيف، 28/11/2026): المبلغ المحفوظ دون أداء، وبالأداء بنسبة أداء الإصدار
  const amountTtc = convertTax(offer.amount_ht, 'HT', 'TTC', loaded.version.vat_rate)

  // what is said under the amount when the offer does not wait for an answer
  const note =
    offer.status === 'accepted'
      ? { tone: 'is-ok', text: o.acceptedNote }
      : offer.status === 'declined'
        ? { tone: '', text: o.declinedNote }
        : offer.status === 'replaced'
          ? { tone: '', text: o.replacedNote }
          : offer.status === 'withdrawn'
            ? { tone: 'is-warn', text: o.withdrawnNote }
            : offerExpired(offer.valid_until, today)
              ? { tone: 'is-warn', text: o.expired }
              : !answerable
                ? { tone: 'is-warn', text: o.stale }
                : null

  return (
    <>
      <div className="no-print">
        <OfferView
          locale={locale}
          t={t}
          offer={offer}
          requestId={id}
          amountTtc={amountTtc}
          estimateRef={ltr(`${loaded.estimate.ref} · v${loaded.version.version_no}`)}
          estimateTitle={loaded.estimate.title}
          answerable={answerable}
          step={step}
          note={note}
          flash={<Flash ok={sp.ok} err={sp.err} t={t} />}
        />
      </div>

      {/* ── the full quote, as it prints ── */}
      <section className="mt-4" id="offer-document">
        <div className="es-sec-h no-print">
          <h2>{t.v4espaces.offer.full}</h2>
          <PrintButton label={o.print} className="es-btn es-btn-line es-btn-sm" />
        </div>
        <EstimateDocument loaded={loaded} units={units} locale={locale} t={t} audience="client" excludes={await getItemExcludes(loaded.items.map((i) => i.work_item_id), locale)} />
      </section>
    </>
  )
}
