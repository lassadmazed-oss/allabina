import { PageHeader, Stat } from '@/components/ui'
import { requireSupplier } from '@/lib/auth'
import { formatNumber } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).nav.supplierSpace }
}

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

  const [{ count: products }, pending, validated, refused] = await Promise.all([
    sb().from('supplier_products').select('id', { count: 'exact', head: true }).eq('supplier_id', session.supplierId),
    priceCount('pending'),
    priceCount('validated'),
    priceCount('refused'),
  ])

  return (
    <>
      <PageHeader title={`${t.portal.dashboardTitle} — ${session.fullName}`} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat value={formatNumber(products ?? 0)} label={t.portal.myProducts} href={`${base}/produits`} />
        <Stat value={formatNumber(pending)} label={t.portal.pricesPending} tone="gold" href={`${base}/produits`} />
        <Stat value={formatNumber(validated)} label={t.portal.pricesValidated} href={`${base}/produits`} />
        <Stat value={formatNumber(refused)} label={t.portal.pricesRefused} href={`${base}/produits`} />
      </div>
    </>
  )
}
