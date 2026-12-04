import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { Card, Empty, Flash, PageHeader, Pill, btnGhost, btnGold, btnPrimary, btnSmall, tdCls } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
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
  await requireStaff(locale, 'suppliers.read')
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

  return (
    <>
      <PageHeader
        title={s.invTitle}
        lede={s.invLede}
        action={
          <Link href={`/${locale}/admin/abonnements`} className={btnGhost}>
            {s.title}
          </Link>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <dl id="invoice-sums" className="mb-5 grid grid-cols-2 gap-2.5 @2xl:grid-cols-4">
        {sums.map(([label, value, color, amount]) => (
          <div key={label} className="rounded-xl border border-line bg-surface p-3">
            <dt className="text-xs leading-5 text-muted">{label}</dt>
            <dd className={`num display mt-0.5 text-lg font-extrabold break-words ${color === 'ok' ? 'text-ok' : color === 'warn' ? 'text-warn' : 'text-brand'}`}>{value}</dd>
            <dd>
              <AmountWords amount={amount} locale={locale} />
            </dd>
          </div>
        ))}
      </dl>

      <Card>
        <div className="mb-3 flex flex-wrap gap-2">
          <Link href={href({})} className={`${status ? btnGhost : btnPrimary} ${btnSmall}`}>
            {t.estimates.anyStatus}
          </Link>
          {INVOICE_STATUSES.map((x) => (
            <Link key={x} href={href({ statut: x })} className={`${x === status ? btnPrimary : btnGhost} ${btnSmall}`}>
              {p.statuses[x]}
            </Link>
          ))}
        </div>
        <form id="invoice-filter" className="mb-4 grid gap-2 @xl:grid-cols-[12rem_minmax(0,1fr)_auto_auto] @xl:items-end">
          {status && <input type="hidden" name="statut" value={status} />}
          <label className="grid gap-1 text-xs font-semibold text-muted">
            {s.month}
            <select id="inv-month" name="mois" defaultValue={month ?? ''} dir="ltr" className="ui-input">
              <option value="">{s.allMonths}</option>
              {months.map((m) => (
                <option key={m} value={m}>
                  {`${m.slice(5, 7)}/${m.slice(0, 4)}`}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-semibold text-muted">
            {t.common.search}
            <input id="inv-q" name="q" defaultValue={q} maxLength={80} placeholder={s.search} className="ui-input" />
          </label>
          <button type="submit" className={btnPrimary}>
            {s.filter}
          </button>
          {(month || q) && (
            <Link href={status ? `${base}?statut=${status}` : base} className={btnGhost}>
              {s.reset}
            </Link>
          )}
        </form>

        {invoices.length === 0 ? (
          <Empty>{p.noInvoices}</Empty>
        ) : (
          <>
            <div className="table-wrap">
              <table id="pack-invoices">
                <thead>
                  <tr>
                    <th className="ui-th">{p.invoice}</th>
                    <th className="ui-th">{s.partner}</th>
                    <th className="ui-th">{p.pack}</th>
                    <th className="ui-th">{p.totalHT}</th>
                    <th className="ui-th">{s.sumVAT}</th>
                    <th className="ui-th">{p.totalTTC}</th>
                    <th className="ui-th">{p.withholding}</th>
                    <th className="ui-th">{p.netToPay}</th>
                    <th className="ui-th">{t.common.status}</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((i) => {
                    // الخصم من المورد والصافي في كلّ سطر (04/12/2026، «زيد الخصم والصافي في شاشة الفواتير زادة»): بنفس حساب الفاتورة والمجاميع
                    const rs = i.status === 'cancelled' ? null : withholdingOf(i.amount_ttc, settings.withholding_rate, settings.withholding_threshold)
                    // الملغاة بلا صافي؛ تحت السقف الصافي = بالأداء
                    const net = i.status === 'cancelled' ? null : rs ? rs.net : i.amount_ttc
                    return (
                    <tr key={i.id} className={i.status === 'cancelled' ? 'text-muted' : ''}>
                      <td className="ui-td">
                        <Link href={`${base}/${i.id}`} className="num font-semibold text-brand underline-offset-4 hover:underline">
                          {ltr(i.ref)}
                        </Link>
                        <span className="num block text-xs text-muted">{formatDate(i.issued_on)}</span>
                      </td>
                      <td className="ui-td">
                        <Link href={`/${locale}/admin/fournisseurs/${i.supplier_id}#pack`} className="underline-offset-4 hover:underline">
                          {i.suppliers?.company_name ?? '—'}
                        </Link>
                        {i.suppliers && <span className="num block text-xs text-muted">{ltr(i.suppliers.ref)}</span>}
                      </td>
                      <td className="ui-td">
                        {locale === 'ar' ? i.pack_name_ar : i.pack_name_fr}
                        <span className="num block text-xs text-muted">
                          {formatQuantity(i.months)} {p.monthsUnit}
                        </span>
                        {i.partner_subscriptions && (
                          <span className="num block text-xs whitespace-nowrap text-muted">
                            {formatDate(i.partner_subscriptions.starts_on)} {locale === 'ar' ? '←' : '→'} {formatDate(i.partner_subscriptions.ends_on)}
                          </span>
                        )}
                      </td>
                      <td className={`${tdCls} num whitespace-nowrap`}>{formatMoney(i.amount_ht, locale)}
                      <AmountWords amount={i.amount_ht} locale={locale} /></td>
                      <td className={`${tdCls} num whitespace-nowrap text-muted`}>{formatMoney(i.amount_vat, locale)}
                      <AmountWords amount={i.amount_vat} locale={locale} /></td>
                      <td className={`${tdCls} num font-semibold whitespace-nowrap`}>{formatMoney(i.amount_ttc, locale)}
                      <AmountWords amount={i.amount_ttc} locale={locale} /></td>
                      <td className={`${tdCls} num whitespace-nowrap text-muted`}>
                        {rs ? (
                          <>
                            {ltr(`− ${formatMoney(rs.amount, locale)}`)}
                            <AmountWords amount={rs.amount} locale={locale} />
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className={`${tdCls} num font-semibold whitespace-nowrap`}>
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
                        {i.status === 'paid' && i.paid_on && (
                          <span className="mt-0.5 block text-xs text-muted">
                            <span className="num">{formatDate(i.paid_on)}</span>
                            {i.payment_method ? ` · ${methods[i.payment_method] ?? i.payment_method}` : ''}
                          </span>
                        )}
                        <Link href={`${base}/${i.id}`} className={`${i.status === 'issued' ? btnPrimary : btnGhost} ${btnSmall} mt-2 flex w-fit whitespace-nowrap`}>
                          {i.status === 'issued' ? p.markPaid : s.open}
                        </Link>
                      </td>
                    </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-muted">{s.cancelledNote}</p>
            <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
              <a id="invoice-export" href={`${base}/export${exportQs.toString() ? `?${exportQs.toString()}` : ''}`} className={btnGold}>
                {s.exportCsv}
              </a>
              <span className="text-xs text-muted">{s.exportHint}</span>
            </div>
          </>
        )}
      </Card>
    </>
  )
}
