import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Banner, Card, Field, Flash, PageHeader, Pill, btnGhost, btnPrimary, inputCls, tdCls, thCls, type Tone } from '@/components/ui'
import { submitQuoteAction } from '@/lib/actions/portal'
import { requireSupplier } from '@/lib/auth'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { isUuid, todayIso } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getAllUnits, getGovernorates } from '@/lib/queries'
import { getRfq, isRfqOpen, quoteTotal } from '@/lib/supplier-rfq'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).portal.rfqOne }
}

const QUOTE_TONE: Record<string, Tone> = { submitted: 'blue', accepted: 'green', declined: 'gray' }
const decimal = (n: number | undefined): string => (n === undefined ? '' : String(Number(n)).replace('.', ','))

/**
 * طلب سعر كما يراه المزوّد المستشار، ونموذج عرضه (§4.2 «Recevoir des
 * demandes de prix · Joindre des devis»). لا اسم مشروع ولا ميزانية ولا عرض
 * غيره: الموادّ، الكمّيات، ولاية التسليم والتاريخ المطلوب.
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
  const session = await requireSupplier(locale)
  if (!isUuid(id)) notFound()

  const [rfq, units, governorates] = await Promise.all([getRfq(session.supplierId, id), getAllUnits(), getGovernorates()])
  if (!rfq) notFound()
  const { request, items, quote } = rfq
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
        action={
          <Link href={`/${locale}/fournisseur/demandes`} className={btnGhost}>
            {t.common.back}
          </Link>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Pill tone={open ? 'amber' : 'gray'}>{open ? t.portal.rfqStateOpen : t.portal.rfqStateClosed}</Pill>
        {quote && <Pill tone={QUOTE_TONE[quote.status] ?? 'gray'}>{(t.portal.quoteStatus as Record<string, string>)[quote.status] ?? quote.status}</Pill>}
        {request.lot && <span className="text-sm text-muted">{nameOf(locale, request.lot)}</span>}
      </div>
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

      <Card title={t.portal.quoteTitle} hint={editable ? t.portal.quoteHint : undefined}>
        <form action={submitQuoteAction} className="grid gap-4">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="request_id" value={id} />
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className={`${thCls} w-full`}>{t.purchases.items}</th>
                  <th className={thCls}>{t.estimates.quantity}</th>
                  <th className={thCls}>{t.portal.unitPrice}</th>
                  {!editable && <th className={thCls}>{t.portal.lineAmount}</th>}
                </tr>
              </thead>
              <tbody>
                {items.map((i) => {
                  const price = quote?.prices.get(i.id)
                  return (
                    <tr key={i.id}>
                      <td className={`${tdCls} min-w-48`}>
                        <span className="font-semibold">{nameOf(locale, i.material)}</span>
                        <span className="ms-2 text-xs text-faint">{ltr(i.material.ref)}</span>
                      </td>
                      <td className={`${tdCls} whitespace-nowrap`}>
                        <span className="num font-semibold">{formatQuantity(i.quantity)}</span> <span className="text-xs text-muted">{unitName(i.unit_code)}</span>
                      </td>
                      <td className={tdCls}>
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
                          <span className="num">{formatMoney(price, locale)}
                          <AmountWords amount={price} locale={locale} /></span>
                        ) : (
                          '—'
                        )}
                      </td>
                      {!editable && <td className={`${tdCls} num font-semibold`}>{price !== undefined ? formatMoney(Math.round(i.quantity * price * 1000) / 1000, locale) : '—'}{price !== undefined && <AmountWords amount={Math.round(i.quantity * price * 1000) / 1000} locale={locale} />}</td>}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {total && total.covered > 0 && (
            <p className="text-sm">
              {t.portal.quoteTotal}: <span id="quote-total" className="num font-extrabold text-brand">{formatMoney(total.total, locale)}
              <AmountWords amount={total.total} locale={locale} /></span>
            </p>
          )}

          {editable ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Field label={t.portal.deliveryDays} optional={t.common.optional}>
                  <input id="q-days" name="delivery_days" type="number" min={0} max={365} dir="ltr" defaultValue={quote?.delivery_days ?? ''} className={inputCls} />
                </Field>
                <Field label={t.portal.validUntil} optional={t.common.optional}>
                  <input id="q-valid" name="valid_until" type="date" dir="ltr" min={todayIso()} defaultValue={quote?.valid_until ?? ''} className={inputCls} />
                </Field>
                <Field label={t.suppliers.paymentTerms} optional={t.common.optional}>
                  <input id="q-terms" name="payment_terms" maxLength={300} defaultValue={quote?.payment_terms ?? ''} className={inputCls} />
                </Field>
                <div className="sm:col-span-2 lg:col-span-3">
                  <Field label={t.portal.quoteNote} optional={t.common.optional}>
                    <input id="q-note" name="note" maxLength={1000} defaultValue={quote?.note ?? ''} className={inputCls} />
                  </Field>
                </div>
              </div>
              <div>
                <button type="submit" className={btnPrimary}>
                  {quote ? t.portal.updateQuote : t.portal.sendQuote}
                </button>
              </div>
            </>
          ) : (
            quote && (
              <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-3">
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
                  <div className="sm:col-span-3">
                    <dt className="text-xs text-muted">{t.portal.quoteNote}</dt>
                    <dd>{quote.note}</dd>
                  </div>
                )}
              </dl>
            )
          )}
        </form>
      </Card>
    </>
  )
}
