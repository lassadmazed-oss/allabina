import AmountWords from '@/components/AmountWords'
import { notFound } from 'next/navigation'
import { DoorHead, Flash } from '@/components/espaces/kit'
import { Sheet, SheetOpen } from '@/components/espaces/Sheet'
import { Pill, type Tone } from '@/components/ui'
import { declineRfqAction, requestRfqDetailsAction, submitQuoteAction } from '@/lib/actions/portal'
import { requireSupplier } from '@/lib/auth'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { isUuid, todayIso } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getAllUnits, getGovernorates } from '@/lib/queries'
import { getRfq, isRfqOpen, quoteTotal, type RfqResponseKind } from '@/lib/supplier-rfq'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).portal.rfqOne }
}

const QUOTE_TONE: Record<string, Tone> = { submitted: 'blue', accepted: 'green', declined: 'gray' }
const RESPONSE_TONE: Record<RfqResponseKind, Tone> = { pending: 'amber', quote: 'green', details: 'blue', alternative: 'gold', declined: 'red' }
const decimal = (n: number | undefined): string => (n === undefined ? '' : String(Number(n)).replace('.', ','))

// each answer in its own sheet (company space batch 2, manager 09/12/2026: the page fits one screen)
const OFFER = 'rfq-offer'
const DETAILS = 'rfq-details-sheet'
const DECLINE = 'rfq-decline'

/**
 * طلب سعر كما يراه المزوّد المستشار، مع الاختيارات الأربعة للردّ قبل الالتزام:
 * «نقدّم عرض» · «نطلب تفاصيل» · «نقترح بديل» · «نعتذر». متاح في الباكات الكلّ.
 * Compact (09/12/2026): the head row carries «make an offer»; the page shows what is asked (and my prices once sent);
 * every answer opens in a sheet, with the same fields, names and actions.
 */
