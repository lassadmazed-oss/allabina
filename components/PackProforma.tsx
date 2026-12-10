import AmountWords from '@/components/AmountWords'
import { BrandLogo } from '@/components/Brand'
import { sellerOf } from '@/lib/company'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { monthsText } from '@/lib/lbina-text'
import { packOfferText } from '@/lib/i18n/v4/pack-offer'
import type { Dict, Locale } from '@/lib/i18n'
import type { PaymentPref } from '@/lib/partner-page'
import type { PackSettings } from '@/lib/partner-queries'
import type { SubscriptionQuote } from '@/lib/partners'
import { withholdingOf } from '@/lib/retenue'

const cell = 'border-b border-line px-2 py-2 align-top text-sm'
const head = 'border-b-2 border-brand/30 px-2 py-1.5 text-start text-xs font-semibold text-muted'

/**
 * الفاتورة الأولية لطلب باك — «صفحتي للعموم» (05/12/2026، ملفّ صاحب المشروع: «معاينة وطباعة الفاتورة Proforma»).
 *
 * ما هيش فاتورة: ما عندهاش رقم وما تتسجّلش. تورّي للشريك شنوّة باش يخرج في الفاتورة الرسمية كي يقبل الفريق
 * طلبو — بنفس الحساب (`quoteSubscription`، وهو حساب `subscribe_partner` في القاعدة): الثمن الكامل، التخفيض
 * (عرض الانطلاق ولّا العام، الأكبر وحدو)، الفروع الزايدة، الأداء، والخصم من المورد كي يتطبّق.
 * الفريق ينجّم يبدّل المدّة ولّا التاريخ وقت القبول: الأرقام المعتمدة هي أرقام الفاتورة الرسمية.
 */
