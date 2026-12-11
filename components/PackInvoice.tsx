import AmountWords from '@/components/AmountWords'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { monthsText } from '@/lib/lbina-text'
import { packOfferText } from '@/lib/i18n/v4/pack-offer'
import { BrandLogo } from '@/components/Brand'
import { sellerOf } from '@/lib/company'
import type { Dict, Locale } from '@/lib/i18n'
import type { PackInvoice, PackSettings } from '@/lib/partner-queries'
import { withholdingOf } from '@/lib/retenue'

const cell = 'border-b border-line px-2 py-2 align-top text-sm'
const head = 'border-b-2 border-brand/30 px-2 py-1.5 text-start text-xs font-semibold text-muted'

/**
 * فاتورة باك — الوثيقة التي تُطبع وتُسلَّم للشريك.
 *
 * «الفاكتير تخرج أوتوماتيك، نطبعوها، ونفوترو باليد» (صاحب المشروع، 18/11/2026).
 * أرقامها محفوظة يوم صدورها (القاعدة تمنع تبديلها): دون أداء · الأداء · بالأداء.
 * نفس المكوّن للإدارة وللشريك في فضائه.
 */
export default function PackInvoiceDoc({ invoice, settings, locale, t }: { invoice: PackInvoice; settings: PackSettings; locale: Locale; t: Dict }) {
  const p = t.partners
  const o = packOfferText(locale)
  // the welcome months' line: «0,000» needs no words (AmountWords draws none for 0)
  const zero = formatMoney(0, locale)
  const packName = locale === 'ar' ? invoice.pack_name_ar : invoice.pack_name_fr
  const full = Math.round(invoice.monthly_price * invoice.months * 1000) / 1000
  const sub = invoice.partner_subscriptions
  // ما كُتب في إعدادات الباكات، وإلّا الشركة كما في السجلّ الوطني للمؤسسات
  const seller = sellerOf(settings, locale)
  // الخصم من المورد (04/12/2026، منصّة «تاج»): يتحسب من المجموع بالأداء المحفوظ، والفاتورة الملغاة بلاه
  const rs = invoice.status === 'cancelled' ? null : withholdingOf(invoice.amount_ttc, settings.withholding_rate, settings.withholding_threshold)
  const tone = invoice.status === 'paid' ? 'text-ok' : invoice.status === 'cancelled' ? 'text-bad' : 'text-warn'

  return (
    <article className="print-doc mx-auto max-w-3xl min-w-0 rounded-xl border border-line bg-white p-4 sm:p-10">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-brand pb-4">
        <div>
          <BrandLogo alt={t.brand} className="h-14 w-auto" />
          <p className="mt-1 text-xs text-muted">{t.tagline}</p>
        </div>
        <div className="text-end">
          <h1 className="display text-xl font-bold text-brand">{p.invoice}</h1>
          <p id="invoice-ref" className="num text-sm font-semibold">
            {ltr(invoice.ref)}
          </p>
          <p className="text-xs text-muted">
            {p.issuedOn}: {formatDate(invoice.issued_on)}
          </p>
          {/* «يعمل له فيها ديكسبيراسيون، وقتاش توفى» (04/12/2026): نهاية الاشتراك بالوضوح */}
          {sub && (
            <p id="invoice-ends" className="text-xs font-semibold text-ink">
              {p.endsOn}: {formatDate(sub.ends_on)}
            </p>
          )}
          <p className={`mt-1 text-xs font-bold ${tone}`}>{p.statuses[invoice.status]}</p>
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
          <p className="mt-1 font-semibold text-ink">{invoice.suppliers?.company_name ?? '—'}</p>
          <p className="num text-sm text-ink-soft">{invoice.suppliers ? ltr(invoice.suppliers.ref) : ''}</p>
          {invoice.suppliers?.tax_id && (
            <p className="text-sm text-ink-soft">
              {p.taxId}: <span className="num">{ltr(invoice.suppliers.tax_id)}</span>
            </p>
          )}
          {invoice.suppliers?.address && <p className="text-sm text-ink-soft">{invoice.suppliers.address}</p>}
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
                {p.lineLabel} «{packName}»
              </span>
              {sub && (
                <span className="block text-xs text-muted">
                  {formatDate(sub.starts_on)} {locale === 'ar' ? '←' : '→'} {formatDate(sub.ends_on)}
                </span>
              )}
            </td>
            <td className={`${cell} num`}>
              {monthsText(t.lbina, invoice.months)}
            </td>
            <td className={`${cell} num`}>{formatMoney(invoice.monthly_price, locale)}
            <AmountWords amount={invoice.monthly_price} locale={locale} /></td>
            <td className={`${cell} num text-end`}>{formatMoney(full, locale)}
            <AmountWords amount={full} locale={locale} /></td>
          </tr>
          {invoice.discount_amount > 0 && (
            <tr>
              <td className={cell} colSpan={3}>
                {sub && !sub.launch_offer ? p.discountAnnual : p.discount}
                {/* اشتراك بالعام بثمنه المكتوب: الفاتورة تقول ثمن العام، لا نسبة مدوَّرة */}
                {sub && sub.annual_price !== null && sub.annual_price !== undefined ? (
                  <span className="ms-2 text-xs text-muted">
                    {t.subs.yearPrice}: <span className="num">{formatMoney(Number(sub.annual_price), locale)}
                    <AmountWords amount={Number(sub.annual_price)} locale={locale} /></span>
                  </span>
                ) : (
                  sub &&
                  sub.discount_months > 0 && (
                    <span className="num ms-2 text-xs text-muted">
                      {ltr(`${formatQuantity(Number(sub.discount_rate))} %`)} × {monthsText(t.lbina, sub.discount_months)}
                    </span>
                  )
                )}
              </td>
              <td className={`${cell} num text-end`}>{ltr(`− ${formatMoney(invoice.discount_amount, locale)}`)}
                <AmountWords amount={invoice.discount_amount} locale={locale} />
              </td>
            </tr>
          )}
          {/* الفروع الزايدة على الباك (04/12/2026): العدد × الأشهر × سوم الفرع، بلا تخفيض */}
          {invoice.branches_amount > 0 && (
            <tr id="invoice-branches">
              <td className={cell}>
                <span className="font-semibold">{p.branchesLine}</span>
                <span className="block text-xs text-muted">
                  {p.branchesCount}: <span className="num">{formatQuantity(invoice.extra_branches)}</span>
                </span>
              </td>
              <td className={`${cell} num`}>
                {monthsText(t.lbina, invoice.months)}
              </td>
              <td className={`${cell} num`}>{formatMoney(invoice.branch_monthly_price, locale)}
              <AmountWords amount={invoice.branch_monthly_price} locale={locale} /></td>
              <td className={`${cell} num text-end`}>{formatMoney(invoice.branches_amount, locale)}
              <AmountWords amount={invoice.branches_amount} locale={locale} /></td>
            </tr>
          )}
          {/* owner 10/12/2026: the welcome months, a line at 0 — «they pay one month and they get the 2 or 3 or 4 free» */}
          {(invoice.free_months ?? 0) > 0 && (
            <tr id="invoice-welcome">
              <td className={cell}>
                <span className="font-semibold">{o.invoiceFree((invoice.free_months ?? 0))}</span>
                <span className="block text-xs text-muted">{o.invoiceFreeNote}</span>
              </td>
              <td className={`${cell} num`}>
                {monthsText(t.lbina, invoice.free_months ?? 0)}
              </td>
              <td className={`${cell} num`}>{zero}</td>
              <td className={`${cell} num text-end`}>{zero}</td>
            </tr>
          )}
        </tbody>
      </table>

      {/* دون أداء · الأداء · بالأداء — «الوحدة وحدها» */}
      <dl id="invoice-totals" className="ms-auto mt-4 grid w-full max-w-xs gap-1 text-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <dt className="text-muted">{p.totalHT}</dt>
          <dd className="num font-semibold">{formatMoney(invoice.amount_ht, locale)}</dd>
          <dd className="basis-full text-end">
            <AmountWords amount={invoice.amount_ht} locale={locale} />
          </dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <dt className="text-muted">
            {p.vat} <span className="num">{ltr(`(${formatQuantity(invoice.vat_rate)} %)`)}</span>
          </dt>
          <dd className="num font-semibold">{formatMoney(invoice.amount_vat, locale)}</dd>
          <dd className="basis-full text-end">
            <AmountWords amount={invoice.amount_vat} locale={locale} />
          </dd>
        </div>
        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-4 border-t-2 border-brand/30 pt-2">
          <dt className="display font-bold text-brand">{p.totalTTC}</dt>
          <dd className="num display text-lg font-extrabold text-brand">{formatMoney(invoice.amount_ttc, locale)}</dd>
          <dd className="basis-full text-end">
            {/* «اكتب تحت منه بلسان القلم» (21/11/2026): مبلغ الفاتورة بالحروف، كما في كلّ فاتورة */}
            <AmountWords amount={invoice.amount_ttc} locale={locale} label className="text-ink" />
          </dd>
        </div>
        {rs && (
          <>
            <div id="invoice-withholding" className="flex flex-wrap items-baseline justify-between gap-4 pt-1">
              <dt className="text-muted">
                {p.withholding} <span className="num">{ltr(`(${formatQuantity(rs.rate)} %)`)}</span>
              </dt>
              <dd className="num font-semibold">{ltr(`− ${formatMoney(rs.amount, locale)}`)}</dd>
              <dd className="basis-full text-end">
                <AmountWords amount={rs.amount} locale={locale} />
              </dd>
              <dd className="basis-full text-xs leading-5 text-muted">{p.withholdingNote}</dd>
            </div>
            <div id="invoice-net" className="flex flex-wrap items-baseline justify-between gap-4 border-t border-line pt-2">
              <dt className="font-bold text-ink">{p.netToPay}</dt>
              <dd className="num text-base font-extrabold text-ink">{formatMoney(rs.net, locale)}</dd>
              <dd className="basis-full text-end">
                <AmountWords amount={rs.net} locale={locale} />
              </dd>
            </div>
          </>
        )}
      </dl>

      <footer className="mt-8 border-t border-line pt-3 text-xs leading-6 text-muted">
        {invoice.status === 'paid' && invoice.paid_on ? (
          <p className="font-semibold text-ok">
            {p.paidOn} {formatDate(invoice.paid_on)}
            {invoice.payment_method ? ` · ${(t.purchases.methods as Record<string, string>)[invoice.payment_method] ?? invoice.payment_method}` : ''}
          </p>
        ) : invoice.status === 'cancelled' ? (
          <p className="font-semibold text-bad">
            {p.statuses.cancelled}
            {invoice.cancel_reason ? ` — ${invoice.cancel_reason}` : ''}
            {/* تخلّصت ثمّ تلغات بالغلط (11/12/2026): نهار الخلاص يقعد كتاريخ */}
            {invoice.paid_on ? <span className="block font-normal text-muted">{`${p.paidThenCancelled} ${formatDate(invoice.paid_on)}`}</span> : null}
          </p>
        ) : (
          <p>{p.offPlatform}</p>
        )}
      </footer>
    </article>
  )
}
