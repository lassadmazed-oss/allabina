import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { OrderStatusPill, RequestStatusPill } from '@/components/gestion'
import { PendingNeedsCard, PendingTransportsCard } from '@/components/SiteDay'
import { Card, Empty, Flash, PageHeader, btnGhost, inputCls, tdCls, thCls } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { REQUEST_STATUSES } from '@/lib/budget'
import { formatDate, formatMoney, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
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
  searchParams: Promise<{ status?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'purchases.read')
  // طلبات سلعة من الحضائر تنتظر القرار (24/11/2026)، وطلبات النقلة (25/11/2026)
  const [pendingNeeds, pendingTransports] = await Promise.all([getPendingNeeds(), getPendingTransports()])
  const base = `/${locale}/admin`
  const status = sp.status && (REQUEST_STATUSES as readonly string[]).includes(sp.status) ? sp.status : ''

  let requestQuery = sb().from('purchase_requests').select('id, ref, reason, status, needed_by, estimated_amount, created_at, projects(id, ref, name)')
  if (status) requestQuery = requestQuery.eq('status', status)

  const [{ data: requestData }, { data: orderData }] = await Promise.all([
    requestQuery.order('created_at', { ascending: false }).limit(200),
    sb()
      .from('purchase_order_overview')
      .select('id, ref, status, supplier_name, project_id, project_name, total_ttc, invoiced_ttc, paid, created_at')
      .order('created_at', { ascending: false })
      .limit(200),
  ])
  const requests = (requestData ?? []) as unknown as RequestRow[]
  const orders = (orderData ?? []) as OrderRow[]

  return (
    <>
      <PageHeader title={t.purchases.title} lede={t.purchases.lede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      {pendingNeeds.length > 0 && <PendingNeedsCard needs={pendingNeeds} canDecide={session.permissions.has('purchases.needs')} locale={locale} t={t} />}
      {pendingTransports.length > 0 && <PendingTransportsCard transports={pendingTransports} canDecide={session.permissions.has('purchases.transport')} locale={locale} t={t} />}

      <Card title={t.purchases.requests} hint={t.purchases.newRequestHint}>
        <form className="mb-4 grid gap-3 @md:grid-cols-[14rem_auto] sm:justify-start">
          <select id="f-status" name="status" defaultValue={status} aria-label={t.common.status} className={inputCls}>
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
        {requests.length === 0 ? (
          <Empty>{t.purchases.noRequests}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className={thCls}>{t.estimates.ref}</th>
                  <th className={thCls}>{t.estimates.project}</th>
                  <th className={thCls}>{t.purchases.reason}</th>
                  <th className={thCls}>{t.purchases.neededBy}</th>
                  <th className={thCls}>{t.purchases.estimated}</th>
                  <th className={thCls}>{t.common.status}</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => (
                  <tr key={r.id}>
                    <td className={tdCls}>
                      <Link href={`${base}/achats/${r.id}`} className="num font-semibold text-brand underline-offset-4 hover:underline">
                        {ltr(r.ref)}
                      </Link>
                      <span className="block text-xs text-faint">{formatDate(r.created_at)}</span>
                    </td>
                    <td className={tdCls}>
                      {r.projects ? (
                        <Link href={`${base}/projets/${r.projects.id}`} className="text-brand underline-offset-4 hover:underline">
                          {r.projects.name}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className={`${tdCls} text-muted`}>{r.reason}</td>
                    <td className={`${tdCls} text-xs text-muted`}>{formatDate(r.needed_by)}</td>
                    <td className={`${tdCls} num`}>{r.estimated_amount !== null ? formatMoney(Number(r.estimated_amount), locale) : <span className="text-faint">—</span>}
                        {r.estimated_amount !== null && <AmountWords amount={Number(r.estimated_amount)} locale={locale} />}
                      </td>
                    <td className={tdCls}>
                      <RequestStatusPill status={r.status} t={t} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title={t.purchases.orders} className="mt-5">
        {orders.length === 0 ? (
          <Empty>{t.purchases.noOrders}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className={thCls}>{t.estimates.ref}</th>
                  <th className={thCls}>{t.purchases.supplier}</th>
                  <th className={thCls}>{t.estimates.project}</th>
                  <th className={thCls}>{t.estimates.totalTTC}</th>
                  <th className={thCls}>{t.purchases.invoiced}</th>
                  <th className={thCls}>{t.budget.paid}</th>
                  <th className={thCls}>{t.common.status}</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className={tdCls}>
                      <Link href={`${base}/commandes/${o.id}`} className="num font-semibold text-brand underline-offset-4 hover:underline">
                        {ltr(o.ref)}
                      </Link>
                      <span className="block text-xs text-faint">{formatDate(o.created_at)}</span>
                    </td>
                    <td className={tdCls}>{o.supplier_name}</td>
                    <td className={`${tdCls} text-muted`}>{o.project_name}</td>
                    <td className={`${tdCls} num font-semibold`}>{formatMoney(Number(o.total_ttc), locale)}
                    <AmountWords amount={Number(o.total_ttc)} locale={locale} /></td>
                    <td className={`${tdCls} num text-muted`}>{formatMoney(Number(o.invoiced_ttc), locale)}
                    <AmountWords amount={Number(o.invoiced_ttc)} locale={locale} /></td>
                    <td className={`${tdCls} num text-muted`}>{formatMoney(Number(o.paid), locale)}
                    <AmountWords amount={Number(o.paid)} locale={locale} /></td>
                    <td className={tdCls}>
                      <OrderStatusPill status={o.status} t={t} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}
