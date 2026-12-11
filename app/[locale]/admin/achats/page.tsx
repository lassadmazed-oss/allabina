import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { Empty, Notice, PageHead, Table, Tabs, withParam, type Col } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import SearchChip from '@/components/admin/SearchChip'
import { OrderStatusPill, RequestStatusPill } from '@/components/gestion'
import { PendingNeedsCard, PendingTransportsCard } from '@/components/SiteDay'
import { Pill, btnGhost } from '@/components/ui'
import { searchIds, searchedIds, type ListSearch } from '@/lib/admin-search-queries'
import { started } from '@/lib/early-read'
import { requireStaff } from '@/lib/auth'
import { REQUEST_STATUSES } from '@/lib/budget'
import { formatDate, formatMoney, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { adminSearchText } from '@/lib/i18n/v4/admin-search'
import { getPendingNeeds, getPendingTransports } from '@/lib/site-day-queries'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).purchases.title }
}

type RequestRow = {
  id: string
  ref: string
  reason: string
  status: string
  needed_by: string | null
  estimated_amount: number | null
  created_at: string
  projects: { id: string; ref: string; name: string } | null
}

type OrderRow = {
  id: string
  ref: string
  status: string
  supplier_name: string
  project_id: string
  project_name: string
  total_ttc: number
  invoiced_ttc: number
  paid: number
  created_at: string
}

