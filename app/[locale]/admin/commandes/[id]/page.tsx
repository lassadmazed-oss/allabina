import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { OrderStatusPill, ProjectDocuments } from '@/components/gestion'
import { Card, Empty, Field, Flash, PageHeader, Pill, btnDanger, btnGhost, btnGold, btnPrimary, btnSmall, inputCls, tdCls, thCls } from '@/components/ui'
import { cancelPaymentAction, recordInvoiceAction, recordPaymentAction } from '@/lib/actions/expenses'
import { moveOrderAction, recordDeliveryAction, saveOrderAction, saveOrderItemAction } from '@/lib/actions/purchases'
import { requireStaff } from '@/lib/auth'
import { PAYMENT_METHODS, threeWay } from '@/lib/budget'
import { orderLineAmount } from '@/lib/calc'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { isUuid, todayIso } from '@/lib/form'
import { getProjectDocuments } from '@/lib/gestion'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { loadOrder } from '@/lib/orders'
import { getAllUnits } from '@/lib/queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).purchases.title }
}

const decimal = (n: number): string => String(n).replace('.', ',')

/**
 * طلبية (§8.2 — من 5 إلى 8): سطورها، استلاماتها، فواتيرها ودفوعاتها،
 * ومقارنة الكمّيات المطلوبة والمستلَمة والمفوترة (§8.3).
 */
