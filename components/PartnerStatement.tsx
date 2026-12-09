import AmountWords from '@/components/AmountWords'
import { Pill, tdCls } from '@/components/ui'
import { COMPANY } from '@/lib/company'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { monthsText } from '@/lib/lbina-text'
import type { Dict, Locale } from '@/lib/i18n'
import type { PartnerStatement } from '@/lib/invoices'
import type { PackInvoice } from '@/lib/partner-queries'

/**
 * ورقة «كشف حساب الشريك» — نفسها للإدارة («كشف الحساب» ← «شريك») وللشريك في فضائه («كشف حسابي»)، وتتطبع.
 * (04/12/2026: «زيد الخصم والصافي في كشف الحساب زادة»، ثمّ «… في فضاء الشريك في الكشف زادة».)
 * المجاميع والجدول: بالأداء · الخصم من المورد · الصافي، و«خلّص» و«باقي يخلّص» بالصافي — الحساب في partnerStatement (lib/invoices.ts).
 * الجملة تحت (`note`) تتبدّل: للإدارة «يقتطعه الشريك»، للشريك «تقتطعه انت».
 */
export default function PartnerStatementDoc({
  id,
  st,
  partner,
  until,
  today,
  note,
  locale,
  t,
}: {
  id: string
  st: PartnerStatement<PackInvoice>
  partner: { ref: string; company_name: string }
  until: string
  today: string
  note: string
  locale: Locale
  t: Dict
}) {
  const k = t.kashf
  const p = t.partners
  const payMethods = t.purchases.methods as Record<string, string>
  const tone = { issued: 'amber', paid: 'green', cancelled: 'red' } as const
  const money = (v: number) => (
    <>
      {formatMoney(v, locale)}
      <AmountWords amount={v} locale={locale} />
    </>
  )

  return (
    <article id={id} className="print-doc mt-3 rounded-xl border border-line bg-white p-4 sm:p-8">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
        <div>
          <p className="display text-lg font-bold text-brand">{COMPANY.legalName[locale]}</p>
          <p className="text-xs text-muted">{k.partnerTitle}</p>
        </div>
        <div className="text-end text-sm">
          <p className="font-bold text-ink">{partner.company_name}</p>
          <p className="text-xs text-muted">
            {k.partnerLabel} · <span className="num">{ltr(partner.ref)}</span>
          </p>
          <p className="text-xs text-muted">
            {k.untilLabel} {formatDate(until)} · {k.printedOn} {formatDate(today)}
          </p>
        </div>
      </header>

      <dl id={`${id}-totals`} className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div>
          <dt className="text-xs text-muted">{t.subs.count}</dt>
          <dd className="num text-base font-bold text-ink">{formatQuantity(st.count)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">{p.totalTTC}</dt>
          <dd className="num text-base font-bold text-ink">{money(st.ttc)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">{p.withholding}</dt>
          <dd className="num text-base font-bold text-ink">
            {st.withholding > 0 ? (
              <>
                {ltr(`− ${formatMoney(st.withholding, locale)}`)}
                <AmountWords amount={st.withholding} locale={locale} />
              </>
            ) : (
              money(0)
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">{p.netToPay}</dt>
          <dd className="num text-base font-bold text-ink">{money(st.net)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">{k.paidNet}</dt>
          <dd className="num text-base font-bold text-ink">{money(st.paidNet)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">{k.dueNet}</dt>
          <dd className="num display text-xl font-extrabold text-brand">{money(st.dueNet)}</dd>
        </div>
      </dl>

      <h2 className="mt-6 text-sm font-bold text-brand">{k.invoicesTitle}</h2>
      {st.lines.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{k.none}</p>
      ) : (
        <div className="table-wrap mt-2">
          <table id={`${id}-invoices`}>
            <thead>
              <tr>
                <th className="ui-th">{p.invoice}</th>
                <th className="ui-th">{p.pack}</th>
                <th className="ui-th">{p.totalTTC}</th>
                <th className="ui-th">{p.withholding}</th>
                <th className="ui-th">{p.netToPay}</th>
                <th className="ui-th">{t.common.status}</th>
              </tr>
            </thead>
            <tbody>
              {st.lines.map(({ invoice: i, state, withholding, net }) => (
                <tr key={i.id} className={state === 'cancelled' ? 'text-muted' : ''}>
                  <td className="ui-td">
                    <span className="num font-semibold">{ltr(i.ref)}</span>
                    <span className="num block text-xs text-muted">{formatDate(i.issued_on)}</span>
                  </td>
                  <td className="ui-td">
                    {locale === 'ar' ? i.pack_name_ar : i.pack_name_fr}
                    <span className="num block text-xs text-muted">
                      {monthsText(t.lbina, i.months)}
                    </span>
                  </td>
                  <td className={`${tdCls} num whitespace-nowrap`}>
                    {formatMoney(i.amount_ttc, locale)}
                    <AmountWords amount={i.amount_ttc} locale={locale} />
                  </td>
                  <td className={`${tdCls} num whitespace-nowrap text-muted`}>
                    {withholding !== null ? (
                      <>
                        {ltr(`− ${formatMoney(withholding, locale)}`)}
                        <AmountWords amount={withholding} locale={locale} />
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
                    <Pill tone={tone[state]}>{p.statuses[state]}</Pill>
                    {state === 'paid' && i.paid_on && (
                      <span className="mt-0.5 block text-xs text-muted">
                        <span className="num">{formatDate(i.paid_on)}</span>
                        {i.payment_method ? ` · ${payMethods[i.payment_method] ?? i.payment_method}` : ''}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p id={`${id}-note`} className="mt-4 text-xs leading-6 text-muted">
        {note}
      </p>
    </article>
  )
}
