import PartnerSteps from '@/components/PartnerSteps'
import RenewalNotice from '@/components/RenewalNotice'
import { Card, Empty, Flash, PageHeader, Stat, btnGhost, btnSmall } from '@/components/ui'
import { requireSupplier } from '@/lib/auth'
import { formatDate, formatNumber, ltr } from '@/lib/format'
import { markMyNotificationsReadAction } from '@/lib/actions/notifications'
import { getMyNotifications } from '@/lib/notification-queries'
import { partnerSpaceOf } from '@/lib/partners'
import { getDict, toLocale } from '@/lib/i18n'
import { getRenewalState } from '@/lib/partner-queries'
import { sb } from '@/lib/supabase'
import { getOrdersFor, getRfqsFor, isRfqOpen } from '@/lib/supplier-rfq'
import NotificationLink from '@/components/NotificationLink'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).nav.supplierSpace }
}

/** لوحة المزوّد (§12.3): ما ينتظر منه جواباً، طلبياته الجارية، أسعاره، وإشعاراته */
export default async function SupplierDashboard({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  // «إيميلك تأكّد» بعد الرابط (تأكيد الإيميل، 24/11/2026)، وكلّ رسالة توصل لهنا
  const sp = await searchParams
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

  const [{ count: products }, pending, validated, refused, rfqs, orders, notifications, renewal, { data: me }, { count: leadsNew }, { count: leadsAll }, { count: designs }] = await Promise.all([
    sb().from('supplier_products').select('id', { count: 'exact', head: true }).eq('supplier_id', session.supplierId),
    priceCount('pending'),
    priceCount('validated'),
    priceCount('refused'),
    getRfqsFor(session.supplierId),
    getOrdersFor(session.supplierId),
    getMyNotifications(session.userId, t, locale, 'company', 10),
    getRenewalState(session.supplierId),
    sb().from('suppliers').select('trade').eq('id', session.supplierId).maybeSingle(),
    sb().from('partner_leads').select('id', { count: 'exact', head: true }).eq('supplier_id', session.supplierId).eq('status', 'new'),
    sb().from('partner_leads').select('id', { count: 'exact', head: true }).eq('supplier_id', session.supplierId),
    sb().from('house_models').select('id', { count: 'exact', head: true }).eq('architect_id', session.supplierId),
  ])
  // المزوّد، المعماري، أو البنك: كلّ واحد أرقامه (21/11/2026)
  const space = partnerSpaceOf(me?.trade as string | null)
  const awaiting = rfqs.filter((r) => isRfqOpen(r.status) && !r.quote).length
  const ordersOpen = orders.filter((o) => o.status === 'sent' || o.status === 'partially_received').length
  const unread = notifications.filter((n) => !n.read).length

  return (
    <>
      <PageHeader title={`${t.portal.dashboardTitle} — ${session.fullName}`} />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <RenewalNotice state={renewal} locale={locale} t={t} />
      <PartnerSteps supplierId={session.supplierId} status={session.supplierStatus} locale={locale} t={t} />
      {space === 'supplier' ? (
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3">
          <Stat value={formatNumber(awaiting)} label={t.portal.rfqAwaiting} tone="gold" href={`${base}/demandes`} />
          <Stat value={formatNumber(ordersOpen)} label={t.portal.ordersOpen} href={`${base}/commandes`} />
          <Stat value={formatNumber(products ?? 0)} label={t.portal.myProducts} href={`${base}/produits`} />
          <Stat value={formatNumber(pending)} label={t.portal.pricesPending} tone="gold" href={`${base}/produits`} />
          <Stat value={formatNumber(validated)} label={t.portal.pricesValidated} href={`${base}/produits`} />
          <Stat value={formatNumber(refused)} label={t.portal.pricesRefused} href={`${base}/produits`} />
        </div>
      ) : (
        <div id="partner-stats" className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3">
          <Stat value={formatNumber(leadsNew ?? 0)} label={space === 'bank' ? t.portal.financingNew : t.portal.clientsNew} tone="gold" href={`${base}/contacts`} />
          <Stat value={formatNumber(leadsAll ?? 0)} label={space === 'bank' ? t.nav.leadsBank : t.nav.leadsArchitect} href={`${base}/contacts`} />
          {me?.trade === 'architecte' && <Stat value={formatNumber(designs ?? 0)} label={t.nav.myDesigns} href={`${base}/modeles`} />}
        </div>
      )}

      <Card title={t.space.notifications} className="mt-6">
        {notifications.length === 0 ? (
          <Empty>{t.space.noNotifications}</Empty>
        ) : (
          <>
            <ul className="grid gap-2">
              {notifications.map((n) => (
                <li key={n.id} className={`rounded-lg border px-3 py-2 text-sm ${n.read ? 'border-line text-ink-soft' : 'border-gold-light bg-gold-soft font-semibold text-ink'}`}>
                  <NotificationLink id={n.id} href={n.href ?? base} locale={locale} read={n.read} className="underline-offset-4 hover:underline">
                    {n.text} {n.ref && <span className="num">{ltr(n.ref)}</span>}
                  </NotificationLink>
                  <span className="ms-2 text-xs font-normal text-faint">{formatDate(n.at)}</span>
                </li>
              ))}
            </ul>
            {unread > 0 && (
              <form action={markMyNotificationsReadAction} className="mt-3">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="back" value={base} />
                <input type="hidden" name="space" value="company" />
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