/** مطالب الشراء والطلبيات (§8) — من الطلب إلى الدفع */
export default async function PurchasesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ status?: string; list?: string; q?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  // السرعة (11/12/2026، Agent 1): اللي ما يستنّاش الجلسة يبدا قبلها — طلبات الحضائر، وكي ما فمّاش بحث القائمتين زادة.
  // ما يتستعمل منها شيء قبل ما يعدّي `requireStaff`. وطريقة الخلاص تبدا كيف توصل الطلبيات، موش بعد الطلبات
  const status = sp.status && (REQUEST_STATUSES as readonly string[]).includes(sp.status) ? sp.status : ''
  const listsOf = (foundRequests: ListSearch | null, foundOrders: ListSearch | null) => {
    let requestQuery = sb().from('purchase_requests').select('id, ref, reason, status, needed_by, estimated_amount, created_at, projects(id, ref, name)')
    if (status) requestQuery = requestQuery.eq('status', status)
    if (foundRequests) requestQuery = requestQuery.in('id', searchedIds(foundRequests))
    let orderQuery = sb().from('purchase_order_overview').select('id, ref, status, supplier_name, project_id, project_name, total_ttc, invoiced_ttc, paid, created_at')
    if (foundOrders) orderQuery = orderQuery.in('id', searchedIds(foundOrders))
    const ordersRead = Promise.resolve(orderQuery.order('created_at', { ascending: false }).limit(200))
    // القطعة 3أ: كيفاش تتخلّص الطلبية (الفيو ما فيهاش) — المالية تشوف «تستنّى الخلاص · فيرمون» في القائمة
    const waysRead = ordersRead.then(async ({ data }): Promise<{ data: { id: string; payment_way: string }[] | null }> =>
      data && data.length > 0
        ? await sb().from('purchase_orders').select('id, payment_way').in('id', (data as OrderRow[]).map((o) => o.id)).not('payment_way', 'is', null)
        : { data: [] },
    )
    return Promise.all([requestQuery.order('created_at', { ascending: false }).limit(200), ordersRead, waysRead])
  }
  // searchIds يرجّع null بلا ما يقرا شيء كي النصّ فارغ — هاذاك علاش القائمتين ينجمو يبداو قبل الجلسة
  const searching = (typeof sp.q === 'string' ? sp.q.trim() : '') !== ''
  const pendingRead = started(Promise.all([getPendingNeeds(), getPendingTransports()]))
  const plainLists = searching ? null : started(listsOf(null, null))
  const session = await requireStaff(locale, 'purchases.read')
  // طلبات سلعة من الحضائر تنتظر القرار (24/11/2026)، وطلبات النقلة (25/11/2026)
  // «بحث: …» (manager 10/12/2026): what the admin search box finds, for each of the two lists
  const [[pendingNeeds, pendingTransports], foundRequests, foundOrders] = await Promise.all([
    pendingRead,
    searching ? searchIds(session, locale, 'purchase', sp.q) : null,
    searching ? searchIds(session, locale, 'order', sp.q) : null,
  ])
  const searched = foundRequests ?? foundOrders
  const base = `/${locale}/admin`

  const [{ data: requestData }, { data: orderData }, { data: wayData }] = await (plainLists ?? listsOf(foundRequests, foundOrders))
  const requests = (requestData ?? []) as unknown as RequestRow[]
  const orders = (orderData ?? []) as OrderRow[]
  const wayOf = new Map(((wayData ?? []) as { id: string; payment_way: string }[]).map((w) => [w.id, w.payment_way]))
  const ways = t.chantier.needs.pickup.ways

  // compact (owner 08/12/2026, «admin compact»): the lists behind tabs, the open one in its own box; the requests' status
  // filter on the tabs' row; no lede. What waits a decision from the sites (needs, transports) is a tab of its own, open
  // first while it holds anything: the notifications and the decisions lead to #besoins / #transports on this page
  const pendingCount = pendingNeeds.length + pendingTransports.length
  const list = sp.list === 'orders' ? 'orders' : sp.list === 'requests' || status || searched ? 'requests' : pendingCount > 0 ? 'pending' : 'requests'
  const here = `${base}/achats`
  const tabs = [
    ...(pendingCount > 0
      ? [{ href: withParam(here, { ...sp, status: undefined, q: undefined }, 'list', null), label: t.chantier.needs.pendingAll, count: pendingCount, on: list === 'pending', id: 'purchases-tab-pending' }]
      : []),
    { href: withParam(here, sp, 'list', pendingCount > 0 ? 'requests' : null), label: t.purchases.requests, count: requests.length, on: list === 'requests', id: 'purchases-tab-requests' },
    { href: withParam(here, sp, 'list', 'orders'), label: t.purchases.orders, count: orders.length, on: list === 'orders', id: 'purchases-tab-orders' },
  ]

  const requestCols: Col[] = [
    { key: 'ref', label: t.estimates.ref, phone: 'title' },
    { key: 'project', label: t.estimates.project, phone: 'sub' },
    { key: 'reason', label: t.purchases.reason, phone: 'meta' },
    { key: 'needed', label: t.purchases.neededBy, phone: 'meta' },
    { key: 'estimated', label: t.purchases.estimated, phone: 'meta', num: true },
    { key: 'status', label: t.common.status, phone: 'meta' },
  ]
  const requestRows = requests.map((r) => ({
    key: r.id,
    href: `${base}/achats/${r.id}`,
    cells: {
      ref: (
        <>
          <span className="num font-semibold text-brand">{ltr(r.ref)}</span>
          <span className="block text-xs font-normal text-faint">{formatDate(r.created_at)}</span>
        </>
      ),
      project: r.projects ? (
        <Link href={`${base}/projets/${r.projects.id}`} className="text-brand underline-offset-4 hover:underline">
          {r.projects.name}
        </Link>
      ) : (
        '—'
      ),
      reason: <span className="text-muted">{r.reason}</span>,
      needed: <span className="text-xs text-muted">{formatDate(r.needed_by)}</span>,
      estimated:
        r.estimated_amount !== null ? (
          <>
            {formatMoney(Number(r.estimated_amount), locale)}
            <AmountWords amount={Number(r.estimated_amount)} locale={locale} />
          </>
        ) : (
          <span className="text-faint">—</span>
        ),
      status: <RequestStatusPill status={r.status} t={t} />,
    },
  }))

  const orderCols: Col[] = [
    { key: 'ref', label: t.estimates.ref, phone: 'title' },
    { key: 'supplier', label: t.purchases.supplier, phone: 'sub' },
    { key: 'project', label: t.estimates.project, phone: 'meta' },
    { key: 'ttc', label: t.estimates.totalTTC, phone: 'meta', num: true },
    { key: 'invoiced', label: t.purchases.invoiced, phone: 'meta', num: true },
    { key: 'paid', label: t.budget.paid, phone: 'meta', num: true },
    { key: 'status', label: t.common.status, phone: 'meta' },
  ]
  const orderRows = orders.map((o) => ({
    key: o.id,
    href: `${base}/commandes/${o.id}`,
    cells: {
      ref: (
        <>
          <span className="num font-semibold text-brand">{ltr(o.ref)}</span>
          <span className="block text-xs font-normal text-faint">{formatDate(o.created_at)}</span>
        </>
      ),
      supplier: o.supplier_name,
      project: <span className="text-muted">{o.project_name}</span>,
      ttc: (
        <>
          <span className="font-semibold">{formatMoney(Number(o.total_ttc), locale)}</span>
          <AmountWords amount={Number(o.total_ttc)} locale={locale} />
        </>
      ),
      invoiced: (
        <>
          <span className="text-muted">{formatMoney(Number(o.invoiced_ttc), locale)}</span>
          <AmountWords amount={Number(o.invoiced_ttc)} locale={locale} />
        </>
      ),
      paid: (
        <>
          <span className="text-muted">{formatMoney(Number(o.paid), locale)}</span>
          <AmountWords amount={Number(o.paid)} locale={locale} />
        </>
      ),
      status: (
        <span className="inline-flex flex-wrap items-center gap-1">
          <OrderStatusPill status={o.status} t={t} />
          {(() => {
            const way = wayOf.get(o.id)
            if (!way || !(way in ways) || o.status === 'draft' || o.status === 'cancelled') return null
            const unpaid = Math.round(Number(o.paid) * 1000) < Math.round(Number(o.total_ttc) * 1000)
            return <Pill tone={unpaid ? 'amber' : 'green'}>{`${unpaid ? t.chantier.needs.pickup.toPay : t.chantier.needs.pickup.paid} · ${ways[way as keyof typeof ways]}`}</Pill>
          })()}
        </span>
      ),
    },
  }))

  return (
    <>
      <PageHead title={t.purchases.title}>
        <div className="ak-filterbar">
          {searched ? (
            <div className="ak-qline">
              <SearchChip text={searched.text} clear={withParam(here, sp, 'q', '')} w={adminSearchText(locale)} />
              <Tabs items={tabs} label={t.purchases.title} />
            </div>
          ) : (
            <Tabs items={tabs} label={t.purchases.title} />
          )}
          {list === 'requests' && (
            <form id="purchases-filter" className="aa-filter" role="search">
              <input type="hidden" name="list" value="requests" />
              {searched && <input type="hidden" name="q" value={searched.text} />}
              <select id="f-status" name="status" defaultValue={status} aria-label={t.common.status} className="ui-input aa-filter-sel">
                <option value="">{t.common.all}</option>
                {REQUEST_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {t.purchases.requestStatus[s]}
                  </option>
                ))}
              </select>
              <button type="submit" className={btnGhost}>
                {t.common.filter}
              </button>
            </form>
          )}
        </div>
      </PageHead>
      <Notice ok={sp.ok} err={sp.err} t={t} />
      {list === 'pending' ? (
        <Fit className="aa-pending-fit" label={t.chantier.needs.pendingAll}>
          {pendingNeeds.length > 0 && <PendingNeedsCard needs={pendingNeeds} canDecide={session.permissions.has('purchases.needs')} locale={locale} t={t} />}
          {pendingTransports.length > 0 && <PendingTransportsCard transports={pendingTransports} canDecide={session.permissions.has('purchases.transport')} locale={locale} t={t} />}
        </Fit>
      ) : list === 'requests' ? (
        <section id="purchase-requests" aria-label={t.purchases.requests}>
          {requests.length === 0 ? (
            <Empty ai="bricks" title={t.purchases.noRequests} text={t.purchases.newRequestHint} />
          ) : (
            <Fit className="ak-fit--card ak-fit--duo" label={t.purchases.requests}>
              <Table cols={requestCols} rows={requestRows} caption={t.purchases.requests} />
            </Fit>
          )}
        </section>
      ) : (
        <section id="purchase-orders" aria-label={t.purchases.orders}>
          {orders.length === 0 ? (
            <Empty ai="factory" title={t.purchases.noOrders} />
          ) : (
            <Fit className="ak-fit--card ak-fit--duo" label={t.purchases.orders}>
              <Table cols={orderCols} rows={orderRows} caption={t.purchases.orders} />
            </Fit>
          )}
        </section>
      )}
    </>
  )
}
