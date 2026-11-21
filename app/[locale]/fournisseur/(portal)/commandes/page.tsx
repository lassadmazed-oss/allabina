import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { OrderStatusPill } from '@/components/gestion'
import { Card, Empty, PageHeader, tdCls, thCls } from '@/components/ui'
import { requireSupplier } from '@/lib/auth'
import { formatDate, formatMoney, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { getOrdersFor } from '@/lib/supplier-rfq'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).portal.ordersTitle }
}

/** «Suivi des commandes» (§2.3): طلبياته المرسَلة إليه — المسودّات شأن داخلي */
export default async function SupplierOrdersPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const session = await requireSupplier(locale)
  const orders = await getOrdersFor(session.supplierId)

  return (
    <>
      <PageHeader title={t.portal.ordersTitle} lede={t.portal.ordersLede} />
      <Card>
        {orders.length === 0 ? (
          <Empty>{t.portal.ordersEmpty}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className={thCls}>{t.portal.orderOne}</th>
                  <th className={thCls}>{t.common.status}</th>
                  <th className={thCls}>{t.portal.sentOn}</th>
                  <th className={thCls}>{t.portal.expectedOn}</th>
                  <th className={thCls}>{t.purchases.amountTTC}</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className={tdCls}>
                      <Link href={`/${locale}/fournisseur/commandes/${o.id}`} className="num font-semibold text-brand underline-offset-4 hover:underline">
                        {ltr(o.ref)}
                      </Link>
                    </td>
                    <td className={tdCls}>
                      <OrderStatusPill status={o.status} t={t} />
                    </td>
                    <td className={`${tdCls} text-muted`}>{formatDate(o.sent_at)}</td>
                    <td className={`${tdCls} text-muted`}>{formatDate(o.expected_date)}</td>
                    <td className={`${tdCls} num font-semibold`}>{formatMoney(o.total_ttc, locale)}
                    <AmountWords amount={o.total_ttc} locale={locale} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}
