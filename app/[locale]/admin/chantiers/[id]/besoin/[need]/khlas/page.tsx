import Link from 'next/link'
import { notFound } from 'next/navigation'
import AmountWords from '@/components/AmountWords'
import PickupPayForm from '@/components/PickupPayForm'
import { Banner, Card } from '@/components/ui'
import { Notice, PageHead } from '@/components/admin/kit'
import { requireStaff } from '@/lib/auth'
import { formatMoney, ltr } from '@/lib/format'
import { isUuid, withFlash } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { needOrder, needQuote, needUnits, requestItems } from '@/lib/need-sourcing-queries'
import { getFloats, getSiteNeed, getSiteOrder } from '@/lib/site-day-queries'
import { getSiteAccess, getSiteProject } from '@/lib/site-queries'
import { BACKFILL_DAYS, isAwaiting, tunisToday } from '@/lib/sites'
import { started } from '@/lib/early-read'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.needs.pay.title }
}

/**
 * «أخذت السلعة وخلّصت» — شاشة وحدها (قاعدته: كلّ زرّ شاشة، والنتيجة في الأعلى). الشراءات 3ب-1 (11/12/2026، Saif:
 * «اي ابنيها بالاقتراحات هذي»).
 *
 * من بطاقة «امشي خوذ السلعة» (components/NeedPickup.tsx)، كي الطلبية تتخلّص من العهدة: فريق الحضيرة اللي يستلم السلعة
 * يسجّل اللي خذاه واللي خلّصو من عهدتو، بتصويرة الفاتورة ولّا البون. المبلغ معمّر بمجموع اللي باقي في الطلبية (الشيف
 * يشوفو، كيما في البطاقة)، وأسوام السطور ما تبانش.
 */
export default async function NeedPickupPayPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string; need: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: rawLocale, id, need: needId } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  // السرعة (11/12/2026، «الإدارة رزينة»): كانت 7 موجات. الطلب والحضيرة وطلب الديفي والعهدة والوحدات مع الجلسة؛
  // الطلبية وسطورها مع بعضهم كي يوصل طلب الديفي؛ وحالة الاستلام كي توصل الطلبية. نفس الأبواب بنفس الترتيب (الجلسة،
  // المعرّفات، «يستلم في الحضيرة هذي؟»، الطلبية)؛ القراية اللي تبدات قبل الباب ما تبان كان بعدو.
  const valid = isUuid(id) && isUuid(needId)
  const needRead = started(valid ? getSiteNeed(id, needId) : Promise.resolve(null))
  const projectRead = started(valid ? getSiteProject(id) : Promise.resolve(null))
  const orderRead = started(valid ? needQuote(needId).then((quote) => (quote ? needOrder(quote.id, requestItems(quote.id)) : null)) : Promise.resolve(null))
  const floatsRead = started(valid ? getFloats(id) : Promise.resolve(new Map<string, never>()))
  const unitsRead = started(needUnits())
  const session = await requireStaff(locale, 'sites.receive')
  if (!valid) notFound()
  const [access, need, project] = await Promise.all([getSiteAccess(session, id), needRead, projectRead])
  if (!access?.receive || !need || !project) notFound()

  const order = await orderRead
  if (!order) notFound()
  const [siteOrder, floats, units] = await Promise.all([getSiteOrder(id, order.id), floatsRead, unitsRead])
  if (!siteOrder) notFound()

  const p = t.chantier.needs.pay
  const base = `/${locale}/admin/chantiers/${id}`
  const needPage = `${base}/besoin/${need.id}`
  const today = tunisToday()
  const earliest = access.all ? undefined : new Date(Date.parse(`${today}T00:00:00Z`) - BACKFILL_DAYS * 86_400_000).toISOString().slice(0, 10)
  const open = siteOrder.lines.filter((l) => l.remaining > 0)
  const isAhda = order.paymentWay === 'ahda'
  const canPay = isAhda && isAwaiting(siteOrder.status) && open.length > 0 && project.status !== 'archived'
  const left = floats.get(session.userId)?.left ?? 0
  const toPay = Math.max(0, Math.round((order.total - order.paid) * 1000) / 1000)
  // «اطلب عهدة» (موجودة): لمن يسيّر مصاريف الحضيرة في فريقها
  const askHref = access.costs && access.member ? `${base}/ahda` : null
  const unitName = (code: string) => {
    const u = units.find((x) => x.code === code)
    return u ? nameOf(locale, u) : code
  }

  return (
    <>
      <PageHead title={p.title} sub={`${order.supplier.name} · ${project.name}`} />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <div id="pay-head" className="mb-3 flex flex-wrap items-center gap-3 text-sm">
        <span className="num text-xs text-muted">{ltr(order.ref)}</span>
        <span className="text-muted">
          {p.orderTotal} <span className="num font-bold text-ink">{formatMoney(order.total, locale)}</span>
        </span>
        <AmountWords amount={order.total} locale={locale} block={false} />
      </div>

      {!isAhda ? (
        <Banner tone="info">{p.notAhda}</Banner>
      ) : !canPay ? (
        <Banner tone="info">{p.closed}</Banner>
      ) : (
        <Card title={p.title} hint={p.intro}>
          <PickupPayForm
            locale={locale}
            projectId={id}
            needId={need.id}
            orderId={order.id}
            requestKey={crypto.randomUUID()}
            lines={open.map((l) => ({ id: l.id, name: nameOf(locale, l.material), unit: unitName(l.unit_code), ordered: l.ordered, received: l.received, remaining: l.remaining }))}
            total={toPay}
            left={left}
            today={today}
            earliest={earliest}
            askHref={askHref}
            donePath={`${withFlash(needPage, 'ok', 'float_paid')}#pickup`}
            labels={{
              lines: p.lines,
              ordered: p.ordered,
              received: p.received,
              taken: p.taken,
              amount: p.amount,
              amountHint: p.amountHint,
              invoiceNo: p.invoiceNo,
              date: p.date,
              photo: p.photo,
              photoPick: p.photoPick,
              photoChosen: p.photoChosen,
              floatLeft: p.floatLeft,
              floatShort: p.floatShort,
              askFloat: p.askFloat,
              notTwice: p.notTwice,
              send: p.send,
              preparing: t.chantier.preparing,
              sending: t.chantier.sending,
              optional: t.common.optional,
            }}
            errors={{
              generic: t.err.generic,
              not_found: t.err.not_found,
              order_locked: t.err.order_locked,
              date_bad: t.err.date_bad,
              amount_invalid: t.err.amount_invalid,
              quantity_invalid: t.err.quantity_invalid,
              delivery_exceeds: t.err.delivery_exceeds,
              delivery_empty: t.err.delivery_empty,
              invoice_exists: t.err.invoice_exists,
              file_missing: t.err.file_missing,
              file_too_big: t.err.file_too_big,
              file_type: t.err.file_type,
              pickup_photo: t.err.pickup_photo,
              pickup_not_ahda: t.err.pickup_not_ahda,
              float_short: t.err.float_short,
            }}
          />
        </Card>
      )}
      <p className="mt-4 text-sm">
        <Link href={`${needPage}#pickup`} className="font-semibold text-brand underline underline-offset-4">
          {t.chantier.needs.detailTitle} {ltr(need.ref)}
        </Link>
      </p>
    </>
  )
}
