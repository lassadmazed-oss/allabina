import Link from 'next/link'
import { notFound } from 'next/navigation'
import PackInvoiceDoc from '@/components/PackInvoice'
import PrintButton from '@/components/PrintButton'
import { Banner, Field, Flash, btnDanger, btnGhost, btnGold, btnPrimary, inputCls } from '@/components/ui'
import { cancelPackInvoiceAction, markPackInvoicePaidAction } from '@/lib/actions/partners'
import { requireStaff } from '@/lib/auth'
import { PAYMENT_METHODS } from '@/lib/budget'
import { isUuid, todayIso } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { getInvoice, getPackSettings } from '@/lib/partner-queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).partners.invoice }
}

/**
 * فاتورة باك: تُطبع من هنا، وخلاصها يُسجَّل باليد من هنا. لا مال يمرّ بالمنصّة.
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
  const canManage = session.permissions.has('suppliers.manage')
  const p = t.partners

  return (
    <>
      <div className="no-print">
        <Flash ok={sp.ok} err={sp.err} t={t} />
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <PrintButton label={p.print} className={btnGold} />
          <Link href={`/${locale}/admin/fournisseurs/${invoice.supplier_id}`} className={btnGhost}>
            {invoice.suppliers?.company_name ?? t.common.back}
          </Link>
          <Link href={`/${locale}/admin/packs`} className={btnGhost}>
            {p.adminTitle}
          </Link>
        </div>
        {!settings.seller_name && (
          <div className="mb-4">
            <Banner tone="warn">{p.sellerMissing}</Banner>
          </div>
        )}
      </div>

      <PackInvoiceDoc invoice={invoice} settings={settings} locale={locale} t={t} />

      {canManage && invoice.status === 'issued' && (
        <div className="no-print mx-auto mt-5 grid max-w-3xl gap-4 sm:grid-cols-2">
          <form action={markPackInvoicePaidAction} className="grid gap-3 rounded-xl border border-line bg-surface p-4">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="invoice_id" value={invoice.id} />
            <h2 className="display text-base font-bold text-brand">{p.markPaid}</h2>
            <p className="text-xs text-muted">{p.offPlatform}</p>
            <Field label={t.common.date}>
              <input id="pay-date" name="paid_on" type="date" dir="ltr" required defaultValue={todayIso()} max={todayIso()} className={inputCls} />
            </Field>
            <Field label={p.payment}>
              <select id="pay-method" name="payment_method" required defaultValue="virement" className={inputCls}>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {t.purchases.methods[m]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={p.paymentNote} optional={t.common.optional}>
              <input id="pay-note" name="payment_note" maxLength={160} className={inputCls} />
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
              <input id="cancel-reason" name="reason" required minLength={3} maxLength={300} className={inputCls} />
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
