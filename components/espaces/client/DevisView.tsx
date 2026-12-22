import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import FaciliteRecap from '@/components/FaciliteRecap'
import { BandButton, MoreSheet, NextBand, type BandAction } from '@/components/espaces/HomeParts'
import { Sheet, SheetOpen } from '@/components/espaces/Sheet'
import { DoorHead } from '@/components/espaces/kit'
import { ACCEPT_SHEET, OfferSheets, REMARKS_SHEET, type OfferSheetsProps } from '@/components/espaces/client/OfferView'
import { ClientOfferPill } from '@/components/status'
import type { Section } from '@/lib/client-space-calc'
import type { FaciliteQuote } from '@/lib/facilite-quote'
import { formatDate, formatMoney, ltr } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import { fill } from '@/lib/lbina-text'

export const DEVIS_MORE = 'devis-more'
export const REQUESTS_SHEET = 'devis-requests'

export type DevisQuote = {
  /** for the two answer sheets (the same as on the offer page) */
  sheets: Omit<OfferSheetsProps, 'locale' | 't' | 'step'>
  status: string
  ht: number
  tax: number
  ttc: number
  months: number | null
  answerable: boolean
  /** the offer page: the full quote as it prints */
  page: string
  sections: readonly Section[]
  /** «ديفي في زوز أسوام» (22/12/2026): the same quote by instalments, when he asked for them */
  facilite?: FaciliteQuote | null
}

export type DevisViewProps = {
  locale: Locale
  t: Dict
  quote: DevisQuote | null
  /** no quote yet: one band (the request to look at, or a first request to send) */
  empty: { text: string; action: BandAction } | null
  /** `ttc`: the contract's amount with tax, shown with its words when known */
  contract: { ref: string; signedOn: string | null; ttc?: number | null } | null
  /** more than one project: which one this page shows (journey 09/12/2026) */
  picker?: React.ReactNode
  more: { href: string; label: string; id: string; count?: number }[]
  /** «مطالبي» (requests, notifications, simulations): rendered only when its sheet is asked for (`?demandes=1`) */
  requests: React.ReactNode | null
}

/**
 * «الديفي والعقد» (order F, 07/12/2026: one screen = one job): the latest quote read simply — the final amount first,
 * then without tax and the tax, all with their words, the duration, the big parts as bars — then ONE gold «نوافق» and
 * a quiet «عندي ملاحظات», each opening the same sheet as on the offer page (2 taps, no page load), and a quiet link to
 * the full quote. Under it, the contract. «مطالبي» (requests, notifications, simulations) and «مطلب جديد» are in «⋯».
 * Used by `/client/devis` and by the dev-only `/fournisseur/apercu/f?p=devis`.
 *
 * Compact (manager 10/12/2026, one screen at 375 and 1366): the duration and the full quote's link share one row; a
 * part that is the whole quote (100 %) says its name and share only — its bar, amount and words would repeat the total
 * above; a contract signed for the quote's own total says so in one quiet line instead of a second gold box.
 */
