import AmountWords from '@/components/AmountWords'
import SubmitOnce from '@/components/SubmitOnce'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { OrderStatusPill, ProjectDocuments } from '@/components/gestion'
import { Btn, MoreItem, Notice, PageHead, Sheet, Table, btn, type Col } from '@/components/admin/kit'
import FieldMessages from '@/components/admin/kit/FieldMessages'
import Fit from '@/components/admin/kit/Fit'
import { Field, Pill, btnDanger, btnGhost, btnPrimary, btnSmall, inputCls } from '@/components/ui'
import { cancelPaymentAction, recordInvoiceAction, recordPaymentAction } from '@/lib/actions/expenses'
import { moveOrderAction, recordDeliveryAction, saveOrderAction, saveOrderItemAction } from '@/lib/actions/purchases'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { PAYMENT_METHODS, threeWay } from '@/lib/budget'
import { orderLineAmount, orderTotals } from '@/lib/calc'
import { fillText, formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { isUuid, todayIso } from '@/lib/form'
import { getProjectDocuments } from '@/lib/gestion'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { wayMethod } from '@/lib/need-lines'
import { loadOrder } from '@/lib/orders'
import { getAllUnits } from '@/lib/queries'
import KeepFold from '@/components/admin/kit/KeepFold'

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
  // السرعة (11/12/2026، Agent 1): القراءات تبدا مع الجلسة — ما يتستعمل منها شيء قبل `requireStaff` و`isUuid`، بنفس الترتيب
  const valid = isUuid(id)
  const dataRead = started(valid ? Promise.all([loadOrder(id), getAllUnits(), getProjectDocuments({ order_id: id })]) : Promise.resolve(null))
  const session = await requireStaff(locale, 'purchases.read')
  const has = (p: string) => session.permissions.has(p)
  if (!valid) notFound()
  const here = `/${locale}/admin/commandes/${id}`

  const [loaded, units, docs] = (await dataRead)!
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
  // the new invoice's amounts start at what its lines below propose (received, not yet invoiced), in the order's own
  // tax mode: all received and nothing invoiced = the order's totals (money walk 09/12, manager 10/12). Still editable.
  const toInvoice = orderTotals(
    items.map((i) => ({ quantity: threeWay(i.quantity, i.received, i.invoiced).toInvoice, unit_price: i.unit_price })),
    { tax_mode: order.tax_mode, vat_rate: Number(order.vat_rate) },
  )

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

  const DELIVERY_SHEET = 'order-delivery'
  const INVOICE_SHEET = 'order-invoice'
  const canCancelOrder = canOrder && (status === 'draft' || status === 'sent') && deliveries.length === 0 && invoices.length === 0
  // an error comes back to this page: the sheet of the step it came from opens again (delivery first, while awaited)
  const closeHref = sp.err ? here : undefined
  // the title row holds the next step; «print» joins it only when there is none (a phone has room for one or two buttons)
  const hasNext = draft || (canReceive && awaiting) || (canInvoice && invoiceable)
  const reopenDelivery = !!sp.err && canReceive && awaiting
  const reopenInvoice = !!sp.err && canInvoice && invoiceable && !reopenDelivery

  const lineCols: Col[] = draft
    ? [
        { key: 'material', label: t.estimates.material, phone: 'title' },
        { key: 'edit', label: `${t.purchases.ordered} × ${t.estimates.unitPrice}`, phone: 'sub' },
        { key: 'amount', label: t.estimates.amount, phone: 'meta', num: true },
        { key: 'received', label: t.purchases.received, phone: 'hide', num: true },
        { key: 'invoiced', label: t.purchases.invoiced, phone: 'hide', num: true },
      ]
    : [
        { key: 'material', label: t.estimates.material, phone: 'title' },
        { key: 'ordered', label: t.purchases.ordered, phone: 'meta', num: true },
        { key: 'price', label: t.estimates.unitPrice, phone: 'meta', num: true },
        { key: 'amount', label: t.estimates.amount, phone: 'meta', num: true },
        { key: 'received', label: t.purchases.received, phone: 'meta', num: true },
        { key: 'invoiced', label: t.purchases.invoiced, phone: 'meta', num: true },
      ]
  const lineRows = items.map((i) => {
    const cmp = threeWay(i.quantity, i.received, i.invoiced)
    return {
      key: i.id,
      tone: cmp.mismatch ? ('bad' as const) : undefined,
      cells: {
        material: (
          <>
            <span className="font-semibold">{nameOf(locale, i.materials)}</span>
            <span className="block text-xs font-normal text-muted">{unitName(i.unit_code)}</span>
          </>
        ),
        edit: draft ? (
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
        ) : null,
        ordered: formatQuantity(i.quantity),
        price: (
          <>
            {formatMoney(i.unit_price, locale)}
            <AmountWords amount={i.unit_price} locale={locale} />
          </>
        ),
        amount: (
          <>
            <span className="font-semibold">{formatMoney(orderLineAmount(i), locale)}</span>
            <AmountWords amount={orderLineAmount(i)} locale={locale} />
          </>
        ),
        received: (
          <>
            {formatQuantity(i.received)}
            {cmp.toReceive > 0 && status !== 'draft' && <span className="block text-xs text-muted">{ltr(`− ${decimal(cmp.toReceive)}`)}</span>}
          </>
        ),
        invoiced: (
          <>
            {formatQuantity(i.invoiced)}
            {cmp.mismatch && (
              <span className="mt-0.5 block">
                <Pill tone="red">{t.purchases.mismatch}</Pill>
              </span>
            )}
          </>
        ),
      },
    }
  })

  return (
    <>
      {/* compact (owner 08/12/2026, «admin compact»): the order's state and its next step on the title row (send, record a
          delivery, record an invoice); the totals in one strip; the lines in their own box; deliveries, invoices and payments,
          the order's terms and its documents folded behind one line with their count */}
      <PageHead
        back={{ href: `/${locale}/admin/achats?list=orders`, label: t.purchases.title }}
        // the reference alone on the title row: a phone keeps it on one line beside the next step (the kind is read out)
        title={
          <>
            <span className="sr-only">{t.purchases.order} </span>
            {ltr(order.ref)}
          </>
        }
        sub={
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <OrderStatusPill status={status} t={t} />
            <span>{supplier.company_name}</span>
            {/* القطعة 3أ: كيفاش تتخلّص (والكمبيالة بتاريخها) وكيفاش تجي السلعة، كيما تختارو من طلب الشيف */}
            {order.payment_way && order.payment_way in t.chantier.needs.pickup.ways && (
              <Pill tone={order.payment_way === 'ahda' ? 'amber' : 'blue'}>
                {t.chantier.needs.pickup.ways[order.payment_way as keyof typeof t.chantier.needs.pickup.ways]}
                {order.payment_way === 'traite' && order.traite_due ? <> · {formatDate(order.traite_due)}</> : null}
              </Pill>
            )}
            {order.collect_mode === 'pickup' || order.collect_mode === 'delivery' ? <Pill tone="gray">{t.chantier.needs.choose.collect[order.collect_mode]}</Pill> : null}
          </span>
        }
        action={
          <>
            {!hasNext && (
              <Link href={`${here}/imprimer`} className={btn('gold', 'sm')}>
                {t.purchases.print}
              </Link>
            )}
            {draft && <Move to="sent" label={t.purchases.send} cls={btn('gold', 'sm')} title={t.purchases.sendHint} />}
            {canInvoice && invoiceable && (
              <Btn sheet={INVOICE_SHEET} kind={canReceive && awaiting ? 'line' : 'gold'} size="sm">
                {t.purchases.recordInvoice}
              </Btn>
            )}
            {canReceive && awaiting && (
              <Btn sheet={DELIVERY_SHEET} kind="gold" size="sm">
                {t.purchases.recordDelivery}
              </Btn>
            )}
          </>
        }
        more={
          <>
            {hasNext ? <MoreItem href={`${here}/imprimer`} ai="blueprint" label={t.purchases.print} /> : null}
            {request ? <MoreItem href={`/${locale}/admin/achats/${request.id}`} ai="bricks" label={`${t.purchases.request} ${ltr(request.ref)}`} /> : null}
            <MoreItem href={`/${locale}/admin/projets/${project.id}?tab=chantier#achats`} ai="house" label={project.name} />
            {canCancelOrder ? (
              <MoreItem label={t.purchases.cancelOrder}>
                <Move to="cancelled" label={t.purchases.cancelOrder} cls={btnDanger} />
              </MoreItem>
            ) : null}
          </>
        }
        moreLabel={t.v4admin.more}
        closeLabel={t.v4admin.close}
        moreId="order-more"
      >
        <p id="order-meta" className="text-xs text-muted">
          {request && (
            <>
              <Link href={`/${locale}/admin/achats/${request.id}`} className="num font-semibold text-brand underline-offset-4 hover:underline">
                {ltr(request.ref)}
              </Link>
              {' · '}
            </>
          )}
          <Link href={`/${locale}/admin/projets/${project.id}?tab=chantier#achats`} className="font-semibold text-brand underline-offset-4 hover:underline">
            {project.name}
          </Link>
          {' · '}
          {order.creator?.full_name ?? '—'} · {formatDate(order.created_at)}
          {order.expected_date && (
            <>
              {' · '}
              {t.purchases.expectedDate}: {formatDate(order.expected_date)}
            </>
          )}
        </p>
      </PageHead>
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <KeepFold />

      {/* ── المجاميع ── */}
      <dl id="order-totals" className="aa-strip aa-strip--sums" aria-label={t.estimates.totalTTC}>
        <div>
          <dt>{t.estimates.totalHT}</dt>
          <dd className="num">{formatMoney(totals.ht, locale)}</dd>
          <dd>
            <AmountWords amount={totals.ht} locale={locale} />
          </dd>
        </div>
        <div>
          <dt>
            {t.estimates.vat} ({ltr(`${decimal(order.vat_rate)} %`)})
          </dt>
          <dd className="num text-muted">{formatMoney(totals.vat, locale)}</dd>
          <dd>
            <AmountWords amount={totals.vat} locale={locale} />
          </dd>
        </div>
        <div>
          <dt>{t.estimates.totalTTC}</dt>
          <dd className="num text-gold">{formatMoney(totals.ttc, locale)}</dd>
          <dd>
            <AmountWords amount={totals.ttc} locale={locale} />
          </dd>
        </div>
      </dl>

      {/* ── السطور: المطلوب، المستلَم، المفوتَر ── */}
      <section id="order-lines" className="mt-3">
        <h2 className="aa-h2">
          {t.purchases.orderLines} (<span className="num">{formatQuantity(items.length)}</span>)
        </h2>
        <Fit className="ak-fit--card ak-fit--duo" label={t.purchases.orderLines}>
          <Table cols={lineCols} rows={lineRows} caption={t.purchases.orderLines} />
        </Fit>
      </section>

      <div className="ak-folds aa-folds">
        {draft && (
          <details id="order-params" className="ak-fold">
            <summary>{t.purchases.orderParams}</summary>
            <div>
              <form action={saveOrderAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Hidden />
                <Field label={t.estimates.taxMode}>
                  <select id="o-tax" name="tax_mode" defaultValue={order.tax_mode} className="ui-input">
                    <option value="TTC">{t.prices.taxTTC}</option>
                    <option value="HT">{t.prices.taxHT}</option>
                  </select>
                </Field>
                <Field label={t.estimates.vatRate}>
                  <input id="o-vat" name="vat_rate" inputMode="decimal" dir="ltr" required defaultValue={decimal(order.vat_rate)} className="ui-input" />
                </Field>
                <Field label={t.purchases.expectedDate} optional={t.common.optional}>
                  <input id="o-date" name="expected_date" type="date" dir="ltr" defaultValue={order.expected_date ?? ''} className="ui-input" />
                </Field>
                <Field label={t.suppliers.paymentTerms} optional={t.common.optional}>
                  <input id="o-terms" name="payment_terms" maxLength={200} defaultValue={order.payment_terms ?? ''} className="ui-input" />
                </Field>
                <div className="sm:col-span-2 lg:col-span-4">
                  <Field label={t.projects.notes} optional={t.common.optional}>
                    <input id="o-notes" name="notes" maxLength={500} defaultValue={order.notes ?? ''} className="ui-input" />
                  </Field>
                </div>
                <div>
                  <button type="submit" className={btnGhost}>
                    {t.common.save}
                  </button>
                </div>
              </form>
            </div>
          </details>
        )}

        {/* ── 6. الاستلام ── */}
        {status !== 'draft' && (
          <details id="order-deliveries" className="ak-fold">
            <summary>
              {t.purchases.deliveries} (<span className="num">{formatQuantity(deliveries.length)}</span>)
            </summary>
            <div>
              {deliveries.length === 0 ? (
                <p className="text-sm text-faint">{t.purchases.noDeliveries}</p>
              ) : (
                <ul className="grid max-h-[40dvh] gap-2 overflow-y-auto">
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
            </div>
          </details>
        )}

        {/* ── 7 و8. الفواتير والدفوعات ── */}
        {invoiceable && (
          <details id="order-invoices" className="ak-fold">
            <summary>
              {t.purchases.invoices} (<span className="num">{formatQuantity(invoices.length)}</span>)
            </summary>
            <div>
              {invoices.length === 0 ? (
                <p className="text-sm text-faint">{t.purchases.noInvoices}</p>
              ) : (
                <ul className="grid max-h-[50dvh] gap-3 overflow-y-auto">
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
                            <span className="font-bold">
                              {formatMoney(v.amount_ttc, locale)}
                              <AmountWords amount={v.amount_ttc} locale={locale} />
                            </span>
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
                                  {p.float_user && (
                                    <>
                                      {' · '}
                                      {/* الشراءات 3ب-1: الشيف خلّص الشركة من عهدتو */}
                                      <Pill tone="amber">{fillText(t.chantier.needs.pickup.paidFloat, { name: p.float_user.full_name }).replace(/\s*:\s*$/, '')}</Pill>
                                    </>
                                  )}
                                </span>
                                <span className="flex flex-wrap items-center gap-2 no-underline">
                                  <span className="num font-semibold">
                                    {formatMoney(p.amount, locale)}
                                    <AmountWords amount={p.amount} locale={locale} />
                                  </span>
                                  {p.cancelled_at ? (
                                    <span title={p.cancel_reason ?? ''}>
                                      <Pill tone="red">{t.expenses.cancelled}</Pill>
                                    </span>
                                  ) : (
                                    canCancelMoney && (
                                      <form id={`pay-cancel-${p.id}`} action={cancelPaymentAction} className="flex flex-wrap items-center gap-1.5 [&>.ak-field-msg]:basis-full">
                                        <input type="hidden" name="locale" value={locale} />
                                        <input type="hidden" name="back" value={here} />
                                        <input type="hidden" name="payment_id" value={p.id} />
                                        <FieldMessages messages={{ reason: t.err.reason_required }} fallback={t.err.generic} />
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
                            {/* one payment per form (manager 10/12/2026): a new key each time the page is drawn; sent twice, it records once */}
                            <input type="hidden" name="request_key" value={crypto.randomUUID()} />
                            <Field label={t.purchases.paidOn}>
                              <input id={`pay-${v.id}-date`} name="paid_on" type="date" dir="ltr" required max={todayIso()} defaultValue={todayIso()} className="ui-input" />
                            </Field>
                            <Field label={t.estimates.amount}>
                              <input id={`pay-${v.id}-amount`} name="amount" inputMode="decimal" dir="ltr" required defaultValue={decimal(remaining)} className="ui-input" />
                            </Field>
                            <Field label={t.purchases.method}>
                              <select id={`pay-${v.id}-method`} name="method" defaultValue={wayMethod(order.payment_way)} className="ui-input">
                                {PAYMENT_METHODS.map((m) => (
                                  <option key={m} value={m}>
                                    {t.purchases.methods[m]}
                                  </option>
                                ))}
                              </select>
                            </Field>
                            <Field label={t.purchases.reference} optional={t.common.optional}>
                              <input id={`pay-${v.id}-ref`} name="reference" dir="ltr" maxLength={80} className="ui-input" />
                            </Field>
                            <SubmitOnce className={`${btnPrimary} ${btnSmall}`} pendingLabel={t.common.sending}>
                              {t.purchases.recordPayment}
                            </SubmitOnce>
                          </form>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </details>
        )}

        <details id="order-documents" className="ak-fold">
          <summary>
            {t.purchases.documents} (<span className="num">{formatQuantity(docs.length)}</span>)
          </summary>
          <div>
            <p className="mb-2 text-xs leading-5 text-muted">{t.purchases.documentsHint}</p>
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
          </div>
        </details>
      </div>

      {/* ── 6 مكرّر. استلام جديد ── */}
      {canReceive && awaiting && (
        <Sheet id={DELIVERY_SHEET} title={t.purchases.recordDelivery} kicker={ltr(order.ref)} size="wide" defaultOpen={reopenDelivery} closeHref={closeHref} closeLabel={t.v4admin.close}>
          <form action={recordDeliveryAction} className="grid gap-3">
            <Hidden />
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={t.purchases.receivedOn}>
                <input id="d-date" name="received_on" type="date" dir="ltr" required max={todayIso()} defaultValue={todayIso()} className="ui-input" />
              </Field>
              <Field label={t.purchases.deliveryNoteNo} optional={t.common.optional}>
                <input id="d-no" name="delivery_note_no" dir="ltr" maxLength={60} className="ui-input" />
              </Field>
              <Field label={t.common.note} optional={t.common.optional}>
                <input id="d-note" name="note" maxLength={300} className="ui-input" />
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
                      className="ui-input"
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
        </Sheet>
      )}

      {/* ── 7 مكرّر. فاتورة جديدة ── */}
      {canInvoice && invoiceable && (
        <Sheet id={INVOICE_SHEET} title={t.purchases.recordInvoice} kicker={ltr(order.ref)} size="wide" defaultOpen={reopenInvoice} closeHref={closeHref} closeLabel={t.v4admin.close}>
          <form action={recordInvoiceAction} className="grid gap-3">
            <Hidden />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <Field label={t.purchases.invoiceNo}>
                <input id="inv-no" name="supplier_invoice_no" dir="ltr" required maxLength={60} className="ui-input" />
              </Field>
              <Field label={t.purchases.invoiceDate}>
                <input id="inv-date" name="invoice_date" type="date" dir="ltr" required max={todayIso()} defaultValue={todayIso()} className="ui-input" />
              </Field>
              <Field label={t.purchases.dueDate} optional={t.common.optional}>
                <input id="inv-due" name="due_date" type="date" dir="ltr" className="ui-input" />
              </Field>
              <Field label={t.purchases.amountHT} optional={t.common.optional}>
                <input id="inv-ht" name="amount_ht" inputMode="decimal" dir="ltr" defaultValue={toInvoice.ttc > 0 ? decimal(toInvoice.ht) : undefined} className="ui-input" />
              </Field>
              <Field label={t.purchases.amountTTC}>
                <input id="inv-ttc" name="amount_ttc" inputMode="decimal" dir="ltr" required defaultValue={toInvoice.ttc > 0 ? decimal(toInvoice.ttc) : undefined} className="ui-input" />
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
                      className="ui-input"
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
        </Sheet>
      )}
    </>
  )
}
