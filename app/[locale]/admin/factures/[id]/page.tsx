import AmountWords from '@/components/AmountWords'
import { notFound } from 'next/navigation'
import PackInvoiceDoc from '@/components/PackInvoice'
import PrintButton from '@/components/PrintButton'
import { Btn, MoreItem, Notice, PageHead, Sheet, btn } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { Field, Pill, btnDanger, btnPrimary } from '@/components/ui'
import { cancelPackInvoiceAction, markPackInvoicePaidAction } from '@/lib/actions/partners'
import { requirePartnerMoney } from '@/lib/partner-office-guard'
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
  const session = await requirePartnerMoney(locale)
  if (!isUuid(id)) notFound()

  const [invoice, settings] = await Promise.all([getInvoice(id), getPackSettings()])
  if (!invoice) notFound()
  const canManage = session.permissions.has('suppliers.invoices')
  const p = t.partners
  // «زيد الخصم والصافي في صفحة الفاتورة عند الإدارة زادة» (04/12/2026): الورقة فيها من قبل؛ هنا في خانة «سجّل الخلاص»، بنفس الحساب
  const rs = invoice.status === 'cancelled' ? null : withholdingOf(invoice.amount_ttc, settings.withholding_rate, settings.withholding_threshold)
  // تحت السقف الصافي = بالأداء
  const net = rs ? rs.net : invoice.amount_ttc

  const payable = canManage && invoice.status === 'issued'
  // «نحب نفسخ الفاكتور» (Saif 11/12/2026): حتّى المسجّلة «تخلّصت» تتلغى (بالغلط)، الملغاة لا
  const cancellable = canManage && invoice.status !== 'cancelled'
  const PAY_SHEET = 'invoice-pay'
  const tone = { issued: 'amber', paid: 'green', cancelled: 'red' } as const

  // «سجّل الخلاص»: في ورقة فوق الفاتورة (compact, owner 08/12/2026)
  const payForm = (
    <form action={markPackInvoicePaidAction} className="grid gap-3">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="invoice_id" value={invoice.id} />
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
  )

  // إلغاء الفاتورة: نادر، وراء «⋯»
  const cancelForm = (
    <form action={cancelPackInvoiceAction} className="grid w-full content-start gap-2">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="invoice_id" value={invoice.id} />
      <b className="font-display text-sm font-semibold text-ink">{p.cancelInvoice}</b>
      <p className="text-xs leading-5 text-muted">{p.cancelInvoiceHint}</p>
      {invoice.status === 'paid' && <p className="text-xs font-semibold leading-5 text-warn">{p.cancelPaidHint}</p>}
      <Field label={t.expenses.cancelReason}>
        <input id="cancel-reason" name="reason" required minLength={3} maxLength={300} className="ui-input" />
      </Field>
      <button type="submit" className={btnDanger}>
        {p.cancelInvoice}
      </button>
    </form>
  )

  return (
    <>
      {/* compact (owner 08/12/2026, «admin compact»): the invoice's state and its one action on the title row; the printable
          sheet scrolls in its own box (whole on paper); «mark paid» in a sheet; the partner, the list and «cancel» behind «⋯» */}
      <div className="no-print">
        <PageHead
          back={{ href: `/${locale}/admin/factures`, label: t.subs.invTitle }}
          title={<bdi className="num">{invoice.ref}</bdi>}
          sub={
            <span className="inline-flex flex-wrap items-center gap-1.5">
              <Pill tone={tone[invoice.status]}>{p.statuses[invoice.status]}</Pill>
              <span>{invoice.suppliers?.company_name ?? ''}</span>
            </span>
          }
          action={
            payable ? (
              <>
                <PrintButton label={p.print} className={btn('line', 'sm')} />
                <Btn sheet={PAY_SHEET} kind="gold" size="sm">
                  {p.markPaid}
                </Btn>
              </>
            ) : (
              <PrintButton label={p.print} className={btn('gold', 'sm')} />
            )
          }
          more={
            <>
              <MoreItem href={`/${locale}/admin/fournisseurs/${invoice.supplier_id}`} ai="handshake" label={invoice.suppliers?.company_name ?? t.common.back} />
              <MoreItem href={`/${locale}/admin/factures`} ai="wallet" label={t.subs.invTitle} />
              {cancellable ? <MoreItem label={p.cancelInvoice}>{cancelForm}</MoreItem> : null}
            </>
          }
          moreLabel={t.v4admin.more}
          closeLabel={t.v4admin.close}
          moreId="invoice-more"
        />
        <Notice ok={sp.ok} err={sp.err} t={t} />
      </div>

      <Fit className="aa-doc" label={p.invoice}>
        <PackInvoiceDoc invoice={invoice} settings={settings} locale={locale} t={t} />
      </Fit>

      {payable && (
        <Sheet id={PAY_SHEET} title={p.markPaid} kicker={invoice.ref} defaultOpen={!!sp.err} closeHref={sp.err ? `/${locale}/admin/factures/${invoice.id}` : undefined} closeLabel={t.v4admin.close} notice={<Notice err={sp.err} t={t} />}>
          {payForm}
        </Sheet>
      )}
    </>
  )
}
