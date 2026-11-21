import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { OrderStatusPill } from '@/components/gestion'
import { Card, PageHeader, btnGhost, tdCls, thCls } from '@/components/ui'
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
      <PageHeader
        title={`${t.portal.orderOne} ${ltr(order.ref)}`}
        lede={`${t.portal.sentOn} ${formatDate(order.sent_at)}${order.expected_date ? ` · ${t.portal.expectedOn} ${formatDate(order.expected_date)}` : ''}`}
        action={
          <Link href={`/${locale}/fournisseur/commandes`} className={btnGhost}>
            {t.common.back}
          </Link>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <OrderStatusPill status={order.status} t={t} />
        {order.governorate_code && (
          <span className="text-sm text-muted">
            {t.portal.deliveryTo} {nameOf(locale, governorates.find((g) => g.code === order.governorate_code))}
          </span>
        )}
      </div>

      <Card title={t.purchases.orderLines}>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th className={`${thCls} w-full`}>{t.purchases.items}</th>
                <th className={thCls}>{t.purchases.ordered}</th>
                <th className={thCls}>{t.purchases.received}</th>
                <th className={thCls}>{t.portal.unitPrice}</th>
                <th className={thCls}>{t.portal.lineAmount}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.id}>
                  <td className={`${tdCls} min-w-48`}>
                    <span className="font-semibold">{nameOf(locale, i.material)}</span>
                    <span className="ms-2 text-xs text-faint">{ltr(i.material.ref)}</span>
                  </td>
                  <td className={`${tdCls} whitespace-nowrap`}>
                    <span className="num font-semibold">{formatQuantity(i.quantity)}</span> <span className="text-xs text-muted">{unitName(i.unit_code)}</span>
                  </td>
                  <td className={`${tdCls} num ${i.received >= i.quantity ? 'font-semibold text-ok' : ''}`}>{formatQuantity(i.received)}</td>
                  <td className={`${tdCls} num`}>{formatMoney(i.unit_price, locale)}
                  <AmountWords amount={i.unit_price} locale={locale} /></td>
                  <td className={`${tdCls} num font-semibold`}>{formatMoney(orderLineAmount(i), locale)}
                  <AmountWords amount={orderLineAmount(i)} locale={locale} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-sm">
          {t.purchases.amountTTC}: <span className="num font-extrabold text-brand">{formatMoney(totals.ttc, locale)}
          <AmountWords amount={totals.ttc} locale={locale} /></span>
        </p>
      </Card>

      {(order.payment_terms || order.notes) && (
        <Card title={t.purchases.orderParams} className="mt-5">
          <dl className="grid gap-2 text-sm">
            {order.payment_terms && (
              <div>
                <dt className="text-xs text-muted">{t.suppliers.paymentTerms}</dt>
                <dd className="font-semibold">{order.payment_terms}</dd>
              </div>
            )}
            {order.notes && (
              <div>
                <dt className="text-xs text-muted">{t.common.note}</dt>
                <dd className="whitespace-pre-line">{order.notes}</dd>
              </div>
            )}
          </dl>
        </Card>
      )}
    </>
  )
}
