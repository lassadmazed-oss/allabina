import Link from 'next/link'
import { Banner, Card, Empty, Flash, PageHeader, Pill, btnGhost, btnPrimary, btnSmall, tdCls, thCls } from '@/components/ui'
import { requestPackAction } from '@/lib/actions/partners'
import { requireSupplier } from '@/lib/auth'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getInvoices, getLaunchOffer, getPacks, getRunningPack, getSubscriptions } from '@/lib/partner-queries'
import { launchLeft, launchOpen } from '@/lib/partners'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).partners.subscriptionTitle }
}

/**
 * «اشتراكي وفواتيري» — الشريك يرى باكه الجاري، يطلب باكاً، ويفتح فواتيره ليطبعها.
 * لا دفع من هنا: الطلب يصل الفريق، فيتّصل، يفوتر، ويفعّل.
 */
export default async function PartnerSubscriptionPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const p = t.partners
  const session = await requireSupplier(locale)

  const [packs, running, subscriptions, invoices, offer, { data: supplier }] = await Promise.all([
    getPacks(),
    getRunningPack(session.supplierId),
    getSubscriptions(session.supplierId),
    getInvoices({ supplierId: session.supplierId }),
    getLaunchOffer(),
    sb().from('suppliers').select('requested_pack, status').eq('id', session.supplierId).maybeSingle(),
  ])
  const packName = (code: string) => nameOf(locale, packs.find((x) => x.code === code)) || code
  const tone = { issued: 'amber', paid: 'green', cancelled: 'red' } as const
  const firstTime = subscriptions.length === 0

  return (
    <>
      <PageHeader title={p.subscriptionTitle} lede={p.subscriptionLede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <div className="mb-5 rounded-xl border border-line bg-surface p-4">
        <p className="text-xs text-muted">{p.currentPack}</p>
        {running ? (
          <p id="my-pack" className="display text-lg font-bold text-brand">
            {packName(running.pack_code)} <span className="text-sm font-medium text-ink-soft">· {p.until}</span> <span className="num text-sm text-ink-soft">{formatDate(running.ends_on)}</span>
          </p>
        ) : (
          <p className="text-sm text-muted">{p.noPack}</p>
        )}
      </div>

      {firstTime && launchOpen(offer) && (
        <div className="mb-5">
          <Banner tone="ok">
            {p.launchTitle}: {p.launchRate} <span className="num font-bold">{ltr(`${formatQuantity(offer.rate)} %`)}</span> {p.launchMonths} <span className="num font-bold">{formatQuantity(offer.months)}</span> · {p.launchLeft}:{' '}
            <span className="num font-bold">{formatQuantity(launchLeft(offer))}</span>
          </Banner>
        </div>
      )}

      <ul id="pack-choices" className="grid gap-4 md:grid-cols-3">
        {packs.map((pack) => (
          <li key={pack.code} className={`flex flex-col rounded-2xl border bg-surface p-4 ${running?.pack_code === pack.code ? 'border-brand' : pack.featured ? 'border-gold' : 'border-line'}`}>
            <h2 className="display text-lg font-bold text-brand">{nameOf(locale, pack)}</h2>
            <p className="mt-1">
              <span className="num display text-2xl font-extrabold text-gold">{formatMoney(pack.monthly_price, locale)}</span> <span className="text-xs text-muted">{p.perMonth}</span>
            </p>
            <p className="text-xs text-muted">{t.sim.taxHt}</p>
            <ul className="mt-3 grid gap-1.5 text-sm text-ink">
              <li>
                {p.photosUpTo} <span className="num font-bold">{formatQuantity(pack.max_photos)}</span>
              </li>
              <li>
                {p.articlesUpTo} <span className="num font-bold">{formatQuantity(pack.max_articles)}</span>
              </li>
              <li>{pack.shows_phone ? p.showsPhone : p.leadsOnly}</li>
              {pack.featured && <li className="font-semibold text-gold">{p.isFeatured}</li>}
            </ul>
            <div className="mt-auto pt-4">
              {supplier?.requested_pack === pack.code ? (
                <p className="text-sm font-semibold text-ok">{p.requested}</p>
              ) : (
                <form action={requestPackAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="pack_code" value={pack.code} />
                  <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
                    {p.requestPack}
                  </button>
                </form>
              )}
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs leading-6 text-muted">{p.howBody}</p>

      <Card title={p.invoices} className="mt-5">
        {invoices.length === 0 ? (
          <Empty>{p.noInvoices}</Empty>
        ) : (
          <div className="table-wrap">
            <table id="my-invoices">
              <thead>
                <tr>
                  <th className={thCls}>{p.invoice}</th>
                  <th className={thCls}>{p.pack}</th>
                  <th className={thCls}>{p.totalHT}</th>
                  <th className={thCls}>{p.vat}</th>
                  <th className={thCls}>{p.totalTTC}</th>
                  <th className={thCls}>{t.common.status}</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((i) => (
                  <tr key={i.id}>
                    <td className={tdCls}>
                      <span className="num font-semibold">{ltr(i.ref)}</span>
                      <span className="block text-xs text-muted">{formatDate(i.issued_on)}</span>
                    </td>
                    <td className={tdCls}>
                      {locale === 'ar' ? i.pack_name_ar : i.pack_name_fr}
                      <span className="num block text-xs text-muted">
                        {formatQuantity(i.months)} {p.monthsUnit}
                      </span>
                    </td>
                    <td className={`${tdCls} num`}>{formatMoney(i.amount_ht, locale)}</td>
                    <td className={`${tdCls} num text-muted`}>{formatMoney(i.amount_vat, locale)}</td>
                    <td className={`${tdCls} num font-semibold`}>{formatMoney(i.amount_ttc, locale)}</td>
                    <td className={tdCls}>
                      <Pill tone={tone[i.status]}>{p.statuses[i.status]}</Pill>
                      <Link href={`/${locale}/fournisseur/abonnement/facture/${i.id}`} className={`${btnGhost} ${btnSmall} ms-2`}>
                        {p.print}
                      </Link>
                    </td>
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
