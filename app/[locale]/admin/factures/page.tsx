import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { Chips, Empty, MoreItem, Notice, PageHead, Table, btn, type Col } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { Pill } from '@/components/ui'
import { requirePartnerMoney } from '@/lib/partner-office-guard'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { monthsText } from '@/lib/lbina-text'
import { getDict, toLocale } from '@/lib/i18n'
import { invoiceTotals } from '@/lib/invoices'
import { getInvoiceMonths, getInvoices, getPackSettings, isMonth } from '@/lib/partner-queries'
import { INVOICE_STATUSES } from '@/lib/partners'
import { withholdingOf } from '@/lib/retenue'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).subs.invTitle }
}

/**
 * الفواتير (صاحب المشروع، 21/11/2026): «الفاكتيراسيون وحدها … نجم نتبعها … نعطي للكونتابل من بعد، الفاكتيراسيون
 * تبدا مريقله». كلّ فواتير الباكات في بلاصة وحدة: بالحالة، بالشهر، بالبحث؛ المجاميع فوق؛ والجدول ينزل
 * للمحاسب بنفس الترشيح. الخلاص يتسجّل من ورقة الفاتورة.
 */
export default async function InvoicesPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string; statut?: string; mois?: string; q?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  await requirePartnerMoney(locale)
  const p = t.partners
  const s = t.subs

  const status = (INVOICE_STATUSES as readonly string[]).includes(sp.statut ?? '') ? sp.statut : undefined
  const month = isMonth(sp.mois) ? sp.mois : undefined
  const q = (sp.q ?? '').trim().slice(0, 80)
  const [invoices, months, settings] = await Promise.all([getInvoices({ status, month, q, limit: 2000 }), getInvoiceMonths(), getPackSettings()])
  const totals = invoiceTotals(invoices, { rate: settings.withholding_rate, threshold: settings.withholding_threshold })
  const tone = { issued: 'amber', paid: 'green', cancelled: 'red' } as const
  const base = `/${locale}/admin/factures`
  /** نفس الترشيح في كلّ رابط: الحالة تتبدّل، الشهر والبحث يقعدو */
  const href = (next: { statut?: string }) => {
    const qs = new URLSearchParams()
    if (next.statut) qs.set('statut', next.statut)
    if (month) qs.set('mois', month)
    if (q) qs.set('q', q)
    const text = qs.toString()
    return text ? `${base}?${text}` : base
  }
  const exportQs = new URLSearchParams()
  if (status) exportQs.set('statut', status)
  if (month) exportQs.set('mois', month)
  if (q) exportQs.set('q', q)
  const methods = t.purchases.methods as Record<string, string>
  // آخر خانة: المبلغ نفسه، ليُكتب تحته بالحروف («بلسان القلم»، 21/11/2026)؛ العدد بلا حروف
  const sums: [string, string, 'ink' | 'ok' | 'warn', number | null][] = [
    [s.count, formatQuantity(totals.count), 'ink', null],
    [s.sumHT, formatMoney(totals.ht, locale), 'ink', totals.ht],
    [s.sumVAT, formatMoney(totals.vat, locale), 'ink', totals.vat],
    [s.sumTTC, formatMoney(totals.ttc, locale), 'ink', totals.ttc],
    // «زيد الخصم والصافي في مجاميع شاشة الفواتير زادة» (04/12/2026): بنفس حساب الفاتورة وملفّ CSV
    [s.sumWithholding, formatMoney(totals.withholding, locale), 'ink', totals.withholding],
    [s.sumNet, formatMoney(totals.net, locale), 'ink', totals.net],
    [s.sumPaid, formatMoney(totals.paid, locale), 'ok', totals.paid],
    [s.sumDue, formatMoney(totals.due, locale), 'warn', totals.due],
  ]

  const cancelled = invoices.some((i) => i.status === 'cancelled')
  // compact (owner 08/12/2026): the kit's table; on a phone 2 cards per row with the invoice, the partner, the total and the state
  const cols: Col[] = [
    { key: 'ref', label: p.invoice, num: true, phone: 'title' },
    { key: 'partner', label: s.partner, phone: 'sub' },
    { key: 'pack', label: p.pack, phone: 'hide' },
    { key: 'ht', label: p.totalHT, num: true, phone: 'hide' },
    { key: 'vat', label: s.sumVAT, num: true, phone: 'hide' },
    { key: 'ttc', label: p.totalTTC, num: true, phone: 'meta' },
    { key: 'withholding', label: p.withholding, num: true, phone: 'hide' },
    { key: 'net', label: p.netToPay, num: true, phone: 'hide' },
    { key: 'status', label: t.common.status, phone: 'meta' },
  ]

  return (
    <>
      {/* compact (owner 08/12/2026, «admin compact»): no lede; the export on the title row, the requests page behind «⋯»; the
          eight sums in ONE strip; statuses, month and search on ONE row; the table scrolls in its own box */}
      <PageHead
        title={s.invTitle}
        action={
          invoices.length > 0 ? (
            <a id="invoice-export" href={`${base}/export${exportQs.toString() ? `?${exportQs.toString()}` : ''}`} title={s.exportHint} className={btn('gold', 'sm')}>
              <span>{s.exportCsv}</span>
            </a>
          ) : undefined
        }
        more={<MoreItem href={`/${locale}/admin/abonnements`} ai="handshake" label={s.title} />}
        moreLabel={t.v4admin.more}
        closeLabel={t.v4admin.close}
        moreId="invoices-more"
      >
        <div className="ak-filterbar">
          <Chips
            label={t.common.status}
            items={[
              { href: href({}), label: t.estimates.anyStatus, on: !status },
              ...INVOICE_STATUSES.map((x) => ({ href: href({ statut: x }), label: p.statuses[x], on: x === status })),
            ]}
          />
          <form id="invoice-filter" className="aa-filter" role="search">
            {status && <input type="hidden" name="statut" value={status} />}
            <select id="inv-month" name="mois" defaultValue={month ?? ''} dir="ltr" aria-label={s.month} className="aa-filter-sel num">
              <option value="">{s.allMonths}</option>
              {months.map((m) => (
                <option key={m} value={m}>
                  {`${m.slice(5, 7)}/${m.slice(0, 4)}`}
                </option>
              ))}
            </select>
            <input id="inv-q" type="search" name="q" defaultValue={q} maxLength={80} placeholder={s.search} aria-label={t.common.search} className="aa-filter-in" enterKeyHint="search" />
            <button type="submit" className={btn('line', 'sm')}>
              {s.filter}
            </button>
            {(month || q) && (
              <Link href={status ? `${base}?statut=${status}` : base} className={btn('quiet', 'sm')}>
                {s.reset}
              </Link>
            )}
          </form>
        </div>
      </PageHead>
      <Notice ok={sp.ok} err={sp.err} t={t} />

      <dl id="invoice-sums" className="aa-strip aa-strip--sums">
        {sums.map(([label, value, color, amount]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className={`num ${color === 'ok' ? 'text-ok' : color === 'warn' ? 'text-warn' : 'text-brand'}`}>{value}</dd>
            <dd>
              <AmountWords amount={amount} locale={locale} />
            </dd>
          </div>
        ))}
      </dl>

      {invoices.length === 0 ? (
        <Empty ai="wallet" title={p.noInvoices} />
      ) : (
        <>
          <Fit className="ak-fit--card ak-fit--duo" label={s.invTitle}>
            <Table
              dense
              caption={s.invTitle}
              cols={cols}
              rows={invoices.map((i) => {
                // الخصم من المورد والصافي في كلّ سطر (04/12/2026، «زيد الخصم والصافي في شاشة الفواتير زادة»): بنفس حساب الفاتورة والمجاميع
                const rs = i.status === 'cancelled' ? null : withholdingOf(i.amount_ttc, settings.withholding_rate, settings.withholding_threshold)
                // الملغاة بلا صافي؛ تحت السقف الصافي = بالأداء
                const net = i.status === 'cancelled' ? null : rs ? rs.net : i.amount_ttc
                return {
                  key: i.id,
                  tone: i.status === 'cancelled' ? ('dim' as const) : undefined,
                  cells: {
                    ref: (
                      <>
                        <Link href={`${base}/${i.id}`} className="num font-semibold text-brand underline-offset-4 hover:underline">
                          {ltr(i.ref)}
                        </Link>
                        <span className="num block text-xs font-normal text-muted">{formatDate(i.issued_on)}</span>
                      </>
                    ),
                    partner: (
                      <>
                        <Link href={`/${locale}/admin/fournisseurs/${i.supplier_id}#pack`} className="underline-offset-4 hover:underline">
                          {i.suppliers?.company_name ?? '—'}
                        </Link>
                        {i.suppliers && <span className="num block text-xs text-muted">{ltr(i.suppliers.ref)}</span>}
                      </>
                    ),
                    pack: (
                      <>
                        {locale === 'ar' ? i.pack_name_ar : i.pack_name_fr}
                        <span className="num block text-xs text-muted">
                          {monthsText(t.lbina, i.months)}
                        </span>
                        {i.partner_subscriptions && (
                          <span className="num block text-xs whitespace-nowrap text-muted">
                            {formatDate(i.partner_subscriptions.starts_on)} {locale === 'ar' ? '←' : '→'} {formatDate(i.partner_subscriptions.ends_on)}
                          </span>
                        )}
                      </>
                    ),
                    ht: (
                      <>
                        {formatMoney(i.amount_ht, locale)}
                        <AmountWords amount={i.amount_ht} locale={locale} />
                      </>
                    ),
                    vat: (
                      <span className="text-muted">
                        {formatMoney(i.amount_vat, locale)}
                        <AmountWords amount={i.amount_vat} locale={locale} />
                      </span>
                    ),
                    ttc: (
                      <span className="font-semibold">
                        {formatMoney(i.amount_ttc, locale)}
                        <AmountWords amount={i.amount_ttc} locale={locale} />
                      </span>
                    ),
                    withholding: rs ? (
                      <span className="text-muted">
                        {ltr(`− ${formatMoney(rs.amount, locale)}`)}
                        <AmountWords amount={rs.amount} locale={locale} />
                      </span>
                    ) : (
                      '—'
                    ),
                    net:
                      net === null ? (
                        '—'
                      ) : (
                        <span className="font-semibold">
                          {formatMoney(net, locale)}
                          <AmountWords amount={net} locale={locale} />
                        </span>
                      ),
                    status: (
                      <span className="grid justify-items-start gap-1">
                        <Pill tone={tone[i.status]}>{p.statuses[i.status]}</Pill>
                        {i.status === 'paid' && i.paid_on && (
                          <span className="text-xs text-muted">
                            <span className="num">{formatDate(i.paid_on)}</span>
                            {i.payment_method ? ` · ${methods[i.payment_method] ?? i.payment_method}` : ''}
                          </span>
                        )}
                        <Link href={`${base}/${i.id}`} className={`${btn(i.status === 'issued' ? 'primary' : 'line', 'sm')} aa-inv-pay whitespace-nowrap`}>
                          {i.status === 'issued' ? p.markPaid : s.open}
                        </Link>
                      </span>
                    ),
                  },
                }
              })}
            />
          </Fit>
          {cancelled && <p className="mt-1.5 text-xs text-muted">{s.cancelledNote}</p>}
        </>
      )}
    </>
  )
}
