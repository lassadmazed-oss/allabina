import Shell from '@/components/Shell'
import { Banner } from '@/components/ui'
import { requireSupplier } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { countNewLeads } from '@/lib/partner-queries'
import { sb } from '@/lib/supabase'
import { countRfqsAwaiting } from '@/lib/supplier-rfq'
import { getBell } from '@/lib/notification-queries'

export default async function SupplierLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const session = await requireSupplier(locale)
  const base = `/${locale}/fournisseur`

  const [{ data: supplier }, awaiting, leads, bell] = await Promise.all([
    sb().from('suppliers').select('company_name, trade').eq('id', session.supplierId).maybeSingle(),
    // طلبات أسعار مفتوحة لم يُجب عنها: الرقم على القائمة
    countRfqsAwaiting(session.supplierId),
    countNewLeads(session.supplierId),
    getBell(session.userId, t, locale),
  ])

  return (
    <Shell
      locale={locale}
      t={t}
      spaceLabel={t.nav.supplierSpace}
      userName={supplier?.company_name ?? session.fullName}
      userRole={session.fullName}
      bell={{ data: bell, allHref: base }}
      items={[
        { href: base, label: t.nav.dashboard, icon: 'grid', short: t.app.short.dashboard },
        { href: `${base}/demandes`, label: t.nav.rfq, badge: awaiting || undefined, icon: 'file', short: t.app.short.rfq },
        { href: `${base}/commandes`, label: t.nav.myOrders, icon: 'box', short: t.app.short.orders },
        { href: `${base}/produits`, label: t.nav.products, icon: 'tag', short: t.app.short.products },
        { href: `${base}/entreprise`, label: t.nav.company },
        { href: `${base}/vitrine`, label: t.nav.vitrine },
        // تصاميم المعماري: نماذج مساكن تحمل اسمه وشعاره
        ...(supplier?.trade === 'architecte' ? [{ href: `${base}/modeles`, label: t.nav.myDesigns }] : []),
        { href: `${base}/articles`, label: t.nav.myArticles },
        { href: `${base}/abonnement`, label: t.nav.subscription },
        { href: `${base}/contacts`, label: t.nav.leads, badge: leads || undefined },
      ]}
    >
      {session.supplierStatus === 'pending' && (
        <div className="mb-5">
          <Banner tone="warn">{t.portal.pendingBanner}</Banner>
        </div>
      )}
      {session.supplierStatus === 'suspended' && (
        <div className="mb-5">
          <Banner tone="bad">{t.portal.suspendedBanner}</Banner>
        </div>
      )}
      {children}
    </Shell>
  )
}