export default function PackProforma({
  partner,
  packName,
  monthly,
  months,
  quote,
  branches,
  payment,
  settings,
  today,
  locale,
  t,
}: {
  partner: { company_name: string; ref: string; tax_id: string | null; address: string | null }
  packName: string
  monthly: number
  months: number
  quote: SubscriptionQuote
  /** الفروع الزايدة على الباك وسوم الواحد في الشهر؛ null = ما ثمّاش */
  branches: { count: number; monthlyPrice: number } | null
  payment: PaymentPref | null
  settings: PackSettings
  today: string
  locale: Locale
  t: Dict
}) {
  const p = t.partners
  const k = t.safhati
  const seller = sellerOf(settings, locale)
  const rs = withholdingOf(quote.ttc, settings.withholding_rate, settings.withholding_threshold)
  const o = packOfferText(locale)
  // the welcome months' line: «0,000» needs no words (AmountWords draws none for 0)
  const zero = formatMoney(0, locale)

  return (
    <article id="proforma" className="print-doc mx-auto max-w-3xl min-w-0 rounded-xl border border-line bg-white p-4 sm:p-10">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-brand pb-4">
        <div>
          <BrandLogo alt={t.brand} className="h-14 w-auto" />
          <p className="mt-1 text-xs text-muted">{t.tagline}</p>
        </div>
        <div className="text-end">
          <h1 className="display text-xl font-bold text-brand">{k.proforma.title}</h1>
          {locale === 'ar' && (
            <p lang="fr" className="text-xs font-semibold text-muted">
              {ltr(k.proforma.latin)}
            </p>
          )}
          <p className="text-xs text-muted">
            {k.proforma.date}: <span className="num">{formatDate(today)}</span>
          </p>
        </div>
      </header>

      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <section>
          <h2 className="text-xs font-semibold text-muted">{p.seller}</h2>
          <p className="mt-1 font-semibold text-ink">{seller.name}</p>
          <p className="text-sm text-ink-soft">
            {p.taxId}: <span className="num">{ltr(seller.taxId)}</span>
          </p>
          <p className="text-sm text-ink-soft">{seller.address}</p>
        </section>
        <section>
          <h2 className="text-xs font-semibold text-muted">{p.client}</h2>
          <p className="mt-1 font-semibold text-ink">
            <bdi>{partner.company_name}</bdi>
          </p>
          <p className="num text-sm text-ink-soft">{ltr(partner.ref)}</p>
          {partner.tax_id && (
            <p className="text-sm text-ink-soft">
              {p.taxId}: <span className="num">{ltr(partner.tax_id)}</span>
            </p>
          )}
          {partner.address && <p className="text-sm text-ink-soft">{partner.address}</p>}
        </section>
      </div>

      <table className="mt-6 w-full border-collapse">
        <thead>
          <tr>
            <th className={head}>{p.designation}</th>
            <th className={head}>{p.period}</th>
            <th className={head}>{p.unitPrice}</th>
            <th className={`${head} text-end`}>{p.totalHT}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className={cell}>
              <span className="font-semibold">
                {p.lineLabel} «<bdi>{packName}</bdi>»
              </span>
            </td>
            <td className={`${cell} num`}>
              {monthsText(t.lbina, months)}
            </td>
            <td className={`${cell} num`}>
              {formatMoney(monthly, locale)}
              <AmountWords amount={monthly} locale={locale} />
            </td>
            <td className={`${cell} num text-end`}>
              {formatMoney(quote.full, locale)}
              <AmountWords amount={quote.full} locale={locale} />
            </td>
          </tr>
          {quote.discount > 0 && (
            <tr id="proforma-discount">
              <td className={cell} colSpan={3}>
                {quote.kind === 'annual' ? p.discountAnnual : p.discount}
              </td>
              <td className={`${cell} num text-end`}>
                {ltr(`− ${formatMoney(quote.discount, locale)}`)}
                <AmountWords amount={quote.discount} locale={locale} />
              </td>
            </tr>
          )}
          {branches && quote.branches > 0 && (
            <tr id="proforma-branches">
              <td className={cell}>
                <span className="font-semibold">{p.branchesLine}</span>
                <span className="block text-xs text-muted">
                  {p.branchesCount}: <span className="num">{formatQuantity(branches.count)}</span>
                </span>
              </td>
              <td className={`${cell} num`}>
                {monthsText(t.lbina, months)}
              </td>
              <td className={`${cell} num`}>
                {formatMoney(branches.monthlyPrice, locale)}
                <AmountWords amount={branches.monthlyPrice} locale={locale} />
              </td>
              <td className={`${cell} num text-end`}>
                {formatMoney(quote.branches, locale)}
                <AmountWords amount={quote.branches} locale={locale} />
              </td>
            </tr>
          )}
          {/* owner 10/12/2026: the welcome months, a line at 0 — «they pay one month and they get the 2 or 3 or 4 free» */}
          {quote.freeMonths > 0 && (
            <tr id="proforma-welcome">
              <td className={cell}>
                <span className="font-semibold">{o.invoiceFree(quote.freeMonths)}</span>
                <span className="block text-xs text-muted">{o.invoiceFreeNote}</span>
              </td>
              <td className={`${cell} num`}>
                {monthsText(t.lbina, quote.freeMonths)}
              </td>
              <td className={`${cell} num`}>{zero}</td>
              <td className={`${cell} num text-end`}>{zero}</td>
            </tr>
          )}
        </tbody>
      </table>

      {/* دون أداء · الأداء · بالأداء — كيما في الفاتورة الرسمية */}
      <dl id="proforma-totals" className="ms-auto mt-4 grid w-full max-w-xs gap-1 text-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <dt className="text-muted">{p.totalHT}</dt>
          <dd className="num font-semibold">{formatMoney(quote.ht, locale)}</dd>
          <dd className="basis-full text-end">
            <AmountWords amount={quote.ht} locale={locale} />
          </dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <dt className="text-muted">
            {p.vat} <span className="num">{ltr(`(${formatQuantity(settings.vat_rate)} %)`)}</span>
          </dt>
          <dd className="num font-semibold">{formatMoney(quote.vat, locale)}</dd>
          <dd className="basis-full text-end">
            <AmountWords amount={quote.vat} locale={locale} />
          </dd>
        </div>
        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-4 border-t-2 border-brand/30 pt-2">
          <dt className="display font-bold text-brand">{p.totalTTC}</dt>
          <dd className="num display text-lg font-extrabold text-brand">{formatMoney(quote.ttc, locale)}</dd>
          <dd className="basis-full text-end">
            <AmountWords amount={quote.ttc} locale={locale} label className="text-ink" />
          </dd>
        </div>
        {rs && (
          <>
            <div id="proforma-withholding" className="flex flex-wrap items-baseline justify-between gap-4 pt-1">
              <dt className="text-muted">
                {p.withholding} <span className="num">{ltr(`(${formatQuantity(rs.rate)} %)`)}</span>
              </dt>
              <dd className="num font-semibold">{ltr(`− ${formatMoney(rs.amount, locale)}`)}</dd>
              <dd className="basis-full text-end">
                <AmountWords amount={rs.amount} locale={locale} />
              </dd>
              <dd className="basis-full text-xs leading-5 text-muted">{p.withholdingNote}</dd>
            </div>
            <div id="proforma-net" className="flex flex-wrap items-baseline justify-between gap-4 border-t border-line pt-2">
              <dt className="font-bold text-ink">{p.netToPay}</dt>
              <dd className="num text-base font-extrabold text-ink">{formatMoney(rs.net, locale)}</dd>
              <dd className="basis-full text-end">
                <AmountWords amount={rs.net} locale={locale} />
              </dd>
            </div>
          </>
        )}
      </dl>

      <footer className="mt-8 grid gap-1.5 border-t border-line pt-3 text-xs leading-6 text-muted">
        <p id="proforma-note" className="font-semibold text-ink">
          {k.proforma.note}
        </p>
        {payment && (
          <p>
            {k.thanks.payment}: <span className="font-semibold text-ink">{k.packs.pay[payment]}</span>
          </p>
        )}
        <p>{p.offPlatform}</p>
      </footer>
    </article>
  )
}
