import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { OrderStatusPill } from '@/components/gestion'
import { Card, Pill, btnPrimary } from '@/components/ui'
import { displayPhone } from '@/lib/citizens'
import { fillText, formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import type { NeedOrder, NeedUnit } from '@/lib/need-sourcing-queries'

/**
 * «امشي خوذ السلعة من الشركة هذي» (الشراءات، القطعة 3أ، 11/12/2026، صاحب المشروع: «نقولوا له تمشي تاخذ من عند
 * الشركة هذه»). في صفحة طلب السلعة، للشيف وللمكتب: الشركة وين (الولاية، العنوان، التليفون، الخريطة)، السطور
 * والكمّيات، وكيفاش تتخلّص.
 *
 * السوم: الشيف ما يشوفوش، كان الخلاص من عهدتو (يلزمو يعرف قدّاش يخلّص). المكتب يشوفو ديما، وكان العهدة ما تكفّيش
 * يبانلو قدّاش ناقص ورابط «اعطي عهدة» بالمبلغ معمّر.
 */

export type PickupFloat = { holder: string; left: number; short: number; giveHref: string | null }

export default function NeedPickup({
  order,
  units,
  showAmount,
  float,
  orderHref,
  payHref = null,
  locale,
  t,
}: {
  order: NeedOrder
  units: NeedUnit[]
  showAmount: boolean
  float: PickupFloat | null
  orderHref: string | null
  /** «أخذت السلعة وخلّصت» (الشراءات 3ب-1): للي يستلم السلعة، كي الطلبية من العهدة ومازالت تستنّى */
  payHref?: string | null
  locale: Locale
  t: Dict
}) {
  const n = t.chantier.needs
  const p = n.pickup
  const unitName = (code: string) => {
    const u = units.find((x) => x.code === code)
    return u ? (locale === 'fr' ? (u.symbol ?? u.name_fr) : u.name_ar) : code
  }
  const s = order.supplier
  const way = order.paymentWay && order.paymentWay in p.ways ? p.ways[order.paymentWay as keyof typeof p.ways] : null
  const pickup = order.collectMode !== 'delivery'

  return (
    <Card title={pickup ? p.titlePickup : p.titleDelivery} className="mt-4">
      <div id="pickup" className="grid scroll-mt-4 gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <b className="font-display text-base text-ink">{s.name}</b>
          {s.governorate && <span className="text-sm text-muted">{nameOf(locale, s.governorate)}</span>}
          <OrderStatusPill status={order.status} t={t} />
          {orderHref ? (
            <Link href={orderHref} className="num text-sm font-semibold text-brand underline underline-offset-4">
              {ltr(order.ref)}
            </Link>
          ) : (
            <span className="num text-sm text-muted">{ltr(order.ref)}</span>
          )}
        </div>

        <ul id="pickup-where" className="grid gap-1 text-sm">
          {s.address && (
            <li>
              <span className="text-muted">{p.address} </span>
              {s.address}
            </li>
          )}
          {s.phone && (
            <li>
              <span className="text-muted">{p.phone} </span>
              <a href={`tel:${s.phone.replace(/\s+/g, '')}`} className="font-semibold text-brand underline underline-offset-4">
                <bdi dir="ltr" className="num">
                  {displayPhone(s.phone)}
                </bdi>
              </a>
            </li>
          )}
          {s.map && (
            <li>
              <a href={s.map} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand underline underline-offset-4">
                {p.map}
              </a>
            </li>
          )}
          {!s.address && !s.phone && !s.map && <li className="text-muted">{p.noContact}</li>}
        </ul>

        <section aria-labelledby="pickup-lines-t" className="grid gap-2">
          <h3 id="pickup-lines-t" className="font-display text-sm font-semibold text-ink">
            {fillText(p.lines, { n: formatQuantity(order.lines.length) })}
          </h3>
          <ul id="pickup-lines" className="grid gap-1 text-sm">
            {order.lines.map((l) => (
              <li key={l.id} className="flex flex-wrap items-baseline justify-between gap-x-3 rounded-md border border-line px-3 py-2">
                <span className="font-semibold text-ink">{nameOf(locale, l.name)}</span>
                <span className="text-muted">
                  <span className="num font-semibold text-ink">{formatQuantity(l.quantity)}</span> {unitName(l.unit_code)}
                </span>
              </li>
            ))}
          </ul>
          {order.left.length > 0 && (
            <p id="pickup-left" className="text-sm text-warn">
              {p.left} {order.left.map((m) => nameOf(locale, m)).join(locale === 'fr' ? ', ' : '، ')}
            </p>
          )}
        </section>

        <section id="pickup-pay" aria-labelledby="pickup-pay-t" className="grid gap-2 rounded-lg border border-line p-3">
          <h3 id="pickup-pay-t" className="font-display text-sm font-semibold text-ink">
            {p.payTitle}
          </h3>
          <p className="flex flex-wrap items-center gap-2 text-sm">
            {way ? <Pill tone={order.paymentWay === 'ahda' ? 'amber' : 'blue'}>{way}</Pill> : <span className="text-muted">{p.noWay}</span>}
            {order.paymentWay === 'traite' && order.traiteDue && (
              <span className="text-muted">
                {p.due} <span className="num font-semibold text-ink">{formatDate(order.traiteDue)}</span>
              </span>
            )}
          </p>
          <p className="text-sm text-muted">{order.paymentWay === 'ahda' ? p.ahdaHint : p.officeHint}</p>
          {showAmount && (
            <div>
              <span className="text-sm text-muted">{p.amount} </span>
              <span className="num font-semibold text-ink">{formatMoney(order.total, locale)}</span>
              <AmountWords amount={order.total} locale={locale} />
            </div>
          )}
          {float && (
            <div id="pickup-float" className={`grid gap-1 rounded-md p-2 text-sm ${float.short > 0 ? 'bg-warn-soft text-ink' : 'bg-ok-soft text-ink'}`}>
              <span>
                {fillText(p.floatLeft, { name: float.holder })} <span className="num font-semibold">{formatMoney(float.left, locale)}</span>
              </span>
              <AmountWords amount={float.left} locale={locale} />
              {float.short > 0 ? (
                <>
                  <span className="font-semibold">
                    {p.floatShort} <span className="num">{formatMoney(float.short, locale)}</span>
                  </span>
                  <AmountWords amount={float.short} locale={locale} />
                  {float.giveHref && (
                    <Link href={float.giveHref} className="font-semibold text-brand underline underline-offset-4">
                      {p.floatGive}
                    </Link>
                  )}
                </>
              ) : (
                <span className="font-semibold">{p.floatOk}</span>
              )}
            </div>
          )}
          {order.floatPays.map((x, i) => (
            <div key={i} id={i === 0 ? 'pickup-paid' : undefined} className="rounded-md bg-ok-soft p-2 text-sm text-ink">
              <span>
                {fillText(p.paidFloat, { name: x.by })} <span className="num font-semibold">{formatMoney(x.amount, locale)}</span>
                <span className="text-muted"> · {formatDate(x.on)}</span>
              </span>
              <AmountWords amount={x.amount} locale={locale} />
            </div>
          ))}
          {payHref && (
            <Link id="pickup-pay-btn" href={payHref} className={`${btnPrimary} min-h-12 justify-self-start px-6 text-base`}>
              {p.payBtn}
            </Link>
          )}
        </section>
      </div>
    </Card>
  )
}
