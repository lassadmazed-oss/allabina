import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import PackInvoiceDoc from '@/components/PackInvoice'
import PrintButton from '@/components/PrintButton'
import { Field, Flash, btnDanger, btnGhost, btnGold, btnPrimary } from '@/components/ui'
import { cancelPackInvoiceAction, markPackInvoicePaidAction } from '@/lib/actions/partners'
import { requireStaff } from '@/lib/auth'
import { PAYMENT_METHODS } from '@/lib/budget'
import { formatMoney, formatQuantity, ltr } from '@/lib/format'
import { isUuid, todayIso } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { getInvoice, getPackSettings } from '@/lib/partner-queries'
import { withholdingOf } from '@/lib/retenue'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).partners.invoice }
}

/**
 * فاتورة باك: تُطبع من هنا، وخلاصها يُسجَّل باليد من هنا. لا مال يمرّ بالمنصّة.
 * (21/11/2026: الفواتير في شاشتها — العنوان القديم /admin/packs/factures/… يحوّل لهنا.)
 */
export default async function PackInvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'suppliers.read')
  if (!isUuid(id)) notFound()

  const [invoice, settings] = await Promise.all([getInvoice(id), getPackSettings()])
  if (!invoice) notFound()
  const canManage = session.permissions.has('suppliers.invoices')
  const p = t.partners
  // «زيد الخصم والصافي في صفحة الفاتورة عند الإدارة زادة» (04/12/2026): الورقة فيها من قبل؛ هنا في خانة «سجّل الخلاص»، بنفس الحساب
  const rs = invoice.status === 'cancelled' ? null : withholdingOf(invoice.amount_ttc, settings.withholding_rate, settings.withholding_threshold)
  // تحت السقف الصافي = بالأداء
  const net = rs ? rs.net : invoice.amount_ttc

  return (
    <>
      <div className="no-print">
        <Flash ok={sp.ok} err={sp.err} t={t} />
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <PrintButton label={p.print} className={btnGold} />
          <Link href={`/${locale}/admin/fournisseurs/${invoice.supplier_id}`} className={btnGhost}>
            {invoice.suppliers?.company_name ?? t.common.back}
          </Link>
          <Link href={`/${locale}/admin/factures`} className={btnGhost}>
            {t.subs.invTitle}
          </Link>
        </div>
      </div>

      <PackInvoiceDoc invoice={invoice} settings={settings} locale={locale} t={t} />

      {canManage && invoice.status === 'issued' && (
        <div className="no-print mx-auto mt-5 grid max-w-3xl gap-4 sm:grid-cols-2">
          <form action={markPackInvoicePaidAction} className="grid gap-3 rounded-xl border border-line bg-surface p-4">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="invoice_id" value={invoice.id} />
            <h2 className="display text-base font-bold text-brand">{p.markPaid}</h2>
            <p className="text-xs text-muted">{p.offPlatform}</p>
            <dl id="pay-expected" className="grid gap-2 rounded-lg border border-line bg-canvas p-3 text-sm">
              {rs && (
                <div id="pay-withholding" className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <dt className="text-ink-soft">
                    {p.withholding} <span className="num">{ltr(`(${formatQuantity(rs.rate)} %)`)}</span>
                  </dt>
                  <dd className="num font-semibold text-muted">{ltr(`− ${formatMoney(rs.amount, locale)}`)}</dd>
                  <dd className="basis-full">
                    <AmountWords amount={rs.amount} locale={locale} />
                  </dd>
                </div>
              )}
              <div id="pay-net" className="flex flex-wrap items-baseline justify-between gap-x-3">
                <dt className="font-semibold text-ink">{p.netToPay}</dt>
                <dd className="num text-base font-extrabold text-ink">{formatMoney(net, locale)}</dd>
                <dd className="basis-full">
                  <AmountWords amount={net} locale={locale} />
                </dd>
                {rs && <dd className="basis-full pt-1 text-xs leading-5 text-muted">{p.withholdingAdminNote}</dd>}
              </div>
            </dl>
            <Field label={t.common.date}>
              <input id="pay-date" name="paid_on" type="date" dir="ltr" required defaultValue={todayIso()} max={todayIso()} className="ui-input" />
            </Field>
            <Field label={p.payment}>
              <select id="pay-method" name="payment_method" required defaultValue="virement" className="ui-input">
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {t.purchases.methods[m]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={p.paymentNote} optional={t.common.optional}>
              <input id="pay-note" name="payment_note" maxLength={160} className="ui-input" />
            </Field>
            <button type="submit" className={btnPrimary}>
              {p.markPaid}
            </button>
          </form>

          <form action={cancelPackInvoiceAction} className="grid content-start gap-3 rounded-xl border border-line bg-surface p-4">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="invoice_id" value={invoice.id} />
            <h2 className="display text-base font-bold text-brand">{p.cancelInvoice}</h2>
            <Field label={t.expenses.cancelReason}>
              <input id="cancel-reason" name="reason" required minLength={3} maxLength={300} className="ui-input" />
            </Field>
            <button type="submit" className={btnDanger}>
              {p.cancelInvoice}
            </button>
          </form>
        </div>
      )}
    </>
  )
}
