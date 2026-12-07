import AmountWords from '@/components/AmountWords'
import { notFound } from 'next/navigation'
import { Banner, Card, Field, Flash, PageHeader, Pill, btnDanger, btnGhost, btnPrimary, btnSmall, inputCls, tdCls, thCls, type Tone } from '@/components/ui'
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

/**
 * طلب سعر كما يراه المزوّد المستشار، مع الاختيارات الأربعة للردّ قبل الالتزام:
 * «نقدّم عرض» · «نطلب تفاصيل» · «نقترح بديل» · «نعتذر». متاح في الباكات الكلّ.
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

  return (
    <>
      <PageHeader
        title={`${t.portal.rfqOne} ${ltr(request.ref)}`}
        lede={`${t.portal.deliveryTo} ${request.governorate_code ? nameOf(locale, governorates.find((g) => g.code === request.governorate_code)) : '—'}${request.needed_by ? ` · ${t.portal.neededBy} ${formatDate(request.needed_by)}` : ''}`}
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Pill tone={open ? 'amber' : 'gray'}>{open ? t.portal.rfqStateOpen : t.portal.rfqStateClosed}</Pill>
        <Pill tone={RESPONSE_TONE[response.kind]}>{n.rfqResponses[response.kind]}</Pill>
        {quote && <Pill tone={QUOTE_TONE[quote.status] ?? 'gray'}>{(t.portal.quoteStatus as Record<string, string>)[quote.status] ?? quote.status}</Pill>}
        {request.lot && <span className="text-sm text-muted">{nameOf(locale, request.lot)}</span>}
      </div>

      {editable && (
        <div id="rfq-actions" className="mb-5 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface p-3">
          <span className="text-xs font-bold text-muted">{n.rfqChooseAction}:</span>
          <a href="#rfq-offer" className={`${btnPrimary} ${btnSmall}`}>
            {n.rfqResponses.quote}
          </a>
          <a href="#rfq-details" className={`${btnGhost} ${btnSmall}`}>
            {n.rfqResponses.details}
          </a>
          <a href="#rfq-offer" className={`${btnGhost} ${btnSmall}`}>
            {n.rfqResponses.alternative}
          </a>
          <a href="#rfq-decline" className={`${btnDanger} ${btnSmall}`}>
            {n.rfqResponses.declined}
          </a>
          <span className="ms-auto text-xs text-muted">{n.rfqAllPacksNote}</span>
        </div>
      )}

      {!open && (
        <div className="mb-4">
          <Banner tone="info">{t.portal.rfqClosed}</Banner>
        </div>
      )}
      {open && session.supplierStatus !== 'active' && (
        <div className="mb-4">
          <Banner tone="warn">{t.portal.needActive}</Banner>
        </div>
      )}
      {response.kind === 'declined' && response.note && (
        <div className="mb-4">
          <Banner tone="info">
            {n.rfqResponses.declined}: {response.note}
          </Banner>
        </div>
      )}

      <div className="grid gap-5">
        {/* ── 1 & 3. تقديم عرض أو اقتراح بديل ── */}
        <section id="rfq-offer" className="scroll-mt-4">
          <Card title={t.portal.quoteTitle} hint={editable ? `${t.portal.quoteHint} ${n.rfqAltHint}` : undefined}>
            <form action={submitQuoteAction} className="grid gap-4">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="request_id" value={id} />
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th className={`${thCls} w-full`}>{t.purchases.items}</th>
                      <th className="ui-th">{t.estimates.quantity}</th>
                      <th className="ui-th">{t.portal.unitPrice}</th>
                      <th className="ui-th">{n.rfqAltLabel}</th>
                      {!editable && <th className="ui-th">{t.portal.lineAmount}</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((i) => {
                      const price = quote?.prices.get(i.id)
                      const alt = quote?.alternatives.get(i.id) ?? ''
                      return (
                        <tr key={i.id}>
                          <td className={`${tdCls} min-w-44`}>
                            <span className="font-semibold">{nameOf(locale, i.material)}</span>
                            <span className="ms-2 text-xs text-faint">{ltr(i.material.ref)}</span>
                          </td>
                          <td className={`${tdCls} whitespace-nowrap`}>
                            <span className="num font-semibold">{formatQuantity(i.quantity)}</span> <span className="text-xs text-muted">{unitName(i.unit_code)}</span>
                          </td>
                          <td className="ui-td">
                            {editable ? (
                              <input
                                id={`price-${i.material.ref}`}
                                name={`price_${i.id}`}
                                inputMode="decimal"
                                dir="ltr"
                                aria-label={`${t.portal.unitPrice} — ${nameOf(locale, i.material)}`}
                                defaultValue={decimal(price)}
                                className={`${inputCls} w-28`}
                              />
                            ) : price !== undefined ? (
                              <span className="num">
                                {formatMoney(price, locale)}
                                <AmountWords amount={price} locale={locale} />
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="ui-td">
                            {editable ? (
                              <input
                                name={`alt_${i.id}`}
                                maxLength={300}
                                defaultValue={alt}
                                placeholder={n.rfqAltLabel}
                                className={`${inputCls} min-w-44`}
                              />
                            ) : alt ? (
                              <span className="text-xs font-semibold text-gold">{alt}</span>
                            ) : (
                              '—'
                            )}
                          </td>
                          {!editable && (
                            <td className={`${tdCls} num font-semibold`}>
                              {price !== undefined ? formatMoney(Math.round(i.quantity * price * 1000) / 1000, locale) : '—'}
                              {price !== undefined && <AmountWords amount={Math.round(i.quantity * price * 1000) / 1000} locale={locale} />}
                            </td>
                          )}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {total && total.covered > 0 && (
                <p className="text-sm">
                  {t.portal.quoteTotal}:{' '}
                  <span id="quote-total" className="num font-extrabold text-brand">
                    {formatMoney(total.total, locale)}
                    <AmountWords amount={total.total} locale={locale} />
                  </span>
                </p>
              )}

              {editable ? (
                <>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <Field label={n.supplyModeLabel}>
                      <select id="q-supply-mode" name="supply_mode" defaultValue={quote?.supply_mode ?? 'supply_only'} className="ui-input">
                        <option value="supply_only">{n.rfqModes.supply_only}</option>
                        <option value="supply_install">{n.rfqModes.supply_install}</option>
                      </select>
                    </Field>
                    <Field label={t.portal.deliveryDays} optional={t.common.optional}>
                      <input id="q-days" name="delivery_days" type="number" min={0} max={365} dir="ltr" defaultValue={quote?.delivery_days ?? ''} className="ui-input" />
                    </Field>
                    <Field label={t.portal.validUntil} optional={t.common.optional}>
                      <input id="q-valid" name="valid_until" type="date" dir="ltr" min={todayIso()} defaultValue={quote?.valid_until ?? ''} className="ui-input" />
                    </Field>
                    <Field label={t.suppliers.paymentTerms} optional={t.common.optional}>
                      <input id="q-terms" name="payment_terms" maxLength={300} defaultValue={quote?.payment_terms ?? ''} className="ui-input" />
                    </Field>
                    <div className="sm:col-span-2 lg:col-span-4">
                      <Field label={t.portal.quoteNote} optional={t.common.optional}>
                        <input id="q-note" name="note" maxLength={1000} defaultValue={quote?.note ?? ''} className="ui-input" />
                      </Field>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="submit" name="response_kind" value="quote" className={btnPrimary}>
                      {quote ? t.portal.updateQuote : n.rfqResponses.quote}
                    </button>
                    <button type="submit" name="response_kind" value="alternative" className={btnGhost}>
                      {n.rfqAltSubmit}
                    </button>
                  </div>
                </>
              ) : (
                quote && (
                  <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-4">
                    <div>
                      <dt className="text-xs text-muted">{n.supplyModeLabel}</dt>
                      <dd className="font-semibold">{n.rfqModes[quote.supply_mode]}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">{t.portal.deliveryDays}</dt>
                      <dd className="num font-semibold">{quote.delivery_days !== null ? formatQuantity(quote.delivery_days) : '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">{t.portal.validUntil}</dt>
                      <dd className="font-semibold">{formatDate(quote.valid_until)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">{t.suppliers.paymentTerms}</dt>
                      <dd className="font-semibold">{quote.payment_terms ?? '—'}</dd>
                    </div>
                    {quote.note && (
                      <div className="sm:col-span-4">
                        <dt className="text-xs text-muted">{t.portal.quoteNote}</dt>
                        <dd>{quote.note}</dd>
                      </div>
                    )}
                  </dl>
                )
              )}
            </form>
          </Card>
        </section>

        {/* ── 2. طلب تفاصيل وتواصل مع الفريق ── */}
        <section id="rfq-details" className="scroll-mt-4">
          <Card title={n.rfqResponses.details} hint={n.rfqDetailsHint}>
            {messages.length > 0 && (
              <ul className="mb-4 grid gap-2">
                {messages.map((msg) => (
                  <li key={msg.id} className={`rounded-xl border px-3.5 py-2.5 text-sm ${msg.sender_kind === 'team' ? 'border-[#f2d77e] bg-gold-soft/40' : 'border-line bg-surface-2'}`}>
                    <span className="block text-xs font-bold text-muted">
                      {msg.sender_kind === 'team' ? n.rfqTeamReply : t.portal.quoteTitle} · <span className="num font-normal">{formatDate(msg.created_at)}</span>
                    </span>
                    <p className="mt-1 whitespace-pre-wrap text-ink">{msg.body}</p>
                  </li>
                ))}
              </ul>
            )}
            {editable && (
              <form action={requestRfqDetailsAction} className="grid gap-3">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="request_id" value={id} />
                <Field label={n.rfqDetailsLabel}>
                  <textarea name="body" required minLength={2} maxLength={1000} rows={2} className="ui-input" />
                </Field>
                <div>
                  <button type="submit" className={btnGhost}>
                    {n.rfqDetailsSubmit}
                  </button>
                </div>
              </form>
            )}
          </Card>
        </section>

        {/* ── 4. الاعتذار عن الطلب ── */}
        {editable && (
          <section id="rfq-decline" className="scroll-mt-4">
            <Card title={n.rfqResponses.declined} hint={n.rfqDeclineHint}>
              <form action={declineRfqAction} className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="request_id" value={id} />
                <div className="min-w-60 flex-1">
                  <Field label={n.rfqDeclineLabel}>
                    <input name="reason" required minLength={3} maxLength={1000} className="ui-input" />
                  </Field>
                </div>
                <button type="submit" className={btnDanger}>
                  {n.rfqDeclineSubmit}
                </button>
              </form>
            </Card>
          </section>
        )}
      </div>
    </>
  )
}
