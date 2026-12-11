import AmountWords from '@/components/AmountWords'
import { BrandLogo } from '@/components/Brand'
import { notFound } from 'next/navigation'
import PrintButton from '@/components/PrintButton'
import { PageHead, btn } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { orderLineAmount } from '@/lib/calc'
import { formatDate, formatMoney, formatNumber, formatQuantity, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { loadOrder } from '@/lib/orders'
import { getAllUnits } from '@/lib/queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).purchases.documentTitle }
}

const cell = 'border-b border-line px-2 py-1.5 align-top text-sm'
const head = 'border-b-2 border-brand/30 px-2 py-1.5 text-start text-xs font-semibold text-muted'

/** طلبية الشراء للطباعة (§12.4 «Bon de commande») — نفس قراءة صفحة الطلبية */
export default async function PurchaseOrderPrintPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  // السرعة (11/12/2026، Agent 1): القراءة تبدا مع الجلسة — ما يتستعمل منها شيء قبل `requireStaff` و`isUuid`
  const valid = isUuid(id)
  const dataRead = started(valid ? Promise.all([loadOrder(id), getAllUnits()]) : Promise.resolve(null))
  await requireStaff(locale, 'purchases.read')
  if (!valid) notFound()

  const [loaded, units] = (await dataRead)!
  if (!loaded) notFound()
  const { order, supplier, project, items, totals } = loaded
  const sent = order.status !== 'draft' && order.status !== 'cancelled'

  const unitName = (code: string) => {
    const u = units.find((x) => x.code === code)
    return u ? (locale === 'fr' ? u.symbol : nameOf(locale, u)) : code
  }

  return (
    <>
      {/* compact (owner 08/12/2026, «admin compact»): the head stays off paper; on screen the order scrolls in its own box,
          on paper it prints whole (styles/v4/admin-areas.css: .aa-doc) */}
      <div className="no-print">
        <PageHead
          back={{ href: `/${locale}/admin/commandes/${id}`, label: `${t.purchases.order} ${ltr(order.ref)}` }}
          title={`${t.purchases.documentTitle} ${ltr(order.ref)}`}
          sub={t.estimates.printHint}
          action={<PrintButton label={t.estimates.printAction} className={btn('gold', 'sm')} />}
        />
      </div>

      <Fit className="aa-doc" label={t.purchases.documentTitle}>
      <article className="print-doc mx-auto max-w-4xl min-w-0 rounded-xl border border-line bg-white p-4 sm:p-10">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-brand pb-4">
          <div>
            <BrandLogo alt={t.brand} className="h-14 w-auto" />
            <p className="mt-1 text-xs text-muted">{t.tagline}</p>
          </div>
          <div className="text-end">
            <h1 className="display text-xl font-bold text-brand">{t.purchases.documentTitle}</h1>
            <p className="num text-sm font-semibold">{ltr(order.ref)}</p>
            <p className="text-xs text-muted">
              {t.common.date}: {formatDate(order.sent_at ?? order.created_at)}
            </p>
            {!sent && <p className="mt-1 text-xs font-bold text-warn">{(t.purchases.orderStatus as Record<string, string>)[order.status]}</p>}
          </div>
        </header>

        <section className="avoid-break mt-5 grid gap-6 sm:grid-cols-2">
          <div>
            <h2 className="mb-1 text-xs font-semibold text-muted">{t.purchases.supplier}</h2>
            <p className="font-bold">{supplier.company_name}</p>
            <p className="text-sm text-muted">{ltr(supplier.ref)}</p>
            {supplier.tax_id && (
              <p className="text-sm">
                {t.suppliers.taxId}: {ltr(supplier.tax_id)}
              </p>
            )}
            {supplier.address && <p className="text-sm">{supplier.address}</p>}
            {supplier.phone && <p className="text-sm">{ltr(supplier.phone)}</p>}
          </div>
          <div>
            <h2 className="mb-1 text-xs font-semibold text-muted">{t.estimates.project}</h2>
            <p className="font-bold">{project.name}</p>
            <p className="text-sm text-muted">{ltr(project.ref)}</p>
            <p className="text-sm">
              {nameOf(locale, project.governorates)}
              {project.address ? ` — ${project.address}` : ''}
            </p>
            {order.expected_date && (
              <p className="text-sm">
                {t.purchases.expectedDate}: {formatDate(order.expected_date)}
              </p>
            )}
            {order.payment_terms && (
              <p className="text-sm">
                {t.suppliers.paymentTerms}: {order.payment_terms}
              </p>
            )}
          </div>
        </section>

        <div className="table-wrap mt-6">
          <table className="w-full">
            <thead>
              <tr>
                <th className={head} />
                <th className={head}>{t.estimates.material}</th>
                <th className={head}>{t.estimates.quantity}</th>
                <th className={head}>{t.estimates.unitPrice}</th>
                <th className={`${head} text-end`}>{t.estimates.amount}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i, index) => (
                <tr key={i.id}>
                  <td className={`${cell} num text-muted`}>{formatNumber(index + 1)}</td>
                  <td className={cell}>
                    {nameOf(locale, i.materials)}
                    <span className="block text-xs text-faint">{i.materials ? ltr(i.materials.ref) : ''}</span>
                  </td>
                  <td className={`${cell} num`}>
                    {formatQuantity(i.quantity)} {unitName(i.unit_code)}
                  </td>
                  <td className={`${cell} num`}>{formatMoney(i.unit_price, locale)}
                  <AmountWords amount={i.unit_price} locale={locale} /></td>
                  <td className={`${cell} num text-end`}>{formatMoney(orderLineAmount(i), locale)}
                  <AmountWords amount={orderLineAmount(i)} locale={locale} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <dl className="avoid-break mt-4 ms-auto grid max-w-sm gap-1 text-sm">
          <div className="flex flex-wrap justify-between gap-4">
            <dt className="text-muted">{t.estimates.totalHT}</dt>
            <dd className="num font-semibold">{formatMoney(totals.ht, locale)}</dd>
            <dd className="basis-full text-end">
              <AmountWords amount={totals.ht} locale={locale} />
            </dd>
          </div>
          <div className="flex flex-wrap justify-between gap-4">
            <dt className="text-muted">
              {t.estimates.vat} ({ltr(`${String(order.vat_rate).replace('.', ',')} %`)})
            </dt>
            <dd className="num font-semibold">{formatMoney(totals.vat, locale)}</dd>
            <dd className="basis-full text-end">
              <AmountWords amount={totals.vat} locale={locale} />
            </dd>
          </div>
          <div className="flex flex-wrap justify-between gap-4 border-t border-line-strong pt-1">
            <dt className="display font-bold text-brand">{t.estimates.totalTTC}</dt>
            <dd className="num display text-lg font-extrabold">{formatMoney(totals.ttc, locale)}</dd>
            <dd className="basis-full text-end">
              <AmountWords amount={totals.ttc} locale={locale} />
            </dd>
          </div>
        </dl>

        {order.notes && <p className="mt-6 text-sm leading-7">{order.notes}</p>}

        <section className="avoid-break mt-10 grid grid-cols-2 gap-8 text-sm">
          <div>
            <p className="text-xs text-muted">{t.brand}</p>
            <p className="font-semibold">{order.creator?.full_name ?? '—'}</p>
            <div className="mt-10 border-t border-line-strong pt-1 text-xs text-faint">{t.estimates.signature}</div>
          </div>
          <div>
            <p className="text-xs text-muted">{t.purchases.supplier}</p>
            <p className="font-semibold">{supplier.company_name}</p>
            <div className="mt-10 border-t border-line-strong pt-1 text-xs text-faint">{t.estimates.signature}</div>
          </div>
        </section>
      </article>
      </Fit>
    </>
  )
}
