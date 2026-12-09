import AmountWords from '@/components/AmountWords'
import OfferDuration from '@/components/OfferDuration'
import { Sheet, SheetOpen } from '@/components/espaces/Sheet'
import { DoorHead } from '@/components/espaces/kit'
import { ClientOfferPill } from '@/components/status'
import { respondClientOfferAction } from '@/lib/actions/client-offers'
import type { OfferRow } from '@/lib/client-offer-queries'
import { OFFER_NOTE_MIN, OFFER_TEXT_MAX } from '@/lib/client-offers'
import { formatDate, formatMoney, ltr } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'

export const ACCEPT_SHEET = 'offer-accept-sheet'
export const REMARKS_SHEET = 'offer-remarks-sheet'

export type OfferViewProps = {
  locale: Locale
  t: Dict
  offer: Pick<OfferRow, 'id' | 'ref' | 'status' | 'amount_ht' | 'valid_until' | 'duration_days' | 'advance_percent' | 'message' | 'sent_at' | 'responded_at' | 'response_note'>
  requestId: string
  amountTtc: number
  estimateRef: string
  estimateTitle: string
  answerable: boolean
  /** the old screens' addresses (`?etape=accepter|remarques`): their sheet opens on arrival */
  step: 'accepter' | 'remarques' | null
  /** what is said under the amount when the offer does not wait for an answer (`is-ok`, `is-warn` or plain) */
  note: { tone: string; text: string } | null
  /** the toast of a saved answer (`Flash`), under the head */
  flash?: React.ReactNode
}

/**
 * The client's quote, the part above the full document (order F, owner's go 07/12/2026: "accept a quote: 3 pages →
 * 1"): what it costs (both amounts with their words), how long, the team's word, then ONE gold «نوافق» and a quiet
 * «عندي ملاحظات», each opening its sheet on the same page — the summary of what is accepted and the confirm button,
 * or the note. Used by `/citoyen/demandes/[id]/offre/[offre]` and by the dev-only `/fournisseur/apercu/f?p=offer`.
 */
export default function OfferView({ locale, t, offer, requestId, amountTtc, estimateRef, estimateTitle, answerable, step, note, flash }: OfferViewProps) {
  const o = t.clientOffer
  const v = t.v4espaces
  return (
    <>
      <DoorHead title={v.offer.title} lead={<span className="num">{ltr(offer.ref)}</span>}>
        <ClientOfferPill status={offer.status} t={t} client />
      </DoorHead>
      {flash}

      {/* ── what it costs, how long, then the one answer ── */}
      <section id="offer-summary" className="es-card grid gap-[10px]">
        <div className="grid grid-cols-2 gap-[10px]">
          <div>
            <small className="es-words">{o.amount}</small>
            <p id="offer-amount" className="es-price num text-[1.3rem]">
              {formatMoney(offer.amount_ht, locale)}
            </p>
            {/* «أيّ رقم، تحت منه … بلسان القلم» (21/11/2026) */}
            <AmountWords amount={offer.amount_ht} locale={locale} className="es-words" />
          </div>
          <div>
            <small className="es-words">{o.amountTTC}</small>
            <p id="offer-amount-ttc" className="es-price num text-[1.3rem]">
              {formatMoney(amountTtc, locale)}
            </p>
            <AmountWords amount={amountTtc} locale={locale} className="es-words" />
          </div>
        </div>
        {/* «مدّة الإنجاز» (29/11/2026): بالأيّام، تبدا بعد إمضاء العقد ووصول التسبقة */}
        {offer.duration_days !== null && <OfferDuration id="offer-duration" days={offer.duration_days} advance={offer.advance_percent} t={t} />}
        {(offer.valid_until || offer.responded_at) && (
          <p className="es-words">
            {offer.valid_until && (
              <>
                {o.validUntil} {formatDate(offer.valid_until)}
              </>
            )}
            {offer.valid_until && offer.responded_at && ' · '}
            {offer.responded_at && (
              <>
                {o.answeredOn} {formatDate(offer.responded_at)}
              </>
            )}
          </p>
        )}
        {offer.message && (
          <div className="es-note" id="offer-message">
            <b className="text-xs">{o.teamMessage}</b>
            <span>{offer.message}</span>
          </div>
        )}
        {note && (
          <p id="offer-note" className={`es-note ${note.tone}`}>
            {note.text}
          </p>
        )}
        {offer.response_note && (
          <div className="es-note" id="offer-response">
            <b className="text-xs">{o.remarksField}</b>
            <span>{offer.response_note}</span>
          </div>
        )}
        {/* while the offer waits: the detail under it is folded, so say it can be opened (manager 10/12/2026) */}
        {answerable && (
          <p id="offer-hint" className="es-words">
            {v.offer.detailHint}
          </p>
        )}
        {answerable && (
          <div className="flex flex-wrap gap-2">
            <SheetOpen id="offer-accept" target={ACCEPT_SHEET} className="es-btn es-btn-yellow">
              {v.offer.accept}
            </SheetOpen>
            <SheetOpen id="offer-remarks" target={REMARKS_SHEET} className="es-btn es-btn-line">
              {o.remarks}
            </SheetOpen>
          </div>
        )}
      </section>

      {answerable && <OfferSheets locale={locale} t={t} offer={offer} requestId={requestId} amountTtc={amountTtc} estimateRef={estimateRef} estimateTitle={estimateTitle} step={step} />}
    </>
  )
}

