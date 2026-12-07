import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { BudgetAlert, BudgetBar } from '@/components/gestion'
import Icon from '@/components/Icon'
import { Card, Empty, Stat, tdCls } from '@/components/ui'
import { adminNavItems } from '@/lib/admin-nav'
import { doorOf } from '@/lib/admin-doors'
import { requireStaff } from '@/lib/auth'
import { formatMoney, ltr } from '@/lib/format'
import { getOpenProjectsMoney } from '@/lib/gestion'
import { getDict, toLocale } from '@/lib/i18n'
import { invoiceTotals } from '@/lib/invoices'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).admin3.doors.finance }
}

/**
 * «المالية» (النموذج V3، صاحب المشروع، 02/12/2026): باب واحد للفلوس. فوق: الميزانية، الملتزَم به والمصاريف الحقيقية
 * للمشاريع المفتوحة (كانت في لوحة القيادة، §12.2 · السيناريو 12)، ومن تحتها الميزانية مشروع بمشروع. والحركات المالية
 * (المصاريف، الشراءات، كشف الحساب، الفواتير) روابط — كلّ وحدة بصلاحيتها. وفواتير الباقات اللي مازالت للقبض (TTC)
 * لمن يطّلع على الشركاء، كيما النموذج («شنوّة يلزم يتقبض»).
 */
export default async function FinancesPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const session = await requireStaff(locale)
  const has = (p: string) => session.permissions.has(p)
  const base = `/${locale}/admin`

  const [items, money, dueRows] = await Promise.all([
    adminNavItems(session, t, base),
    has('budgets.read') ? getOpenProjectsMoney() : Promise.resolve([]),
    // فواتير الباقات المبعوثة وما تخلّصتش: نفس حساب صفحة الفواتير (invoiceTotals)
    has('suppliers.read')
      ? sb().from('pack_invoices').select('status, amount_ht, amount_vat, amount_ttc').eq('status', 'issued').limit(5000).then((r) => r.data ?? [])
      : Promise.resolve(null),
  ])
  const invoicesDue =
    dueRows === null
      ? null
      : invoiceTotals((dueRows as { amount_ht: unknown; amount_vat: unknown; amount_ttc: unknown }[]).map((r) => ({ status: 'issued' as const, amount_ht: Number(r.amount_ht), amount_vat: Number(r.amount_vat), amount_ttc: Number(r.amount_ttc) }))).due
  const moves = items.filter((i) => doorOf(i.href) === 'finance')
  // ما عندو حتّى صفحة مالية: يرجع لـ«اليوم»
  if (moves.length === 0 && !has('budgets.read') && invoicesDue === null) redirect(base)

  const budgeted = money.filter((p) => p.hasBudget)
  const sumOf = (pick: (p: (typeof money)[number]) => number) => money.reduce((sum, p) => sum + Math.round(pick(p) * 1000), 0) / 1000
  const budgetTotal = sumOf((p) => p.totals.current)
  const committedTotal = sumOf((p) => p.totals.committed)
  const paidTotal = sumOf((p) => p.totals.paid)

  return (
    <>
      <header className="mb-5">
        <h1 className="display text-3xl font-extrabold text-ink sm:text-4xl">{t.admin3.doors.finance}</h1>
        <p className="mt-2 max-w-[72ch] text-muted">{t.admin3.finance.lede}</p>
      </header>

      {(has('budgets.read') || invoicesDue !== null) && (
        <div id="finance-metrics" className="mb-5 grid gap-3 @2xl:grid-cols-2 @5xl:grid-cols-4">
          {has('budgets.read') && (
            <>
              <Stat value={formatMoney(budgetTotal, locale)} sub={<AmountWords amount={budgetTotal} locale={locale} />} label={t.dashboard.budgetTotal} />
              <Stat value={formatMoney(committedTotal, locale)} sub={<AmountWords amount={committedTotal} locale={locale} />} label={t.dashboard.committedTotal} tone="gold" />
              <Stat value={formatMoney(paidTotal, locale)} sub={<AmountWords amount={paidTotal} locale={locale} />} label={t.dashboard.paidTotal} />
            </>
          )}
          {invoicesDue !== null && (
            <Stat
              value={formatMoney(invoicesDue, locale)}
              sub={<AmountWords amount={invoicesDue} locale={locale} />}
              label={`${t.admin3.finance.invoicesDue} · ${t.admin3.finance.invoicesDueHint}`}
              href={`${base}/factures?statut=issued`}
              tone="gold"
            />
          )}
        </div>
      )}

      {moves.length > 0 && (
        <Card title={t.admin3.finance.moves} className="mb-5">
          <ul id="finance-moves" className="grid gap-2 @lg:grid-cols-2">
            {moves.map((m) => (
              <li key={m.href}>
                <Link href={m.href} className="flex min-h-12 items-center justify-between gap-3 rounded-[16px] border-[1.5px] border-line bg-white px-3.5 py-2 font-display font-medium text-ink transition hover:border-ink hover:bg-[#fbf5e4]">
                  <span className="flex min-w-0 items-center gap-2.5">
                    {m.icon && <Icon name={m.icon} className="size-5 shrink-0" />}
                    <span className="min-w-0">{m.label}</span>
                  </span>
                  {m.badge ? <span className="num shrink-0 rounded-full bg-gold-light px-2 text-xs font-bold text-brand-deep">{m.badge}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* ── الميزانية مشروع بمشروع (كانت في لوحة القيادة) ── */}
      {has('budgets.read') && (
        <Card title={t.dashboard.budgetTitle} hint={t.dashboard.budgetLede}>
          {budgeted.length === 0 ? (
            <Empty>{t.dashboard.noBudget}</Empty>
          ) : (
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
                        <td className={`${tdCls} num`}>
                          {formatMoney(p.totals.current, locale)}
                          <AmountWords amount={p.totals.current} locale={locale} />
                        </td>
                        <td className={`${tdCls} num`}>
                          {formatMoney(p.totals.committed, locale)}
                          <AmountWords amount={p.totals.committed} locale={locale} />
                        </td>
                        <td className={`${tdCls} num`}>
                          {formatMoney(p.totals.paid, locale)}
                          <AmountWords amount={p.totals.paid} locale={locale} />
                        </td>
                        <td className={`${tdCls} num ${gap > 0 ? 'font-bold text-bad' : 'text-muted'}`}>
                          {formatMoney(gap, locale)}
                          <AmountWords amount={gap} locale={locale} />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </>
  )
}
