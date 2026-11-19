import Link from 'next/link'
import { redirect } from 'next/navigation'
import { BudgetAlert, BudgetBar } from '@/components/gestion'
import { Card, Empty, PageHeader, Stat, tdCls, thCls } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { formatMoney, formatNumber, ltr } from '@/lib/format'
import { getOpenProjectsMoney } from '@/lib/gestion'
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
  // أدوار الميدان: بيتها الحضائر، لا أرقام الكاتالوج
  if (has('sites.work') && !has('catalog.read')) redirect(`${base}/chantiers`)

  const [materials, categories, suppliers, suppliersPending, pricesPending, materialsPending, withoutReference, projectsOpen, estimatesPending, requestsPending, money, housingOpen, housingToDecide, resetRequests, reportsToValidate] =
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
      count('purchase_requests', (q) => q.eq('status', 'submitted')),
      has('budgets.read') ? getOpenProjectsMoney() : Promise.resolve([]),
      count('housing_requests', (q) => q.not('status', 'in', '(refused,completed)')),
      count('housing_requests', (q) => q.eq('status', 'pending_decision')),
      count('password_reset_requests', (q) => q.eq('status', 'pending').not('citizen_id', 'is', null)),
      // تقارير الحضائر المبعوثة: مصاريفها لا تدخل الدفتر حتّى يُصادَق عليها
      has('sites.validate') ? count('site_reports', (q) => q.eq('status', 'submitted')) : Promise.resolve(0),
    ])

  // §12.2: الميزانية المتوقَّعة، المصاريف الحقيقية، مبلغ الالتزامات، الفوارق، التنبيهات
  const budgeted = money.filter((p) => p.hasBudget)
  const sumOf = (pick: (p: (typeof money)[number]) => number) => money.reduce((sum, p) => sum + Math.round(pick(p) * 1000), 0) / 1000
  const budgetTotal = sumOf((p) => p.totals.current)
  const committedTotal = sumOf((p) => p.totals.committed)
  const paidTotal = sumOf((p) => p.totals.paid)
  const overLots = money.reduce((sum, p) => sum + p.totals.overLines, 0)

  const todo: { n: number; label: string; href: string; show: boolean }[] = [
    {
      n: resetRequests,
      label: t.dashboard.resetRequests,
      href: `${base}/citoyens#resets`,
      show: has('citizens.manage'),
    },
    {
      n: reportsToValidate,
      label: t.chantier.toValidate,
      href: `${base}/chantiers`,
      show: has('sites.validate'),
    },
    {
      n: housingToDecide,
      label: t.dashboard.requestsToDecide,
      href: `${base}/demandes?status=pending_decision`,
      show: has('citizens.decide'),
    },
    {
      n: requestsPending,
      label: t.dashboard.requestsPending,
      href: `${base}/achats?status=submitted`,
      show: has('purchases.validate'),
    },
    {
      n: overLots,
      label: t.dashboard.overLots,
      href: `${base}/projets`,
      show: has('budgets.read'),
    },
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

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-5">
        <Stat value={formatNumber(materials)} label={t.dashboard.materials} href={`${base}/materiaux`} />
        <Stat value={formatNumber(categories)} label={t.dashboard.categories} href={`${base}/categories`} />
        <Stat value={formatNumber(suppliers)} label={t.dashboard.suppliers} href={`${base}/fournisseurs`} />
        {has('projects.read') && <Stat value={formatNumber(projectsOpen)} label={t.dashboard.projectsActive} href={`${base}/projets`} tone="gold" />}
        {has('citizens.read') && <Stat value={formatNumber(housingOpen)} label={t.dashboard.housingRequests} href={`${base}/demandes`} tone="gold" />}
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

      {/* ── الميزانية والمصاريف (§12.2 · السيناريو 12) ── */}
      {has('budgets.read') && (
        <Card title={t.dashboard.budgetTitle} hint={t.dashboard.budgetLede} className="mt-6">
          {budgeted.length === 0 ? (
            <Empty>{t.dashboard.noBudget}</Empty>
          ) : (
            <>
              <div className="mb-4 grid gap-3 sm:grid-cols-3">
                <Stat value={formatMoney(budgetTotal, locale)} label={t.dashboard.budgetTotal} />
                <Stat value={formatMoney(committedTotal, locale)} label={t.dashboard.committedTotal} />
                <Stat value={formatMoney(paidTotal, locale)} label={t.dashboard.paidTotal} tone="gold" />
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th className={thCls}>{t.estimates.project}</th>
                      <th className={thCls}>{t.budget.current}</th>
                      <th className={thCls}>{t.budget.committed}</th>
                      <th className={thCls}>{t.budget.paid}</th>
                      <th className={thCls}>{t.dashboard.gap}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {budgeted.map((p) => {
                      // الفارق: الكلفة النهائية المقدَّرة ناقص الميزانية — موجب = تجاوز
                      const gap = Math.round((p.totals.finalEstimate - p.totals.current) * 1000) / 1000
                      return (
                        <tr key={p.id}>
                          <td className={tdCls}>
                            <span className="flex flex-wrap items-center gap-2">
                              <Link href={`${base}/projets/${p.id}/budget`} className="font-semibold text-brand underline-offset-4 hover:underline">
                                {p.name}
                              </Link>
                              <span className="text-xs text-faint">{ltr(p.ref)}</span>
                              <BudgetAlert status={p.totals} t={t} />
                            </span>
                            <span className="mt-1.5 block min-w-40">
                              <BudgetBar status={p.totals} />
                            </span>
                          </td>
                          <td className={`${tdCls} num`}>{formatMoney(p.totals.current, locale)}</td>
                          <td className={`${tdCls} num`}>{formatMoney(p.totals.committed, locale)}</td>
                          <td className={`${tdCls} num`}>{formatMoney(p.totals.paid, locale)}</td>
                          <td className={`${tdCls} num ${gap > 0 ? 'font-bold text-bad' : 'text-muted'}`}>{formatMoney(gap, locale)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Card>
      )}
    </>
  )
}