export type OfferSheetsProps = Pick<OfferViewProps, 'locale' | 't' | 'offer' | 'requestId' | 'amountTtc' | 'estimateRef' | 'estimateTitle' | 'step'>

/**
 * The two answers to a quote, each in its sheet: accept (what is accepted, then the button) and remarks (the note).
 * Opened by `<SheetOpen target={ACCEPT_SHEET | REMARKS_SHEET}>` on the offer page and on «الديفي والعقد»; the old
 * addresses `?etape=accepter|remarques` open them on arrival. Render only when the offer is answerable (`canRespond`).
 */
export function OfferSheets({ locale, t, offer, requestId, amountTtc, estimateRef, estimateTitle, step }: OfferSheetsProps) {
  const o = t.clientOffer
  const v = t.v4espaces
  return (
    <>
      {/* ── the accept sheet: what is accepted, then the button ── */}
      <Sheet id={ACCEPT_SHEET} param={step === 'accepter' ? 'etape' : undefined} title={o.acceptTitle} closeLabel={v.frame.close}>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <div>
            <dt className="es-words">{o.title}</dt>
            <dd className="num font-semibold">{ltr(offer.ref)}</dd>
          </div>
          <div>
            <dt className="es-words">{o.estimate}</dt>
            <dd className="num font-semibold">{estimateRef}</dd>
          </div>
          <div className="col-span-2">
            <dd className="font-semibold">{estimateTitle}</dd>
          </div>
          <div>
            <dt className="es-words">{o.amount}</dt>
            <dd className="es-price num">{formatMoney(offer.amount_ht, locale)}</dd>
            <dd>
              <AmountWords amount={offer.amount_ht} locale={locale} className="es-words" />
            </dd>
          </div>
          <div>
            <dt className="es-words">{o.amountTTC}</dt>
            <dd className="es-price num">{formatMoney(amountTtc, locale)}</dd>
            <dd>
              <AmountWords amount={amountTtc} locale={locale} className="es-words" />
            </dd>
          </div>
          <div>
            <dt className="es-words">{o.sentOn}</dt>
            <dd className="font-semibold">{formatDate(offer.sent_at)}</dd>
          </div>
          {offer.valid_until && (
            <div>
              <dt className="es-words">{o.validUntil}</dt>
              <dd className="font-semibold">{formatDate(offer.valid_until)}</dd>
            </div>
          )}
          {offer.duration_days !== null && (
            <div className="col-span-2">
              <OfferDuration id="offer-accept-duration" days={offer.duration_days} advance={offer.advance_percent} t={t} />
            </div>
          )}
        </dl>
        <p className="es-note mt-3">{o.acceptAfter}</p>
        <p className="es-words">{t.estimates.documentNote}</p>
        <form action={respondClientOfferAction} className="mt-3">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="offer_id" value={offer.id} />
          <input type="hidden" name="request_id" value={requestId} />
          <input type="hidden" name="decision" value="accept" />
          <button id="offer-accept-confirm" type="submit" className="es-btn es-btn-yellow es-btn-block">
            {o.acceptConfirm}
          </button>
        </form>
      </Sheet>

      {/* ── the remarks sheet ── */}
      <Sheet id={REMARKS_SHEET} param={step === 'remarques' ? 'etape' : undefined} title={o.remarksTitle} closeLabel={v.frame.close}>
        <form action={respondClientOfferAction} className="grid gap-3">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="offer_id" value={offer.id} />
          <input type="hidden" name="request_id" value={requestId} />
          <input type="hidden" name="decision" value="decline" />
          <label htmlFor="offer-note-field" className="es-words">
            {o.remarksField}
          </label>
          <textarea id="offer-note-field" name="note" rows={4} required minLength={OFFER_NOTE_MIN} maxLength={OFFER_TEXT_MAX} className="ui-input" />
          <button id="offer-remarks-send" type="submit" className="es-btn es-btn-ink es-btn-block">
            {o.remarksSend}
          </button>
        </form>
      </Sheet>
    </>
  )
}
