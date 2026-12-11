import AmountWords from '@/components/AmountWords'
import { notFound } from 'next/navigation'
import { DoorHead } from '@/components/espaces/kit'
import { OrderStatusPill } from '@/components/gestion'
import { requireSupplier } from '@/lib/auth'
import { orderLineAmount } from '@/lib/calc'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getAllUnits, getGovernorates } from '@/lib/queries'
import { getSupplierOrder } from '@/lib/supplier-rfq'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).portal.orderOne }
}

/**
 * طلبية كما يراها مزوّدها: سطورها، ما استُلم منها، وشروطها. الفواتير
 * والدفوعات والميزانية ليست هنا — وطلبية مزوّدٍ آخر «غير موجودة».
 */
export default async function SupplierOrderPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  const session = await requireSupplier(locale)
  if (!isUuid(id)) notFound()

  const [loaded, units, governorates] = await Promise.all([getSupplierOrder(session.supplierId, id), getAllUnits(), getGovernorates()])
  if (!loaded) notFound()
  const { order, items, totals } = loaded
  const unitName = (code: string) => {
    const u = units.find((x) => x.code === code)
    return u ? nameOf(locale, u) : code
  }

  return (
    <>
      {/* compact (company space batch 2, manager 09/12/2026): the state and the dates on the head's one line; the lines,
          the total and the terms on one card; the lines are rows, not a table that scrolled sideways on a phone */}
      <DoorHead
        id="order-head"
        title={`${t.portal.orderOne} ${ltr(order.ref)}`}
        lead={
          <span className="cs-doc-lead">
            <OrderStatusPill status={order.status} t={t} />
            <span>
              {t.portal.sentOn} <span className="num">{formatDate(order.sent_at)}</span>
            </span>
            {order.expected_date && (
              <span>
                {t.portal.expectedOn} <span className="num">{formatDate(order.expected_date)}</span>
              </span>
            )}
            {order.governorate_code && (
              <span>
                {t.portal.deliveryTo}{' '}
                {nameOf(
                  locale,
                  governorates.find((g) => g.code === order.governorate_code),
                )}
              </span>
            )}
          </span>
        }
      />

      <section className="es-card" aria-labelledby="order-lines-title">
        <div className="es-card-h">
          <h2 id="order-lines-title">
            {t.purchases.orderLines} <small className="num">({formatQuantity(items.length)})</small>
          </h2>
        </div>
        <ul id="order-lines" className="cs-lines">
          {items.map((i) => (
            <li key={i.id}>
              <p className="cs-line-name">
                <b>{nameOf(locale, i.material)}</b> {i.material.ref && <small className="num">{ltr(i.material.ref)}</small>}
              </p>
              <div className="cs-line-what">
                <span className="cs-line-meta">
                  {t.purchases.ordered} <span className="num font-semibold">{formatQuantity(i.quantity)}</span> {unitName(i.unit_code)} · {t.purchases.received}{' '}
                  <span className={`num ${i.received >= i.quantity ? 'font-semibold text-ok' : ''}`}>{formatQuantity(i.received)}</span>
                </span>
                <span className="cs-line-meta">
                  {t.portal.unitPrice} <span className="num">{formatMoney(i.unit_price, locale)}</span>
                  <AmountWords amount={i.unit_price} locale={locale} />
                </span>
              </div>
              <div className="cs-line-amount">
                <span className="num">{formatMoney(orderLineAmount(i), locale)}</span>
                <AmountWords amount={orderLineAmount(i)} locale={locale} />
              </div>
            </li>
          ))}
        </ul>
        <p id="order-total" className="cs-lines-total">
          <span>{t.purchases.amountTTC}</span>
          <span className="cs-line-amount">
            <span className="num">{formatMoney(totals.ttc, locale)}</span>
            <AmountWords amount={totals.ttc} locale={locale} />
          </span>
        </p>

        {(order.payment_terms || order.notes) && (
          <dl id="order-terms" className="cs-mission-facts" aria-label={t.purchases.orderParams}>
            {order.payment_terms && (
              <div>
                <dt>{t.suppliers.paymentTerms}</dt>
                <dd>{order.payment_terms}</dd>
              </div>
            )}
            {order.notes && (
              <div>
                <dt>{t.common.note}</dt>
                <dd className="whitespace-pre-line">{order.notes}</dd>
              </div>
            )}
          </dl>
        )}
      </section>
    </>
  )
}