export default function DevisView({ locale, t, quote, empty, contract, more, requests, picker }: DevisViewProps) {
  const d = t.clientSpace
  const o = t.clientOffer
  const v = t.v4espaces
  const f = v.frame
  const offer = quote?.sheets.offer
  // the contract's amount is the quote's own total (to the millime)
  const sameAsQuote = quote != null && contract?.ttc != null && Math.round(contract.ttc * 1000) === Math.round(quote.ttc * 1000)
  return (
    <>
      <DoorHead
        title={d.doors.devis}
        lead={
          offer ? (
            <span className="num">
              {ltr(offer.ref)} · {formatDate(offer.sent_at)}
            </span>
          ) : undefined
        }
      >
        {quote && <ClientOfferPill status={quote.status} t={t} client />}
        <SheetOpen target={DEVIS_MORE} className="es-btn es-btn-line es-btn-sm" label={f.more}>
          ⋯
        </SheetOpen>
      </DoorHead>
      {picker}

      {quote ? (
        <div className="grid gap-[10px]">
          {/* ── what it costs: the final amount first, then its two parts; then the one answer ── */}
          <section id="client-offer" className="es-card grid gap-[10px]">
            <div className="es-total">
              <small className="es-words">{d.totalTtc}</small>
              <p id="client-offer-ttc" className="es-price num text-[1.45rem]">
                {formatMoney(quote.ttc, locale)}
              </p>
              <AmountWords amount={quote.ttc} locale={locale} label className="es-words" />
            </div>
            <dl className="grid grid-cols-2 gap-[10px]">
              <div>
                <dt className="es-words">{d.totalHt}</dt>
                <dd id="client-offer-ht" className="es-price num">
                  {formatMoney(quote.ht, locale)}
                </dd>
                <dd>
                  <AmountWords amount={quote.ht} locale={locale} className="es-words" />
                </dd>
              </div>
              <div>
                <dt className="es-words">{d.vat}</dt>
                <dd id="client-offer-vat" className="es-price num">
                  {formatMoney(quote.tax, locale)}
                </dd>
                <dd>
                  <AmountWords amount={quote.tax} locale={locale} className="es-words" />
                </dd>
              </div>
            </dl>
            <div className="cx-dv-row">
              {quote.months !== null && <p className="text-sm font-semibold">{fill(d.months, { n: quote.months })}</p>}
              <p className="es-quiet-line">
                <Link id="client-offer-full" href={quote.page}>
                  {v.offer.full}
                </Link>
              </p>
            </div>
            {quote.answerable && (
              <div className="flex flex-wrap items-center gap-2">
                <SheetOpen id="client-offer-accept" target={ACCEPT_SHEET} className="es-btn es-btn-yellow">
                  {v.offer.accept}
                </SheetOpen>
                <SheetOpen id="client-offer-change" target={REMARKS_SHEET} className="es-btn es-btn-line">
                  {o.remarks}
                </SheetOpen>
              </div>
            )}
          </section>

          {/* ── the second price: by instalments ── */}
          {quote.facilite && <FaciliteRecap id="client-offer-facilite" plan={quote.facilite.plan} rest={quote.facilite.rest} locale={locale} />}

          {/* ── the big parts: a bar for each one's share ── */}
          {quote.sections.length > 0 && (
            <section className="es-card">
              <div className="es-sec-h">
                <h2>{d.sections}</h2>
              </div>
              <ul id="client-offer-sections" className="es-parts">
                {quote.sections.map((s) => (
                  <li key={s.part} data-part={s.part}>
                    <span className="es-parts-row">
                      <b>{(d.parts as Record<string, string>)[s.part] ?? s.part}</b>
                      <span className="num es-words">{ltr(`${s.share}%`)}</span>
                    </span>
                    {/* the whole quote in one part: its bar, amount and words are the total above */}
                    {quote.sections.length > 1 && (
                      <>
                        <span className="es-bar" aria-hidden="true">
                          <i style={{ width: `${s.share}%` }} />
                        </span>
                        <span className="es-price num">{formatMoney(s.amount, locale)}</span>
                        <AmountWords amount={s.amount} locale={locale} className="es-words" />
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      ) : empty ? (
        <NextBand id="devis-next" kicker={v.home.next} text={empty.text} action={<BandButton action={empty.action} />} />
      ) : null}

      {contract && (
        <section className="es-card mt-[10px]">
          {/* signed for the quote's own total: said in one line, not a second gold box */}
          {sameAsQuote && (
            <p id="client-contract-same" className="es-words mb-[6px]">
              {t.v4espaces.cx.home.contract} · {v.offer.sameAmount}
            </p>
          )}
          {contract.ttc != null && !sameAsQuote && (
            <div className="es-total mb-[10px]" id="client-contract-ttc">
              <small className="es-words">{t.v4espaces.cx.home.contract}</small>
              <p className="es-price num text-[1.3rem]">
                {formatMoney(contract.ttc, locale)} <small className="es-words">{t.v4espaces.cx.home.withTax}</small>
              </p>
              <AmountWords amount={contract.ttc} locale={locale} label className="es-words" />
            </div>
          )}
          <dl id="client-contract" className="grid grid-cols-2 gap-[10px] text-sm">
            <div>
              <dt className="es-words">{d.contractRef}</dt>
              <dd className="num font-semibold">{ltr(contract.ref)}</dd>
            </div>
            <div>
              <dt className="es-words">{d.contractDate}</dt>
              <dd className="font-semibold">{contract.signedOn ? formatDate(contract.signedOn) : d.contractNone}</dd>
            </div>
          </dl>
        </section>
      )}

      {quote?.answerable && <OfferSheets locale={locale} t={t} step={null} {...quote.sheets} />}
      <MoreSheet id={DEVIS_MORE} t={t} rows={more} />
      {requests && (
        <Sheet id={REQUESTS_SHEET} param="demandes" title={d.myRequests} closeLabel={f.close} wide tall>
          {requests}
        </Sheet>
      )}
    </>
  )
}
