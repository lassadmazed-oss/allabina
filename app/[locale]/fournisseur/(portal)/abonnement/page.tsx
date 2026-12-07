import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import PackBenefits from '@/components/PackBenefits'
import PackPrice from '@/components/PackPrice'
import RenewalNotice from '@/components/RenewalNotice'
import { Banner, Card, Empty, Flash, PageHeader, Pill, btnGhost, btnPrimary, btnSmall, tdCls } from '@/components/ui'
import { requestPackAction } from '@/lib/actions/partners'
import { requireSupplier } from '@/lib/auth'
import { formatDate, formatMoney, formatPercent, formatQuantity, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getInvoices, getLaunchOffer, getPackSettings, getPacks, getRenewalState, getRunningPack, getSubscriptions, type PackInvoice } from '@/lib/partner-queries'
import { launchLeft, launchOpen, packAudience, packFits, packPeriods, periodPrice } from '@/lib/partners'
import { withholdingOf } from '@/lib/retenue'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).partners.subscriptionTitle }
}

const COLUMNS: Record<number, string> = { 1: '', 2: 'md:grid-cols-2', 3: 'md:grid-cols-3', 4: 'md:grid-cols-2 xl:grid-cols-4' }

/**
 * «اشتراكي وفواتيري» — الشريك يرى مستواه الجاري، يطلب باكاً أو تجديداً، ويفتح فواتيره ليطبعها.
 * الباكات المعروضة هي المعروضة لمهنته، ومكتوبة بلغتها. لا دفع من هنا: الطلب يصل الفريق،
 * فيتّصل، يفوتر، ويفعّل.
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
  const s = t.subs
  const session = await requireSupplier(locale)

  const [allPacks, running, subscriptions, invoices, offer, settings, renewal, { data: supplier }] = await Promise.all([
    getPacks(),
    getRunningPack(session.supplierId),
    getSubscriptions(session.supplierId),
    getInvoices({ supplierId: session.supplierId }),
    getLaunchOffer(),
    getPackSettings(),
    getRenewalState(session.supplierId),
    sb().from('suppliers').select('requested_pack, requested_period, status, trade').eq('id', session.supplierId).maybeSingle(),
  ])
  const trade = (supplier?.trade as string | undefined) ?? null
  // الخصم من المورد والصافي (04/12/2026، «زيد الخصم والصافي في فضاء الشريك زادة»): بنفس حساب الفاتورة
  const rsOf = (i: PackInvoice) => (i.status === 'cancelled' ? null : withholdingOf(i.amount_ttc, settings.withholding_rate, settings.withholding_threshold))
  const anyWithholding = invoices.some((i) => rsOf(i) !== null)
  const audience = packAudience(trade)
  const packs = allPacks.filter((x) => packFits(x, trade))
  const packName = (code: string) => nameOf(locale, allPacks.find((x) => x.code === code)) || code
  const tone = { issued: 'amber', paid: 'green', cancelled: 'red' } as const
  const firstTime = subscriptions.length === 0

  return (
    <>
      <PageHeader title={p.subscriptionTitle} lede={p.subscriptionLede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <RenewalNotice state={renewal} locale={locale} t={t} />

      <div className="mb-5 rounded-xl border border-line bg-surface p-4">
        <p className="text-xs text-muted">{p.currentPack}</p>
        {running && !running.is_free ? (
          <p id="my-pack" className="display text-lg font-semibold text-ink">
            {packName(running.pack_code)} <span className="text-sm font-medium text-ink-soft">· {p.until}</span> <span className="num text-sm text-ink-soft">{formatDate(running.ends_on)}</span>
          </p>
        ) : running ? (
          <p id="my-pack" className="text-sm text-ink">
            <span className="display text-lg font-bold text-ok">{packName(running.pack_code)}</span> <span className="ms-2">{p.freeYours}</span> <span className="text-ink-soft">{p.freeUpgrade}</span>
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
      {settings.annual_discount_rate > 0 && (
        <p id="annual-offer" className="mb-5 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink">
          {p.annualOffer} <span className="num font-bold text-gold">{formatPercent(settings.annual_discount_rate)}</span>
        </p>
      )}

      <ul id="pack-choices" className={`grid gap-4 ${COLUMNS[packs.length] ?? 'md:grid-cols-3'}`}>
        {packs.map((pack) => (
          <li key={pack.code} className={`flex flex-col rounded-[22px] border-[1.5px] bg-surface p-5 shadow-xs ${running?.pack_code === pack.code ? 'border-ink' : pack.featured ? 'border-gold-light' : 'border-line'}`}>
            <h2 className="display text-lg font-semibold text-ink">{nameOf(locale, pack)}</h2>
            {pack.is_free ? (
              <>
                <p className="mt-1">
                  <span className="display text-2xl font-extrabold text-ok">{p.freeTag}</span>
                </p>
                <p className="text-xs text-muted">{p.freeNote}</p>
              </>
            ) : (
              <PackPrice pack={pack} annualRate={settings.annual_discount_rate} locale={locale} t={t} />
            )}
            <div className="mt-3">
              <PackBenefits pack={pack} audience={audience} t={t} dense />
            </div>
            <div className="mt-auto pt-4">
              {pack.is_free ? null : supplier?.requested_pack === pack.code ? (
                <p className="text-sm font-semibold text-ok">{supplier.requested_period === 'year' ? s.askedYear : supplier.requested_period === 'month' ? s.askedMonth : p.requested}</p>
              ) : (
                <form action={requestPackAction} className="grid gap-2.5">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="pack_code" value={pack.code} />
                  {/* «هو يختار»: بالشهر ولّا بالعام — كان الباك يتباع بالاثنين */}
                  {packPeriods(pack).length > 1 ? (
                    <fieldset className="grid gap-1.5">
                      <legend className="mb-1 font-display text-[0.8125rem] font-medium text-ink">{s.choose}</legend>
                      {packPeriods(pack).map((period, index) => (
                        <label key={period} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-[14px] border-[1.5px] border-line bg-white px-3 py-2 text-sm transition hover:border-[#cfc8b6] has-[:checked]:border-ink has-[:checked]:bg-gold-soft">
                          <input id={`period-${pack.code}-${period}`} type="radio" name="period" value={period} defaultChecked={index === 0} className="accent-brand" />
                          <span className="min-w-0 flex-1 font-semibold text-ink">{period === 'year' ? s.byYear : s.byMonth}</span>
                          <span className="num shrink-0 text-ink-soft">{formatMoney(periodPrice(pack, period, settings.annual_discount_rate), locale)}
                          <AmountWords amount={periodPrice(pack, period, settings.annual_discount_rate)} locale={locale} /></span>
                        </label>
                      ))}
                    </fieldset>
                  ) : (
                    <input type="hidden" name="period" value={packPeriods(pack)[0] ?? 'month'} />
                  )}
                  <div>
                    <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
                      {p.requestPack}
                    </button>
                  </div>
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
                  <th className="ui-th">{p.invoice}</th>
                  <th className="ui-th">{p.pack}</th>
                  <th className="ui-th">{p.totalHT}</th>
                  <th className="ui-th">{p.vat}</th>
                  <th className="ui-th">{p.totalTTC}</th>
                  <th className="ui-th">{p.withholding}</th>
                  <th className="ui-th">{p.netToPay}</th>
                  <th className="ui-th">{t.common.status}</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((i) => {
                  const rs = rsOf(i)
                  // الملغاة بلا صافي؛ تحت السقف الصافي = بالأداء
                  const net = i.status === 'cancelled' ? null : rs ? rs.net : i.amount_ttc
                  return (
                  <tr key={i.id}>
                    <td className="ui-td">
                      <span className="num font-semibold">{ltr(i.ref)}</span>
                      <span className="block text-xs text-muted">{formatDate(i.issued_on)}</span>
                    </td>
                    <td className="ui-td">
                      {locale === 'ar' ? i.pack_name_ar : i.pack_name_fr}
                      <span className="num block text-xs text-muted">
                        {formatQuantity(i.months)} {p.monthsUnit}
                      </span>
                    </td>
                    <td className={`${tdCls} num`}>{formatMoney(i.amount_ht, locale)}
                    <AmountWords amount={i.amount_ht} locale={locale} /></td>
                    <td className={`${tdCls} num text-muted`}>{formatMoney(i.amount_vat, locale)}
                    <AmountWords amount={i.amount_vat} locale={locale} /></td>
                    <td className={`${tdCls} num font-semibold`}>{formatMoney(i.amount_ttc, locale)}
                    <AmountWords amount={i.amount_ttc} locale={locale} /></td>
                    <td className={`${tdCls} num text-muted`}>
                      {rs ? (
                        <>
                          {ltr(`− ${formatMoney(rs.amount, locale)}`)}
                          <AmountWords amount={rs.amount} locale={locale} />
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className={`${tdCls} num font-semibold`}>
                      {net === null ? (
                        '—'
                      ) : (
                        <>
                          {formatMoney(net, locale)}
                          <AmountWords amount={net} locale={locale} />
                        </>
                      )}
                    </td>
                    <td className="ui-td">
                      <Pill tone={tone[i.status]}>{p.statuses[i.status]}</Pill>
                      <Link href={`/${locale}/fournisseur/abonnement/facture/${i.id}`} className={`${btnGhost} ${btnSmall} ms-2`}>
                        {p.print}
                      </Link>
                    </td>
                  </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {anyWithholding && <p id="my-invoices-withholding" className="mt-3 text-xs leading-6 text-muted">{p.withholdingPartnerNote}</p>}
        {/* «كشف حسابي» (04/12/2026): فواتيرو إلى غاية نهار، بالأداء والخصم والصافي، ويتطبع */}
        {invoices.length > 0 && (
          <Link id="my-statement-link" href={`/${locale}/fournisseur/abonnement/kashf`} className={`${btnGhost} ${btnSmall} mt-3`}>
            {t.kashf.myTitle}
          </Link>
        )}
      </Card>
    </>
  )
}
