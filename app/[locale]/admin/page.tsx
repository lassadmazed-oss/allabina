import Link from 'next/link'
import { Card, PageHeader, Stat } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { formatNumber } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).dashboard.title }
}

/** منشئ فلتر PostgREST — بلا أنواع مولَّدة للقاعدة بعد، فنوعه مفتوح */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Filter = any

const count = async (table: string, filter: (q: Filter) => Filter): Promise<number> => {
  const { count: n } = await filter(sb().from(table).select('id', { count: 'exact', head: true }))
  return n ?? 0
}

/**
 * لوحة القيادة — المرحلة 1: الكاتالوج والأسعار والمزوّدون.
 * مؤشّرات المشاريع والميزانيات والمصاريف (§12.2) تدخل مع وحداتها؛ لا
 * تُعرض هنا خاناتٌ لأرقام لا مصدر لها بعد.
 */
export default async function AdminDashboard({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const session = await requireStaff(locale)
  const has = (p: string) => session.permissions.has(p)
  const base = `/${locale}/admin`

  const [materials, categories, suppliers, suppliersPending, pricesPending, materialsPending, withoutReference, projectsOpen, estimatesPending] =
    await Promise.all([
      count('materials', (q) => q.eq('status', 'validated')),
      count('material_categories', (q) => q.eq('is_active', true)),
      count('suppliers', (q) => q.eq('status', 'active')),
      count('suppliers', (q) => q.eq('status', 'pending')),
      count('material_prices', (q) => q.eq('status', 'pending').eq('price_type', 'fournisseur')),
      count('materials', (q) => q.eq('status', 'pending')),
      count('material_overview', (q) => q.eq('status', 'validated').is('reference_amount', null)),
      count('projects', (q) => q.in('status', ['study', 'active'])),
      count('estimate_versions', (q) => q.eq('status', 'pending_validation')),
    ])

  const todo: { n: number; label: string; href: string; show: boolean }[] = [
    {
      n: estimatesPending,
      label: t.dashboard.estimatesPending,
      href: `${base}/devis?status=pending_validation`,
      show: has('estimates.validate'),
    },
    { n: pricesPending, label: t.dashboard.pricesPending, href: `${base}/prix`, show: has('prices.validate') },
    {
      n: suppliersPending,
      label: t.dashboard.suppliersPending,
      href: `${base}/fournisseurs?status=pending`,
      show: has('suppliers.manage'),
    },
    {
      n: materialsPending,
      label: t.dashboard.materialsPending,
      href: `${base}/materiaux?status=pending`,
      show: has('catalog.manage'),
    },
    {
      n: withoutReference,
      label: t.dashboard.withoutReference,
      href: `${base}/materiaux?ref=none`,
      show: has('prices.read'),
    },
  ].filter((x) => x.show && x.n > 0)

  return (
    <>
      <PageHeader title={t.dashboard.title} lede={t.dashboard.lede} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat value={formatNumber(materials)} label={t.dashboard.materials} href={`${base}/materiaux`} />
        <Stat value={formatNumber(categories)} label={t.dashboard.categories} href={`${base}/categories`} />
        <Stat value={formatNumber(suppliers)} label={t.dashboard.suppliers} href={`${base}/fournisseurs`} />
        {has('projects.read') && <Stat value={formatNumber(projectsOpen)} label={t.dashboard.projectsActive} href={`${base}/projets`} tone="gold" />}
      </div>

      <Card title={t.dashboard.todo} className="mt-6">
        {todo.length === 0 ? (
          <p className="text-sm text-muted">{t.dashboard.nothingTodo}</p>
        ) : (
          <ul className="grid gap-2">
            {todo.map((x) => (
              <li key={x.href}>
                <Link
                  href={x.href}
                  className="flex items-center justify-between gap-3 rounded-lg border border-line px-4 py-3 transition hover:border-brand"
                >
                  <span className="text-sm font-medium">{x.label}</span>
                  <span className="num display text-xl font-extrabold text-gold">{formatNumber(x.n)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  )
}
