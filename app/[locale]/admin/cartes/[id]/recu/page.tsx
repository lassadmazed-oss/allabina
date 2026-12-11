import { notFound } from 'next/navigation'
import AmountWords from '@/components/AmountWords'
import { BrandLogo } from '@/components/Brand'
import PrintButton from '@/components/PrintButton'
import { PageHead, btn } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { requireStaff } from '@/lib/auth'
import { orderTotals } from '@/lib/calc'
import { CARD_MONTHS, cardState } from '@/lib/carte'
import { cardOfRequest, paymentsOfCard } from '@/lib/carte-queries'
import { sellerOf } from '@/lib/company'
import { fillText, formatDate, formatMoney, formatPercent, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { carteText } from '@/lib/i18n/carte'
import { getPackSettings } from '@/lib/partner-queries'
import { tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: carteText(toLocale((await params).locale)).receipt.doc }
}

const cell = 'border-b border-line px-2 py-1.5 align-top text-sm'

/**
 * «اطبع الوصل» (القطعة الثانية، 11/12/2026): وصل خلاص البطاقة — رقمو رقم البطاقة، البائع كيما على فواتير الباكات
 * (sellerOf)، السوم بلا أداء والأداء وبالأداء بالأرقام اللي تسجّلو نهار الخلاص، والمبلغ بالحروف. الملغى يتطبع «ملغى».
 * التجديد (11/12/2026): كلّ خلاص وصلو (?p=…): الأوّل بالأساس، ولّا تجديد بالفترة اللي يغطّيها وسومو وأداؤه متاع نهارو.
 */
export default async function CardReceiptPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ p?: string }> }) {
  const { locale: raw, id } = await params
  const { p: paymentId } = await searchParams
  const locale = toLocale(raw)
  const t = getDict(locale)
  await requireStaff(locale, 'citizens.requests')
  if (!isUuid(id)) notFound()
  const [card, settings] = await Promise.all([cardOfRequest(id), getPackSettings()])
  if (!card) notFound()
  const payments = await paymentsOfCard(card.id)
  // الخلاص المطلوب، وإلّا الأوّل؛ بطاقة بلا سطر خلاص (ما يصيرش بعد الترحيل) تتطبع من البطاقة نفسها
  const payment = payments.find((x) => x.id === paymentId) ??
    payments.find((x) => x.kind === 'first') ?? {
      kind: 'first' as const,
      paid_on: card.paid_on,
      valid_from: card.paid_on,
      valid_until: card.valid_until,
      price_ttc: card.price_ttc,
      vat_percent: card.vat_percent,
      received_by: card.received_by,
    }
  const { data: receiver } = payment.received_by ? await sb().from('users').select('full_name').eq('id', payment.received_by).maybeSingle() : { data: null }
  const c = carteText(locale)
  const r = c.receipt
  const seller = sellerOf(settings, locale)
  const totals = orderTotals([{ quantity: 1, unit_price: payment.price_ttc }], { tax_mode: 'TTC', vat_rate: payment.vat_percent })
  const renewal = payment.kind === 'renewal'
  const cancelled = cardState(card, tunisToday()) === 'cancelled'

  return (
    <>
      <div className="no-print">
        <PageHead
          back={{ href: `/${locale}/admin/cartes/${id}#card-issued`, label: `${c.admin.card.title} ${ltr(card.number)}` }}
          title={`${r.title}${renewal ? ` · ${r.renewal}` : ''} ${ltr(card.number)}`}
          sub={renewal ? r.renewalHint : r.hint}
          action={<PrintButton label={t.estimates.printAction} className={btn('gold', 'sm')} />}
        />
      </div>

      <Fit className="aa-doc" label={r.doc}>
        <article id="card-receipt-doc" className="print-doc relative mx-auto max-w-3xl min-w-0 rounded-xl border border-line bg-white p-4 sm:p-8">
          {cancelled && (
            <p className="absolute inset-x-0 top-1/3 text-center text-5xl font-extrabold text-bad/30" aria-hidden="true">
              {r.cancelled}
            </p>
          )}
          <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-brand pb-4">
            <div>
              <BrandLogo alt={t.brand} className="h-12 w-auto" />
              <p className="mt-1 text-xs text-muted">{seller.name}</p>
              <p className="text-xs text-muted">
                {r.taxId}: {ltr(seller.taxId)}
              </p>
              <p className="text-xs text-muted">{seller.address}</p>
            </div>
            <div className="text-end">
              <h1 className="display text-xl font-bold text-brand">{r.title}</h1>
              {renewal && <p className="text-sm font-semibold">{r.renewal}</p>}
              <p className="num text-sm font-semibold">{ltr(card.number)}</p>
              <p className="text-xs text-muted">
                {r.date}: {formatDate(payment.paid_on)}
              </p>
              {cancelled && <p className="mt-1 text-xs font-bold text-bad">{r.cancelled}</p>}
            </div>
          </header>

          <section className="avoid-break mt-4">
            <h2 className="mb-1 text-xs font-semibold text-muted">{r.from}</h2>
            <p className="font-bold">{card.holder_name}</p>
          </section>

          <table className="mt-4 w-full border-collapse">
            <tbody>
              <tr>
                <td className={cell} colSpan={2}>
                  {fillText(r.item, { number: ltr(card.number), n: CARD_MONTHS, from: formatDate(payment.valid_from), to: formatDate(payment.valid_until) })}
                </td>
              </tr>
              <tr>
                <td className={cell}>{r.ht}</td>
                <td className={`${cell} num text-end`}>
                  {formatMoney(totals.ht, locale)}
                  <AmountWords amount={totals.ht} locale={locale} className="text-xs font-normal" />
                </td>
              </tr>
              <tr>
                <td className={cell}>{fillText(r.vat, { rate: formatPercent(payment.vat_percent) })}</td>
                <td className={`${cell} num text-end`}>
                  {formatMoney(totals.vat, locale)}
                  <AmountWords amount={totals.vat} locale={locale} className="text-xs font-normal" />
                </td>
              </tr>
              <tr>
                <td className={`${cell} font-bold`}>{r.ttc}</td>
                <td className={`${cell} num text-end font-bold`}>
                  {formatMoney(totals.ttc, locale)}
                  <AmountWords amount={totals.ttc} locale={locale} className="text-xs font-normal" />
                </td>
              </tr>
            </tbody>
          </table>

          <dl className="avoid-break mt-4 grid gap-1 text-sm">
            <div className="flex flex-wrap justify-between gap-3">
              <dt className="text-muted">{r.method}</dt>
              <dd className="font-semibold">{r.cash}</dd>
            </div>
            {receiver?.full_name ? (
              <div className="flex flex-wrap justify-between gap-3">
                <dt className="text-muted">{r.receivedBy}</dt>
                <dd>{receiver.full_name as string}</dd>
              </div>
            ) : null}
          </dl>

          <div className="avoid-break mt-6 ms-auto h-24 w-56 rounded-lg border border-dashed border-line p-2 text-xs text-muted">{r.signature}</div>
        </article>
      </Fit>
    </>
  )
}
