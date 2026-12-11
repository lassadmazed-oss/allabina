import Link from 'next/link'
import { notFound } from 'next/navigation'
import NeedPickup, { type PickupFloat } from '@/components/NeedPickup'
import NeedSourcing from '@/components/NeedSourcing'
import { NeedDetailCard } from '@/components/SiteDay'
import { Notice, PageHead } from '@/components/admin/kit'
import { requireStaff } from '@/lib/auth'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { floatShortfall } from '@/lib/need-lines'
import { isQuoteOpen, needAsked, needLines, needOffers, needOrder, needQuote, needRequester, needSourcing, needUnits, requestItems } from '@/lib/need-sourcing-queries'
import { getFloats, getSiteNeed } from '@/lib/site-day-queries'
import { getSiteAccess, getSiteProject } from '@/lib/site-queries'
import { tunisToday } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.needs.detailTitle }
}

/**
 * طلب سلعة وحدو (03/12/2026، صاحب المشروع: «كي ننزل على النوتيفيكاسيون تهزني لين للحاجة هذيك … يجيني طلب سلعة
 * … يهزني طول طلب السلعة»). الإشعارات الثلاثة (طلب جديد، تصادق، القرار لصاحبو) تحلّ هذه الشاشة.
 *
 * يشوفها فريق الحضيرة اللي يشوف طلباتها (كيما صفحة الحضيرة)، ومن يخدم في الشراءات. القرار لمن يصادق على
 * الشراءات والطلب مازال يستنّى؛ «عاود اطلب» لمن يطلب السلعة في الحضيرة؛ «اعمل طلب شراء» بعد الموافقة لمن يعملها.
 * طلب من حضيرة أخرى (المعرّف في العنوان) ← «ما لقيناهاش».
 */
export default async function SiteNeedDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string; need: string }>
  searchParams: Promise<{ ok?: string; err?: string; q?: string }>
}) {
  const { locale: rawLocale, id, need: needId } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale)
  if (!isUuid(id) || !isUuid(needId)) notFound()
  const has = (p: string) => session.permissions.has(p)

  const [need, access, project] = await Promise.all([getSiteNeed(id, needId), getSiteAccess(session, id), getSiteProject(id)])
  if (!need || !project) notFound()
  const siteSees = !!access && (access.supply || access.all || access.validator)
  const officeSees = has('purchases.read') || has('purchases.needs') || has('purchases.request')
  if (!siteSees && !officeSees) notFound()

  const n = t.chantier.needs
  const open = project.status !== 'archived'
  const base = `/${locale}/admin`
  const againHref = access?.supply && open ? `${base}/chantiers/${id}/besoin?again=${need.id}` : null
  // «شكون يبيع؟» (11/12/2026): للمكتب اللي يقرّر ولّا يشري برك، الأسوام موش للحضيرة
  const buyer = has('purchases.needs') || has('purchases.request')
  const [lines, units, quote] = await Promise.all([buyer ? needLines(need.id) : [], needUnits(), needQuote(need.id)])
  const quoteOpen = !!quote && isQuoteOpen(quote.status)
  // القطعة 3أ: العروض للمكتب برك (الأسوام)؛ الطلبية («امشي خوذ السلعة») للشيف وللمكتب
  const [sourcing, offers, asked] = buyer
    ? await Promise.all([needSourcing(id, lines), quote && quoteOpen ? needOffers(quote.id) : null, quote && quoteOpen ? needAsked(quote.id) : null])
    : [null, null, null]
  const order = quote && quoteOpen ? await needOrder(quote.id, offers?.items ?? (await requestItems(quote.id))) : null
  // «اطلب ديفي» (القطعة 2): لمن يعمل مطالب الشراء؛ والطلب اللي يستنّى يتوافق عليه معاه، لذا لازم ينجم يوافق زادة
  const canAsk = has('purchases.request') && open && (need.status === 'approved' || (need.status === 'sent' && has('purchases.needs')))
  // «اختار الشركة هذي» (القطعة 3أ): يعمل الطلبية ويبعثها؛ والمطلب اللي يستنّى يتصادق معاه، لذا لازم يصادق زادة
  const choosable = !!quote && (quote.status === 'submitted' || quote.status === 'validated') && !order
  const canChoose = choosable && open && has('purchases.order') && (quote?.status === 'validated' || has('purchases.validate'))
  // «عمّر سومها» (القطعة 3ب-2): لمن يبعث طلب الديفي، ما دام يقبل عروض
  const canEnter = choosable && open && has('purchases.request')
  const ask = buyer
    ? { needId: need.id, quote, quoteOpen, canAsk, pending: need.status === 'sent', today: tunisToday(), offers, ordered: !!order, canChoose, waitsValidation: quote?.status === 'submitted', asked, canEnter }
    : undefined
  // العهدة: كان الطلبية تتخلّص من عهدة الشيف، المكتب يشوف قدّاش عندو وقدّاش ناقص
  let float: PickupFloat | null = null
  if (order && order.paymentWay === 'ahda' && buyer) {
    const requester = await needRequester(need.id)
    if (requester) {
      const left = (await getFloats(id)).get(requester.id)?.left ?? 0
      const short = floatShortfall(left, order.total)
      const giveHref = short > 0 && has('expenses.advance') && open ? `${base}/projets/${id}/ahda?pour=${requester.id}&montant=${short}` : null
      float = { holder: requester.name, left, short, giveHref }
    }
  }
  // «أخذت السلعة وخلّصت» (الشراءات 3ب-1): للي يستلم السلعة في الحضيرة، كي الطلبية من العهدة ومازالت تستنّى سلعة
  const payHref =
    order && order.paymentWay === 'ahda' && (order.status === 'sent' || order.status === 'partially_received') && access?.receive && has('sites.receive') && open
      ? `${base}/chantiers/${id}/besoin/${need.id}/khlas`
      : null
  const q = typeof sp.q === 'string' ? sp.q.slice(0, 60) : ''
  // طلب الديفي (القطعة 2) هو طلب الشراء: كي يكون، الرابط القديم «اعمل طلب شراء» ما عادش يبان
  const purchaseHref = need.status === 'approved' && !quoteOpen && has('purchases.request') && has('purchases.read') && open ? `${base}/projets/${id}?tab=chantier#achats` : null

  return (
    <>
      <PageHead title={`${n.detailTitle} ${need.ref}`} sub={`${project.ref} · ${project.name}`} />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <NeedDetailCard need={need} canDecide={has('purchases.needs')} againHref={againHref} purchaseHref={purchaseHref} locale={locale} t={t} />
      {purchaseHref && <p className="mt-2 text-sm text-muted">{n.toPurchaseHint}</p>}
      {order && (
        <NeedPickup
          order={order}
          units={units}
          showAmount={buyer || order.paymentWay === 'ahda'}
          float={float}
          orderHref={has('purchases.read') ? `${base}/commandes/${order.id}` : null}
          payHref={payHref}
          locale={locale}
          t={t}
        />
      )}
      {sourcing && <NeedSourcing sourcing={sourcing} units={units} q={q} here={`${base}/chantiers/${id}/besoin/${need.id}`} ask={ask} locale={locale} t={t} />}
      <nav id="need-links" aria-label={n.title} className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {siteSees && (
          <Link href={`${base}/chantiers/${id}#besoins`} className="font-semibold text-brand underline underline-offset-4">
            {n.siteAll}
          </Link>
        )}
        {has('purchases.read') && (
          <Link href={`${base}/achats#besoins`} className="font-semibold text-brand underline underline-offset-4">
            {n.pendingAll}
          </Link>
        )}
      </nav>
    </>
  )
}
