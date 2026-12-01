import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { BudgetAlert, BudgetBar } from '@/components/gestion'
import Icon, { type IconName } from '@/components/Icon'
import { Card, Empty, PageHeader, Stat, tdCls } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { OPEN_PROJECT_STATUSES } from '@/lib/estimate-rules'
import { formatMoney, formatNumber, ltr } from '@/lib/format'
import { getOpenProjectsMoney } from '@/lib/gestion'
import { getDict, toLocale } from '@/lib/i18n'
import { countNewAdRequests } from '@/lib/ad-queries'
import { countArticlesToDecide } from '@/lib/choice-queries'
import { countModelProposals } from '@/lib/model-queries'
import { countPackFollowup } from '@/lib/partner-queries'
import { PIPELINE_STAGES } from '@/lib/pipeline'
import { countByStage } from '@/lib/pipeline-queries'
import { countNewProApplications } from '@/lib/pro-queries'
import { countReportsToValidate } from '@/lib/site-queries'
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
 * لوحة القيادة. المرحلة 3 (21/11/2026: «تجربة توصّلهم للنتيجة»): فوق «شنوّة لازم تعمل توّا» — كلّ ما
 * يستنّى الفريق، بإيكونته ورقمه ورابطه — ثمّ الحرفاء مرحلة بمرحلة، ثمّ الأرقام والميزانيات.
 * أوّلاً: الكاتالوج والأسعار والمزوّدون.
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

  // السرعة (25/11/2026): الأرقام الكلّ في رحلة وحدة؛ أرقام الحرفاء والشركاء هي نفسها متاع القائمة (تتحسب مرّة)
  const [materials, categories, suppliers, suppliersPending, pricesPending, materialsPending, withoutReference, projectsOpen, estimatesPending, requestsPending, money, housingOpen, housingToDecide, resetRequests, reportsToValidate, stages, packFollowup, proApplications, adRequests, articlesToDecide, modelProposals] =
    await Promise.all([
      count('materials', (q) => q.eq('status', 'validated')),
      count('material_categories', (q) => q.eq('is_active', true)),
      count('suppliers', (q) => q.eq('status', 'active')),
      count('suppliers', (q) => q.eq('status', 'pending')),
      count('material_prices', (q) => q.eq('status', 'pending').eq('price_type', 'fournisseur')),
      count('materials', (q) => q.eq('status', 'pending')),
      count('material_overview', (q) => q.eq('status', 'validated').is('reference_amount', null)),
      count('projects', (q) => q.in('status', [...OPEN_PROJECT_STATUSES])),
      count('estimate_versions', (q) => q.eq('status', 'pending_validation')),
      count('purchase_requests', (q) => q.eq('status', 'submitted')),
      has('budgets.read') ? getOpenProjectsMoney() : Promise.resolve([]),
      count('housing_requests', (q) => q.not('status', 'in', '(refused,completed)')),
      count('housing_requests', (q) => q.eq('status', 'pending_decision')),
      count('password_reset_requests', (q) => q.eq('status', 'pending').not('citizen_id', 'is', null)),
      // تقارير الحضائر المبعوثة: مصاريفها لا تدخل الدفتر حتّى يُصادَق عليها
      has('sites.validate') ? countReportsToValidate(session.userId) : Promise.resolve(0),
      // الحرفاء والشركاء: نفس الأرقام اللي على القائمة
      has('citizens.read') ? countByStage() : Promise.resolve(null),
      has('suppliers.read') ? countPackFollowup() : Promise.resolve(0),
      has('suppliers.read') ? countNewProApplications() : Promise.resolve(0),
      has('suppliers.read') ? countNewAdRequests() : Promise.resolve(0),
      has('suppliers.content') ? countArticlesToDecide() : Promise.resolve(0),
      has('citizens.models') ? countModelProposals() : Promise.resolve(0),
    ])

  // §12.2: الميزانية المتوقَّعة، المصاريف الحقيقية، مبلغ الالتزامات، الفوارق، التنبيهات
  const budgeted = money.filter((p) => p.hasBudget)
  const sumOf = (pick: (p: (typeof money)[number]) => number) => money.reduce((sum, p) => sum + Math.round(pick(p) * 1000), 0) / 1000
  const budgetTotal = sumOf((p) => p.totals.current)
  const committedTotal = sumOf((p) => p.totals.committed)
  const paidTotal = sumOf((p) => p.totals.paid)
  const overLots = money.reduce((sum, p) => sum + p.totals.overLines, 0)

  const todoAll: { n: number; label: string; href: string; show: boolean; icon?: IconName }[] = [
    // الحرفاء أوّلاً: مطلب جديد، جواب على عرض
    { n: stages?.new ?? 0, label: t.dashboard.todoNew, href: `${base}/suivi#stage-new`, show: !!stages, icon: 'file' },
    { n: stages?.accepted ?? 0, label: t.dashboard.todoAccepted, href: `${base}/reponses?f=accepted`, show: !!stages, icon: 'chat' },
    { n: stages?.remarks ?? 0, label: t.dashboard.todoRemarks, href: `${base}/reponses?f=declined`, show: !!stages, icon: 'chat' },
    // الشركاء
    { n: packFollowup, label: t.dashboard.todoPacks, href: `${base}/abonnements`, show: has('suppliers.read'), icon: 'star' },
    { n: proApplications, label: t.dashboard.todoPros, href: `${base}/candidatures`, show: has('suppliers.read'), icon: 'helmet' },
    { n: adRequests, label: t.dashboard.todoAds, href: `${base}/publicite`, show: has('suppliers.read'), icon: 'megaphone' },
    { n: articlesToDecide, label: t.dashboard.todoArticles, href: `${base}/choix`, show: has('suppliers.content'), icon: 'choices' },
    { n: modelProposals, label: t.dashboard.todoModels, href: `${base}/modeles`, show: has('citizens.models'), icon: 'home' },
    {
      n: resetRequests,
      label: t.dashboard.resetRequests,
      icon: 'user',
      href: `${base}/citoyens#resets`,
      show: has('citizens.access'),
    },
    {
      n: reportsToValidate,
      label: t.chantier.toValidate,
      icon: 'helmet',
      href: `${base}/chantiers`,
      show: has('sites.validate'),
    },
    {
      n: housingToDecide,
      label: t.dashboard.requestsToDecide,
      icon: 'file',
      href: `${base}/demandes?status=pending_decision`,
      show: has('citizens.decide'),
    },
    {
      n: requestsPending,
      label: t.dashboard.requestsPending,
      icon: 'basket',
      href: `${base}/achats?status=submitted`,
      show: has('purchases.validate'),
    },
    {
      n: overLots,
      label: t.dashboard.overLots,
      icon: 'coins',
      href: `${base}/projets`,
      show: has('budgets.read'),
    },
    {
      n: estimatesPending,
      label: t.dashboard.estimatesPending,
      icon: 'calc',
      href: `${base}/devis?status=pending_validation`,
      show: has('estimates.validate'),
    },
    { n: pricesPending, label: t.dashboard.pricesPending, href: `${base}/prix`, show: has('prices.validate'), icon: 'coins' },
    {
      n: suppliersPending,
      label: t.dashboard.suppliersPending,
      icon: 'store',
      href: `${base}/fournisseurs?status=pending`,
      show: has('suppliers.approve'),
    },
    {
      n: materialsPending,
      label: t.dashboard.materialsPending,
      icon: 'box',
      href: `${base}/materiaux?status=pending`,
      show: has('catalog.validate'),
    },
    {
      n: withoutReference,
      label: t.dashboard.withoutReference,
      icon: 'tag',
      href: `${base}/materiaux?ref=none`,
      show: has('prices.read'),
    },
  ]
  const todo = todoAll.filter((x) => x.show && x.n > 0)

  return (
    <>
      <PageHeader title={t.dashboard.title} lede={t.dashboard.lede} />

      {/* ── شنوّة لازم تعمل توّا: النتيجة فوق. الشكل (التصوّر الثاني، 01/12/2026): البطاقة الداكنة متاع «شنوّة يستنّى
          قرار اليوم؟» في النموذج V2 — `.dash-today` في app/globals.css ── */}
      <Card title={t.dashboard.todo} className="dash-today mb-6 border-gold-light/60">
        {todo.length === 0 ? (
          <p className="text-sm text-muted">{t.dashboard.nothingTodo}</p>
        ) : (
          <ul id="dashboard-todo" className="grid gap-2 md:grid-cols-2">
            {todo.map((x) => (
              <li key={x.href}>
                <Link href={x.href} className="flex items-center justify-between gap-3 rounded-lg border border-line px-4 py-3 transition hover:border-brand">
                  <span className="flex min-w-0 items-center gap-2.5 text-sm font-medium">
                    <Icon name={x.icon ?? 'info'} className="size-5 text-brand" />
                    {x.label}
                  </span>
                  <span className="num display text-xl font-extrabold text-gold">{formatNumber(x.n)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* ── الحرفاء مرحلة بمرحلة ── */}
      {stages && (
        <Card title={t.nav.pipeline} className="mb-6">
          <ol id="dashboard-pipeline" className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
            {PIPELINE_STAGES.map((s) => (
              <li key={s}>
                <Link href={`${base}/suivi#stage-${s}`} className="flex h-full flex-col rounded-lg border border-line px-3 py-2 transition hover:border-brand">
                  <span className="text-xs text-muted">{t.pipeline.stages[s]}</span>
                  <span className="num display text-xl font-extrabold text-brand">{formatNumber(stages[s])}</span>
                </Link>
              </li>
            ))}
          </ol>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-5">
        <Stat value={formatNumber(materials)} label={t.dashboard.materials} href={`${base}/materiaux`} />
        <Stat value={formatNumber(categories)} label={t.dashboard.categories} href={`${base}/categories`} />
        <Stat value={formatNumber(suppliers)} label={t.dashboard.suppliers} href={`${base}/fournisseurs`} />
        {has('projects.read') && <Stat value={formatNumber(projectsOpen)} label={t.dashboard.projectsActive} href={`${base}/projets`} tone="gold" />}
        {has('citizens.read') && <Stat value={formatNumber(housingOpen)} label={t.dashboard.housingRequests} href={`${base}/demandes`} tone="gold" />}
      </div>

      {/* ── الميزانية والمصاريف (§12.2 · السيناريو 12) ── */}
      {has('budgets.read') && (
        <Card title={t.dashboard.budgetTitle} hint={t.dashboard.budgetLede} className="mt-6">
          {budgeted.length === 0 ? (
            <Empty>{t.dashboard.noBudget}</Empty>
          ) : (
            <>
              <div className="mb-4 grid gap-3 @2xl:grid-cols-3">
                <Stat value={formatMoney(budgetTotal, locale)} sub={<AmountWords amount={budgetTotal} locale={locale} />} label={t.dashboard.budgetTotal} />
                <Stat value={formatMoney(committedTotal, locale)} sub={<AmountWords amount={committedTotal} locale={locale} />} label={t.dashboard.committedTotal} />
                <Stat value={formatMoney(paidTotal, locale)} sub={<AmountWords amount={paidTotal} locale={locale} />} label={t.dashboard.paidTotal} tone="gold" />
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th className="ui-th">{t.estimates.project}</th>
                      <th className="ui-th">{t.budget.current}</th>
                      <th className="ui-th">{t.budget.committed}</th>
                      <th className="ui-th">{t.budget.paid}</th>
                      <th className="ui-th">{t.dashboard.gap}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {budgeted.map((p) => {
                      // الفارق: الكلفة النهائية المقدَّرة ناقص الميزانية — موجب = تجاوز
                      const gap = Math.round((p.totals.finalEstimate - p.totals.current) * 1000) / 1000
                      return (
                        <tr key={p.id}>
                          <td className="ui-td">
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
                          <td className={`${tdCls} num`}>{formatMoney(p.totals.current, locale)}
                          <AmountWords amount={p.totals.current} locale={locale} /></td>
                          <td className={`${tdCls} num`}>{formatMoney(p.totals.committed, locale)}
                          <AmountWords amount={p.totals.committed} locale={locale} /></td>
                          <td className={`${tdCls} num`}>{formatMoney(p.totals.paid, locale)}
                          <AmountWords amount={p.totals.paid} locale={locale} /></td>
                          <td className={`${tdCls} num ${gap > 0 ? 'font-bold text-bad' : 'text-muted'}`}>{formatMoney(gap, locale)}
                          <AmountWords amount={gap} locale={locale} /></td>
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