export default async function SupplierRfqPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const n = t.nav
  const session = await requireSupplier(locale)
  if (!isUuid(id)) notFound()

  const [rfq, units, governorates] = await Promise.all([getRfq(session.supplierId, id), getAllUnits(), getGovernorates()])
  if (!rfq) notFound()
  const { request, items, quote, response, messages } = rfq
  const open = isRfqOpen(request.status)
  const editable = open && session.supplierStatus === 'active' && (!quote || quote.status === 'submitted')
  const unitName = (code: string) => {
    const u = units.find((x) => x.code === code)
    return u ? nameOf(locale, u) : code
  }
  const total = quote ? quoteTotal(items, quote.prices) : null
  const close = t.v4espaces.frame.close
  const offerLabel = quote ? t.portal.updateQuote : n.rfqResponses.quote

  return (
    <>
      <DoorHead
        id="rfq-head"
        title={`${t.portal.rfqOne} ${ltr(request.ref)}`}
        lead={
          <span className="cs-doc-lead">
            <Pill tone={open ? 'amber' : 'gray'}>{open ? t.portal.rfqStateOpen : t.portal.rfqStateClosed}</Pill>
            {/* with an offer sent, its state says it; the answer's own pill stays when it is an alternative or a refusal */}
            {(!quote || response.kind === 'alternative' || response.kind === 'declined') && <Pill tone={RESPONSE_TONE[response.kind]}>{n.rfqResponses[response.kind]}</Pill>}
            {quote && <Pill tone={QUOTE_TONE[quote.status] ?? 'gray'}>{(t.portal.quoteStatus as Record<string, string>)[quote.status] ?? quote.status}</Pill>}
            <span>
              {t.portal.deliveryTo}{' '}
              {request.governorate_code
                ? nameOf(
                    locale,
                    governorates.find((g) => g.code === request.governorate_code),
                  )
                : '—'}
            </span>
            {request.needed_by && (
              <span>
                {t.portal.neededBy} <span className="num">{formatDate(request.needed_by)}</span>
              </span>
            )}
            {request.lot && <span>{nameOf(locale, request.lot)}</span>}
          </span>
        }
      >
        {editable && (
          <SheetOpen target={OFFER} id="rfq-offer-open" className="es-btn es-btn-yellow es-btn-sm">
            {offerLabel}
          </SheetOpen>
        )}
      </DoorHead>
      <Flash ok={sp.ok} err={sp.err} t={t} />

      {!open && <p className="es-note">{t.portal.rfqClosed}</p>}
      {open && session.supplierStatus !== 'active' && <p className="es-note is-warn">{t.portal.needActive}</p>}
      {response.kind === 'declined' && response.note && (
        <p className="es-note">
          {n.rfqResponses.declined}: {response.note}
        </p>
      )}

      <div className="es-split">
        {/* ── what is asked; my prices once the offer is sent ── */}
        <section className="es-card" aria-labelledby="rfq-items-title">
          <div className="es-card-h">
            <h2 id="rfq-items-title">
              {t.purchases.items} <small className="num">({formatQuantity(items.length)})</small>
            </h2>
          </div>
          <ul id="rfq-items" className="cs-lines">
            {items.map((i) => {
              const price = quote?.prices.get(i.id)
              const alt = quote?.alternatives.get(i.id) ?? ''
              const amount = price !== undefined ? Math.round(i.quantity * price * 1000) / 1000 : undefined
              return (
                <li key={i.id}>
                  <p className="cs-line-name">
                    <b>{nameOf(locale, i.material)}</b> {i.material.ref && <small className="num">{ltr(i.material.ref)}</small>}
                  </p>
                  <div className="cs-line-what">
                    {/* «12 Heure × 45,500 DT» on one line, the price's words under it */}
                    <span className="cs-line-meta">
                      <span className="num font-semibold">{formatQuantity(i.quantity)}</span> {unitName(i.unit_code)}
                      {price !== undefined && (
                        <>
                          {' × '}
                          <span className="num" title={t.portal.unitPrice}>
                            {formatMoney(price, locale)}
                          </span>
                          <AmountWords amount={price} locale={locale} />
                        </>
                      )}
                      {alt && <span className="block font-semibold text-gold">{alt}</span>}
                    </span>
                  </div>
                  {amount !== undefined && (
                    <div className="cs-line-amount">
                      <span className="num">{formatMoney(amount, locale)}</span>
                      <AmountWords amount={amount} locale={locale} />
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
          {total && total.covered > 0 && (
            <p className="cs-lines-total">
              <span>{t.portal.quoteTotal}</span>
              <span id="quote-total" className="cs-line-amount">
                <span className="num">{formatMoney(total.total, locale)}</span>
                <AmountWords amount={total.total} locale={locale} />
              </span>
            </p>
          )}
          {quote && (
            <dl id="rfq-quote-terms" className="cs-mission-facts is-inline">
              <div>
                <dt>{n.supplyModeLabel}</dt>
                <dd>{n.rfqModes[quote.supply_mode]}</dd>
              </div>
              <div>
                <dt>{t.portal.deliveryDays}</dt>
                <dd className="num">{quote.delivery_days !== null ? formatQuantity(quote.delivery_days) : '—'}</dd>
              </div>
              <div>
                <dt>{t.portal.validUntil}</dt>
                <dd className="num">{formatDate(quote.valid_until)}</dd>
              </div>
              <div>
                <dt>{t.suppliers.paymentTerms}</dt>
                <dd>{quote.payment_terms ?? '—'}</dd>
              </div>
              {quote.note && (
                <div>
                  <dt>{t.portal.quoteNote}</dt>
                  <dd>{quote.note}</dd>
                </div>
              )}
            </dl>
          )}
        </section>

        <div className="es-stack">
          {/* ── the other answers: details, an alternative, declining ── */}
          {/* «your answer» and the exchange with the team in ONE fold: one line on a phone (its count), a card from 1024px;
              open right after a question (the action lands on #rfq-details) */}
          {(editable || messages.length > 0) && (
            <details id="rfq-actions" className="cs-fold is-wide-open scroll-mt-4" open={sp.ok === 'rfq_details_sent'}>
              <summary>
                <span>
                  {editable ? n.rfqChooseAction : n.rfqResponses.details}
                  {messages.length > 0 && <small className="num">({formatQuantity(messages.length)})</small>}
                </span>
              </summary>
              <div className="cs-fold-body">
                {editable && (
                  <>
                    <div className="cs-mission-acts is-flush">
                      <SheetOpen target={DETAILS} id="rfq-details-open" className="es-btn es-btn-line es-btn-sm">
                        {n.rfqResponses.details}
                      </SheetOpen>
                      <SheetOpen target={OFFER} id="rfq-alt-open" className="es-btn es-btn-line es-btn-sm">
                        {n.rfqResponses.alternative}
                      </SheetOpen>
                      <SheetOpen target={DECLINE} id="rfq-decline-open" className="es-btn es-btn-line es-btn-sm">
                        {n.rfqResponses.declined}
                      </SheetOpen>
                    </div>
                    <p className="es-words mt-2">{n.rfqAllPacksNote}</p>
                  </>
                )}
                {messages.length > 0 && (
                  <ul id="rfq-details" className="cs-mission-msgs cs-rfq-msgs scroll-mt-4">
                    {messages.map((msg) => (
                      <li key={msg.id} className={msg.sender_kind === 'team' ? 'is-team' : undefined}>
                        <span>
                          {msg.sender_kind === 'team' ? n.rfqTeamReply : n.rfqMyMessage} · <span className="num">{formatDate(msg.created_at)}</span>
                        </span>
                        <p dir="auto">{msg.body}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </details>
          )}
        </div>
      </div>

      {/* ── the answers, each in its sheet: the same fields, names and actions as before ── */}
      {editable && (
        <Sheet id={OFFER} title={t.portal.quoteTitle} kicker={`${t.portal.quoteHint} ${n.rfqAltHint}`} closeLabel={close} wide>
          <form id="rfq-offer-form" action={submitQuoteAction} className="es-form">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="request_id" value={id} />
            <ul className="cs-offer-lines">
              {items.map((i) => (
                <li key={i.id}>
                  <p>
                    <b>{nameOf(locale, i.material)}</b> {i.material.ref && <small className="num">{ltr(i.material.ref)}</small>}
                    <span className="cs-line-meta">
                      <span className="num font-semibold">{formatQuantity(i.quantity)}</span> {unitName(i.unit_code)}
                    </span>
                  </p>
                  <label className="es-field">
                    <span>{t.portal.unitPrice}</span>
                    <input
                      id={`price-${i.material.ref || i.id}`}
                      name={`price_${i.id}`}
                      inputMode="decimal"
                      dir="ltr"
                      aria-label={`${t.portal.unitPrice} — ${nameOf(locale, i.material)}`}
                      defaultValue={decimal(quote?.prices.get(i.id))}
                      className="es-input num"
                    />
                  </label>
                  <label className="es-field">
                    <span>{n.rfqAltLabel}</span>
                    <input name={`alt_${i.id}`} maxLength={300} defaultValue={quote?.alternatives.get(i.id) ?? ''} className="es-input" />
                  </label>
                </li>
              ))}
            </ul>
            <div className="es-form-row">
              <label className="es-field">
                <span>{n.supplyModeLabel}</span>
                <select id="q-supply-mode" name="supply_mode" defaultValue={quote?.supply_mode ?? 'supply_only'} className="es-input">
                  <option value="supply_only">{n.rfqModes.supply_only}</option>
                  <option value="supply_install">{n.rfqModes.supply_install}</option>
                </select>
              </label>
              <label className="es-field">
                <span>
                  {t.portal.deliveryDays} <small className="text-muted">({t.common.optional})</small>
                </span>
                <input id="q-days" name="delivery_days" type="number" min={0} max={365} dir="ltr" defaultValue={quote?.delivery_days ?? ''} className="es-input" />
              </label>
            </div>
            <div className="es-form-row">
              <label className="es-field">
                <span>
                  {t.portal.validUntil} <small className="text-muted">({t.common.optional})</small>
                </span>
                <input id="q-valid" name="valid_until" type="date" dir="ltr" min={todayIso()} defaultValue={quote?.valid_until ?? ''} className="es-input" />
              </label>
              <label className="es-field">
                <span>
                  {t.suppliers.paymentTerms} <small className="text-muted">({t.common.optional})</small>
                </span>
                <input id="q-terms" name="payment_terms" maxLength={300} defaultValue={quote?.payment_terms ?? ''} className="es-input" />
              </label>
            </div>
            <label className="es-field">
              <span>
                {t.portal.quoteNote} <small className="text-muted">({t.common.optional})</small>
              </span>
              <input id="q-note" name="note" maxLength={1000} defaultValue={quote?.note ?? ''} className="es-input" />
            </label>
            <div className="cs-mission-acts is-flush">
              <button type="submit" name="response_kind" value="quote" className="es-btn es-btn-yellow">
                {offerLabel}
              </button>
              <button type="submit" name="response_kind" value="alternative" className="es-btn es-btn-line">
                {n.rfqAltSubmit}
              </button>
            </div>
          </form>
        </Sheet>
      )}
      {editable && (
        <Sheet id={DETAILS} title={n.rfqResponses.details} kicker={n.rfqDetailsHint} closeLabel={close}>
          <form id="rfq-details-form" action={requestRfqDetailsAction} className="es-form">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="request_id" value={id} />
            <label className="es-field">
              <span>{n.rfqDetailsLabel}</span>
              <textarea name="body" required minLength={2} maxLength={1000} rows={3} className="es-input" />
            </label>
            <button type="submit" className="es-btn es-btn-ink es-btn-block">
              {n.rfqDetailsSubmit}
            </button>
          </form>
        </Sheet>
      )}
      {editable && (
        <Sheet id={DECLINE} title={n.rfqResponses.declined} kicker={n.rfqDeclineHint} closeLabel={close}>
          <form id="rfq-decline-form" action={declineRfqAction} className="es-form">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="request_id" value={id} />
            <label className="es-field">
              <span>{n.rfqDeclineLabel}</span>
              <input name="reason" required minLength={3} maxLength={1000} className="es-input" />
            </label>
            <button type="submit" className="es-btn es-btn-ink es-btn-block">
              {n.rfqDeclineSubmit}
            </button>
          </form>
        </Sheet>
      )}
    </>
  )
}
