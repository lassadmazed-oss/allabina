import Shell from '@/components/Shell'
import { Banner } from '@/components/ui'
import { requireSupplier } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'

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

  const { data: supplier } = await sb().from('suppliers').select('company_name').eq('id', session.supplierId).maybeSingle()

  return (
    <Shell
      locale={locale}
      t={t}
      spaceLabel={t.nav.supplierSpace}
      userName={supplier?.company_name ?? session.fullName}
      userRole={session.fullName}
      items={[
        { href: base, label: t.nav.dashboard },
        { href: `${base}/entreprise`, label: t.nav.company },
        { href: `${base}/produits`, label: t.nav.products },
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
