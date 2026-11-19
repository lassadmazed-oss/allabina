import Link from 'next/link'
import PartnerSteps from '@/components/PartnerSteps'
import RenewalNotice from '@/components/RenewalNotice'
import { Card, Empty, PageHeader, Stat, btnGhost, btnSmall } from '@/components/ui'
import { markSupplierNotificationsReadAction } from '@/lib/actions/portal'
import { requireSupplier } from '@/lib/auth'
import { formatDate, formatNumber, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { getRenewalState } from '@/lib/partner-queries'
import { sb } from '@/lib/supabase'
import { getOrdersFor, getRfqsFor, isRfqOpen } from '@/lib/supplier-rfq'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).nav.supplierSpace }
}

type NotificationRow = { id: number; kind: string; payload: { ref?: string; request?: string; request_ref?: string; order?: string }; read_at: string | null; created_at: string }

/** لوحة المزوّد (§12.3): ما ينتظر منه جواباً، طلبياته الجارية، أسعاره، وإشعاراته */
export default async function SupplierDashboard({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const session = await requireSupplier(locale)
  const base = `/${locale}/fournisseur`

  const priceCount = async (status: string) => {
    const { count } = await sb()
      .from('material_prices')
      .select('id', { count: 'exact', head: true })
      .eq('supplier_id', session.supplierId)
      .eq('status', status)
    return count ?? 0
  }

  const [{ count: products }, pending, validated, refused, rfqs, orders, { data: notificationData }, renewal] = await Promise.all([
    sb().from('supplier_products').select('id', { count: 'exact', head: true }).eq('supplier_id', session.supplierId),
    priceCount('pending'),
    priceCount('validated'),
    priceCount('refused'),
    getRfqsFor(session.supplierId),
    getOrdersFor(session.supplierId),
    sb().from('notifications').select('id, kind, payload, read_at, created_at').eq('user_id', session.userId).order('created_at', { ascending: false }).limit(10),
    getRenewalState(session.supplierId),
  ])
  const awaiting = rfqs.filter((r) => isRfqOpen(r.status) && !r.quote).length
  const ordersOpen = orders.filter((o) => o.status === 'sent' || o.status === 'partially_received').length
  const notifications = (notificationData ?? []) as NotificationRow[]
  const unread = notifications.filter((n) => !n.read_at).length
  const labels = t.portal.notif as Record<string, string>

  // الإشعار يفتح ما يتحدّث عنه: طلب السعر أو الطلبية
  const linkOf = (n: NotificationRow): string =>
    n.kind === 'order_sent' && n.payload.order ? `${base}/commandes/${n.payload.order}` : n.payload.request ? `${base}/demandes/${n.payload.request}` : base

  return (
    <>
      <PageHeader title={`${t.portal.dashboardTitle} — ${session.fullName}`} />
      <RenewalNotice state={renewal} locale={locale} t={t} />
      <PartnerSteps supplierId={session.supplierId} status={session.supplierStatus} locale={locale} t={t} />
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3">
        <Stat value={formatNumber(awaiting)} label={t.portal.rfqAwaiting} tone="gold" href={`${base}/demandes`} />
        <Stat value={formatNumber(ordersOpen)} label={t.portal.ordersOpen} href={`${base}/commandes`} />
        <Stat value={formatNumber(products ?? 0)} label={t.portal.myProducts} href={`${base}/produits`} />
        <Stat value={formatNumber(pending)} label={t.portal.pricesPending} tone="gold" href={`${base}/produits`} />
        <Stat value={formatNumber(validated)} label={t.portal.pricesValidated} href={`${base}/produits`} />
        <Stat value={formatNumber(refused)} label={t.portal.pricesRefused} href={`${base}/produits`} />
      </div>

      <Card title={t.space.notifications} className="mt-6">
        {notifications.length === 0 ? (
          <Empty>{t.space.noNotifications}</Empty>
        ) : (
          <>
            <ul className="grid gap-2">
              {notifications.map((n) => (
                <li key={n.id} className={`rounded-lg border px-3 py-2 text-sm ${n.read_at ? 'border-line text-ink-soft' : 'border-gold-light bg-gold-soft font-semibold text-ink'}`}>
                  <Link href={linkOf(n)} className="underline-offset-4 hover:underline">
                    {labels[n.kind] ?? n.kind} <span className="num">{ltr(n.kind === 'quote_declined' || n.kind === 'quote_accepted' ? (n.payload.request_ref ?? '') : (n.payload.ref ?? ''))}</span>
                  </Link>
                  <span className="ms-2 text-xs font-normal text-faint">{formatDate(n.created_at)}</span>
                </li>
              ))}
            </ul>
            {unread > 0 && (
              <form action={markSupplierNotificationsReadAction} className="mt-3">
                <input type="hidden" name="locale" value={locale} />
                <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                  {t.space.markRead}
                </button>
              </form>
            )}
          </>
        )}
      </Card>
    </>
  )
}
