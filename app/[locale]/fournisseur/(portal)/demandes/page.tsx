import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { Card, Empty, Flash, PageHeader, Pill, tdCls, thCls, type Tone } from '@/components/ui'
import { requireSupplier } from '@/lib/auth'
import { formatDate, formatMoney, formatNumber, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getGovernorates } from '@/lib/queries'
import { getRfqsFor, isRfqOpen } from '@/lib/supplier-rfq'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).portal.rfqTitle }
}

const QUOTE_TONE: Record<string, Tone> = { submitted: 'blue', accepted: 'green', declined: 'gray' }

/**
 * «Demandes de devis» (§12.3) و«Historique des offres commerciales» (§2.3):
 * كلّ ما استُشير فيه هذا المزوّد، مفتوحاً كان أو مغلقاً، وعرضه عليه ومآله.
 */
export default async function SupplierRfqsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireSupplier(locale)
  const base = `/${locale}/fournisseur/demandes`

  const [rfqs, governorates] = await Promise.all([getRfqsFor(session.supplierId), getGovernorates()])

  return (
    <>
      <PageHeader title={t.portal.rfqTitle} lede={t.portal.rfqLede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <Card>
        {rfqs.length === 0 ? (
          <Empty>{t.portal.rfqEmpty}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className={thCls}>{t.portal.rfqOne}</th>
                  <th className={thCls}>{t.common.status}</th>
                  <th className={thCls}>{t.portal.deliveryTo}</th>
                  <th className={thCls}>{t.portal.neededBy}</th>
                  <th className={thCls}>{t.portal.itemsCount}</th>
                  <th className={thCls}>{t.portal.quoteTitle}</th>
                </tr>
              </thead>
              <tbody>
                {rfqs.map((r) => {
                  const open = isRfqOpen(r.status)
                  return (
                    <tr key={r.id}>
                      <td className={tdCls}>
                        <Link href={`${base}/${r.id}`} className="num font-semibold text-brand underline-offset-4 hover:underline">
                          {ltr(r.ref)}
                        </Link>
                        <span className="block text-xs text-faint">{formatDate(r.submitted_at)}</span>
                      </td>
                      <td className={tdCls}>
                        <Pill tone={open ? 'amber' : 'gray'}>{open ? t.portal.rfqStateOpen : t.portal.rfqStateClosed}</Pill>
                      </td>
                      <td className={`${tdCls} text-muted`}>{r.governorate_code ? nameOf(locale, governorates.find((g) => g.code === r.governorate_code)) : '—'}</td>
                      <td className={`${tdCls} text-muted`}>{formatDate(r.needed_by)}</td>
                      <td className={`${tdCls} num`}>{formatNumber(r.items)}</td>
                      <td className={tdCls}>
                        {r.quote ? (
                          <span className="flex flex-wrap items-center gap-2">
                            <Pill tone={QUOTE_TONE[r.quote.status] ?? 'gray'}>{(t.portal.quoteStatus as Record<string, string>)[r.quote.status] ?? r.quote.status}</Pill>
                            <span className="num text-sm font-semibold">{formatMoney(r.quote.total, locale)}
                            <AmountWords amount={r.quote.total} locale={locale} /></span>
                          </span>
                        ) : open ? (
                          <Link href={`${base}/${r.id}`} className="text-sm font-semibold text-gold underline underline-offset-4">
                            {t.portal.answer}
                          </Link>
                        ) : (
                          <span className="text-sm text-faint">{t.portal.notAnswered}</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}