export default async function PurchaseOrderPage({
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
  const session = await requireStaff(locale, 'purchases.read')
  const has = (p: string) => session.permissions.has(p)
  if (!isUuid(id)) notFound()
  const here = `/${locale}/admin/commandes/${id}`

  const [loaded, units, docs] = await Promise.all([loadOrder(id), getAllUnits(), getProjectDocuments({ order_id: id })])
  if (!loaded) notFound()
  const { order, supplier, project, request, items, deliveries, invoices, totals } = loaded

  const status = order.status
  // كلّ عملية صلاحية وحدها (24/11/2026): من يحرّر الطلبية ليس بالضرورة من يستلم السلعة ولا من يسجّل فاتورتها
  const canOrder = has('purchases.order')
  const canReceive = has('purchases.receive')
  const canInvoice = has('expenses.invoice')
  const canPay = has('expenses.pay')
  const canCancelMoney = has('expenses.cancel')
  const draft = canOrder && status === 'draft'
  const awaiting = status === 'sent' || status === 'partially_received'
  const invoiceable = status !== 'draft' && status !== 'cancelled'

  const unitName = (code: string) => {
    const u = units.find((x) => x.code === code)
    return u ? nameOf(locale, u) : code
  }
  const Hidden = () => (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="order_id" value={id} />
    </>
  )
  const Move = ({ to, label, cls, title }: { to: string; label: string; cls: string; title?: string }) => (
    <form action={moveOrderAction} title={title}>
      <Hidden />
      <input type="hidden" name="to" value={to} />
      <button type="submit" className={cls}>
        {label}
      </button>
    </form>
  )

  return (
    <>
      <PageHeader
        title={`${t.purchases.order} ${ltr(order.ref)}`}
        lede={`${supplier.company_name} · ${project.name}`}
        action={
          <div className="flex flex-wrap gap-2">
            <Link href={`${here}/imprimer`} className={btnGold}>
              {t.purchases.print}
            </Link>
            {request && (
              <Link href={`/${locale}/admin/achats/${request.id}`} className={btnGhost}>
                {ltr(request.ref)}
              </Link>
            )}
          </div>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <OrderStatusPill status={status} t={t} />
        <span className="text-xs text-muted">
          {order.creator?.full_name ?? '—'} · {formatDate(order.created_at)}
        </span>
        {order.expected_date && (
          <span className="text-xs text-muted">
            {t.purchases.expectedDate}: {formatDate(order.expected_date)}
          </span>
        )}
        <div className="ms-auto flex flex-wrap gap-2">
          {draft && <Move to="sent" label={t.purchases.send} cls={btnPrimary} title={t.purchases.sendHint} />}
          {canOrder && (status === 'draft' || status === 'sent') && deliveries.length === 0 && invoices.length === 0 && (
            <Move to="cancelled" label={t.purchases.cancelOrder} cls={btnDanger} />
          )}
        </div>
      </div>

      {/* ── السطور: المطلوب، المستلَم، المفوتَر ── */}
      <Card title={t.purchases.orderLines} hint={draft ? t.purchases.sendHint : undefined}>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th className={thCls}>{t.estimates.material}</th>
                <th className={thCls}>{t.purchases.ordered}</th>
                <th className={thCls}>{t.estimates.unitPrice}</th>
                <th className={thCls}>{t.estimates.amount}</th>
                <th className={thCls}>{t.purchases.received}</th>
                <th className={thCls}>{t.purchases.invoiced}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => {
                const cmp = threeWay(i.quantity, i.received, i.invoiced)
                return (
                  <tr key={i.id}>
                    <td className={tdCls}>
                      <span className="font-semibold">{nameOf(locale, i.materials)}</span>
                      <span className="block text-xs text-muted">{unitName(i.unit_code)}</span>
                    </td>
                    {draft ? (
                      <td className={tdCls} colSpan={2}>
                        <form action={saveOrderItemAction} className="flex flex-wrap items-center gap-1.5">
                          <Hidden />
                          <input type="hidden" name="row_id" value={i.id} />
                          <input
                            id={`oi-${i.id}-q`}
                            name="quantity"
                            inputMode="decimal"
                            dir="ltr"
                            required
                            defaultValue={decimal(i.quantity)}
                            aria-label={t.estimates.quantity}
                            className={`${inputCls} w-24`}
                          />
                          <span className="text-muted">×</span>
                          <input
                            id={`oi-${i.id}-p`}
                            name="unit_price"
                            inputMode="decimal"
                            dir="ltr"
                            required
                            defaultValue={decimal(i.unit_price)}
                            aria-label={t.estimates.unitPrice}
                            className={`${inputCls} w-28`}
                          />
                          <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                            {t.common.save}
                          </button>
                          {i.price_ref_id && <Pill tone="blue">{t.prices.type.fournisseur}</Pill>}
                        </form>
                      </td>
                    ) : (
                      <>
                        <td className={`${tdCls} num`}>{formatQuantity(i.quantity)}</td>
                        <td className={`${tdCls} num`}>{formatMoney(i.unit_price, locale)}
                        <AmountWords amount={i.unit_price} locale={locale} /></td>
                      </>
                    )}
                    <td className={`${tdCls} num font-semibold`}>{formatMoney(orderLineAmount(i), locale)}
                    <AmountWords amount={orderLineAmount(i)} locale={locale} /></td>
                    <td className={`${tdCls} num`}>
                      {formatQuantity(i.received)}
                      {cmp.toReceive > 0 && status !== 'draft' && <span className="block text-xs text-muted">{ltr(`− ${decimal(cmp.toReceive)}`)}</span>}
                    </td>
                    <td className={`${tdCls} num`}>
                      {formatQuantity(i.invoiced)}
                      {cmp.mismatch && (
                        <span className="mt-0.5 block">
                          <Pill tone="red">{t.purchases.mismatch}</Pill>
                        </span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <dl className="mt-3 ms-auto grid max-w-sm gap-1 text-sm">
          <div className="flex flex-wrap justify-between gap-4">
            <dt className="text-muted">{t.estimates.totalHT}</dt>
            <dd className="num font-semibold">{formatMoney(totals.ht, locale)}</dd>
            <dd className="basis-full text-end">
              <AmountWords amount={totals.ht} locale={locale} />
            </dd>
          </div>
          <div className="flex flex-wrap justify-between gap-4">
            <dt className="text-muted">
              {t.estimates.vat} ({ltr(`${decimal(order.vat_rate)} %`)})
            </dt>
            <dd className="num font-semibold">{formatMoney(totals.vat, locale)}</dd>
            <dd className="basis-full text-end">
              <AmountWords amount={totals.vat} locale={locale} />
            </dd>
          </div>
          <div className="flex flex-wrap justify-between gap-4 border-t border-line pt-1">
            <dt className="display font-bold text-brand">{t.estimates.totalTTC}</dt>
            <dd className="num display text-lg font-extrabold text-gold">{formatMoney(totals.ttc, locale)}</dd>
            <dd className="basis-full text-end">
              <AmountWords amount={totals.ttc} locale={locale} />
            </dd>
          </div>
        </dl>
      </Card>

      {draft && (
        <details className="mt-5 rounded-xl border border-line bg-surface p-4 sm:p-5">
          <summary className="display cursor-pointer text-base font-bold text-brand">{t.purchases.orderParams}</summary>
          <form action={saveOrderAction} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Hidden />
            <Field label={t.estimates.taxMode}>
              <select id="o-tax" name="tax_mode" defaultValue={order.tax_mode} className={inputCls}>
                <option value="TTC">{t.prices.taxTTC}</option>
                <option value="HT">{t.prices.taxHT}</option>
              </select>
            </Field>
            <Field label={t.estimates.vatRate}>
              <input id="o-vat" name="vat_rate" inputMode="decimal" dir="ltr" required defaultValue={decimal(order.vat_rate)} className={inputCls} />
            </Field>
            <Field label={t.purchases.expectedDate} optional={t.common.optional}>
              <input id="o-date" name="expected_date" type="date" dir="ltr" defaultValue={order.expected_date ?? ''} className={inputCls} />
            </Field>
            <Field label={t.suppliers.paymentTerms} optional={t.common.optional}>
              <input id="o-terms" name="payment_terms" maxLength={200} defaultValue={order.payment_terms ?? ''} className={inputCls} />
            </Field>
            <div className="sm:col-span-2 lg:col-span-4">
              <Field label={t.projects.notes} optional={t.common.optional}>
                <input id="o-notes" name="notes" maxLength={500} defaultValue={order.notes ?? ''} className={inputCls} />
              </Field>
            </div>
            <div>
              <button type="submit" className={btnGhost}>
                {t.common.save}
              </button>
            </div>
          </form>
        </details>
      )}

      {/* ── 6. الاستلام ── */}
      {status !== 'draft' && (
        <Card title={t.purchases.deliveries} className="mt-5">
          {deliveries.length === 0 ? (
            <Empty>{t.purchases.noDeliveries}</Empty>
          ) : (
            <ul className="grid gap-2">
              {deliveries.map((d) => (
                <li key={d.id} className="border-b border-line pb-2 text-sm">
                  <span className="num font-semibold">{ltr(d.ref)}</span>
                  <span className="ms-2 text-muted">
                    {formatDate(d.received_on)}
                    {d.delivery_note_no ? ` · ${t.purchases.deliveryNoteNo}: ` : ''}
                    {d.delivery_note_no ? ltr(d.delivery_note_no) : ''}
                    {d.receiver ? ` · ${d.receiver.full_name}` : ''}
                  </span>
                  <span className="block text-xs text-muted">
                    {d.delivery_items
                      .map((x) => {
                        const item = items.find((i) => i.id === x.order_item_id)
                        return `${nameOf(locale, item?.materials)}: ${formatQuantity(Number(x.quantity))}`
                      })
                      .join(' · ')}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {canReceive && awaiting && (
            <form action={recordDeliveryAction} className="mt-4 grid gap-3 border-t border-line pt-4">
              <Hidden />
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label={t.purchases.receivedOn}>
                  <input id="d-date" name="received_on" type="date" dir="ltr" required max={todayIso()} defaultValue={todayIso()} className={inputCls} />
                </Field>
                <Field label={t.purchases.deliveryNoteNo} optional={t.common.optional}>
                  <input id="d-no" name="delivery_note_no" dir="ltr" maxLength={60} className={inputCls} />
                </Field>
                <Field label={t.common.note} optional={t.common.optional}>
                  <input id="d-note" name="note" maxLength={300} className={inputCls} />
                </Field>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {items
                  .filter((i) => i.received < i.quantity)
                  .map((i) => (
                    <Field key={i.id} label={`${nameOf(locale, i.materials)} (${unitName(i.unit_code)})`}>
                      <input
                        id={`d-q-${i.id}`}
                        name={`qty:${i.id}`}
                        inputMode="decimal"
                        dir="ltr"
                        defaultValue={decimal(threeWay(i.quantity, i.received, i.invoiced).toReceive)}
                        className={inputCls}
                      />
                    </Field>
                  ))}
              </div>
              <div>
                <button type="submit" className={btnPrimary}>
                  {t.purchases.recordDelivery}
                </button>
              </div>
            </form>
          )}
        </Card>
      )}

      {/* ── 7 و8. الفواتير والدفوعات ── */}
      {invoiceable && (
        <Card title={t.purchases.invoices} className="mt-5">
          {invoices.length === 0 ? (
            <Empty>{t.purchases.noInvoices}</Empty>
          ) : (
            <ul className="grid gap-3">
              {invoices.map((v) => {
                const remaining = Math.round((v.amount_ttc - v.paid) * 1000) / 1000
                return (
                  <li key={v.id} className="rounded-lg border border-line p-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-3">
                      <span>
                        <span className="num font-bold text-brand">{ltr(v.supplier_invoice_no)}</span>
                        <span className="ms-2 text-xs text-muted">
                          {formatDate(v.invoice_date)}
                          {v.due_date ? ` · ${t.purchases.dueDate}: ` : ''}
                          {v.due_date ? formatDate(v.due_date) : ''}
                        </span>
                      </span>
                      <span className="num text-sm">
                        <span className="font-bold">{formatMoney(v.amount_ttc, locale)}
                        <AmountWords amount={v.amount_ttc} locale={locale} /></span>
                        <span className="ms-3 text-muted">
                          {t.purchases.remainingToPay}: {remaining > 0 ? formatMoney(remaining, locale) : ''}
                          {remaining > 0 && <AmountWords amount={remaining} locale={locale} />}
                        </span>
                        {remaining <= 0 && <Pill tone="green">{t.purchases.paidFull}</Pill>}
                      </span>
                    </div>

                    {v.payments.length > 0 && (
                      <ul className="mt-2 grid gap-1.5 border-t border-line pt-2">
                        {v.payments.map((p) => (
                          <li key={p.id} className={`flex flex-wrap items-center justify-between gap-2 text-sm ${p.cancelled_at ? 'text-muted line-through decoration-bad/40' : ''}`}>
                            <span>
                              {formatDate(p.paid_on)} · {(t.purchases.methods as Record<string, string>)[p.method] ?? p.method}
                              {p.reference ? ' · ' : ''}
                              {p.reference ? ltr(p.reference) : ''}
                            </span>
                            <span className="flex flex-wrap items-center gap-2 no-underline">
                              <span className="num font-semibold">{formatMoney(p.amount, locale)}
                              <AmountWords amount={p.amount} locale={locale} /></span>
                              {p.cancelled_at ? (
                                <span title={p.cancel_reason ?? ''}>
                                  <Pill tone="red">{t.expenses.cancelled}</Pill>
                                </span>
                              ) : (
                                canCancelMoney && (
                                  <form action={cancelPaymentAction} className="flex items-center gap-1.5">
                                    <input type="hidden" name="locale" value={locale} />
                                    <input type="hidden" name="back" value={here} />
                                    <input type="hidden" name="payment_id" value={p.id} />
                                    <input name="reason" required minLength={3} aria-label={t.expenses.cancelReason} placeholder={t.expenses.cancelReason} className={`${inputCls} w-36`} />
                                    <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                                      {t.expenses.cancel}
                                    </button>
                                  </form>
                                )
                              )}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {canPay && remaining > 0 && (
                      <form action={recordPaymentAction} className="mt-3 grid gap-2 border-t border-line pt-3 sm:grid-cols-2 @3xl:grid-cols-[9rem_8rem_10rem_1fr_auto] lg:items-end">
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="back" value={here} />
                        <input type="hidden" name="invoice_id" value={v.id} />
                        <Field label={t.purchases.paidOn}>
                          <input id={`pay-${v.id}-date`} name="paid_on" type="date" dir="ltr" required max={todayIso()} defaultValue={todayIso()} className={inputCls} />
                        </Field>
                        <Field label={t.estimates.amount}>
                          <input id={`pay-${v.id}-amount`} name="amount" inputMode="decimal" dir="ltr" required defaultValue={decimal(remaining)} className={inputCls} />
                        </Field>
                        <Field label={t.purchases.method}>
                          <select id={`pay-${v.id}-method`} name="method" defaultValue="virement" className={inputCls}>
                            {PAYMENT_METHODS.map((m) => (
                              <option key={m} value={m}>
                                {t.purchases.methods[m]}
                              </option>
                            ))}
                          </select>
                        </Field>
                        <Field label={t.purchases.reference} optional={t.common.optional}>
                          <input id={`pay-${v.id}-ref`} name="reference" dir="ltr" maxLength={80} className={inputCls} />
                        </Field>
                        <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
                          {t.purchases.recordPayment}
                        </button>
                      </form>
                    )}
                  </li>
                )
              })}
            </ul>
          )}

          {canInvoice && (
            <details className="mt-4 border-t border-line pt-4" open={invoices.length === 0}>
              <summary className="cursor-pointer text-sm font-semibold text-brand">{t.purchases.recordInvoice}</summary>
              <form action={recordInvoiceAction} className="mt-3 grid gap-3">
                <Hidden />
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <Field label={t.purchases.invoiceNo}>
                    <input id="inv-no" name="supplier_invoice_no" dir="ltr" required maxLength={60} className={inputCls} />
                  </Field>
                  <Field label={t.purchases.invoiceDate}>
                    <input id="inv-date" name="invoice_date" type="date" dir="ltr" required max={todayIso()} defaultValue={todayIso()} className={inputCls} />
                  </Field>
                  <Field label={t.purchases.dueDate} optional={t.common.optional}>
                    <input id="inv-due" name="due_date" type="date" dir="ltr" className={inputCls} />
                  </Field>
                  <Field label={t.purchases.amountHT} optional={t.common.optional}>
                    <input id="inv-ht" name="amount_ht" inputMode="decimal" dir="ltr" className={inputCls} />
                  </Field>
                  <Field label={t.purchases.amountTTC}>
                    <input id="inv-ttc" name="amount_ttc" inputMode="decimal" dir="ltr" required className={inputCls} />
                  </Field>
                </div>
                <p className="text-xs font-semibold text-ink-soft">{t.purchases.invoiced}</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {items
                    .filter((i) => i.invoiced < i.quantity)
                    .map((i) => (
                      <Field key={i.id} label={`${nameOf(locale, i.materials)} (${unitName(i.unit_code)})`}>
                        <input
                          id={`inv-q-${i.id}`}
                          name={`inv:${i.id}`}
                          inputMode="decimal"
                          dir="ltr"
                          defaultValue={decimal(threeWay(i.quantity, i.received, i.invoiced).toInvoice)}
                          className={inputCls}
                        />
                      </Field>
                    ))}
                </div>
                <div>
                  <button type="submit" className={btnPrimary}>
                    {t.purchases.recordInvoice}
                  </button>
                </div>
              </form>
            </details>
          )}
        </Card>
      )}

      <Card title={t.purchases.documents} hint={t.purchases.documentsHint} className="mt-5">
        <ProjectDocuments
          docs={docs}
          locale={locale}
          t={t}
          canAdd={status !== 'cancelled'}
          projectId={project.id}
          back={here}
          link={{ order_id: id }}
          kinds={['bon_commande', 'bon_livraison', 'facture', 'justificatif_paiement', 'devis_fournisseur', 'autre']}
        />
      </Card>
    </>
  )
}
