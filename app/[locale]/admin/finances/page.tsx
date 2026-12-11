import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Kpi, Tag } from '@/components/EspAdminParts'
import { BudgetAlert, BudgetBar } from '@/components/gestion'
import Icon from '@/components/Icon'
import { Empty, PageHead, Table, type Col } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { btnGhost, btnPrimary, btnSmall } from '@/components/ui'
import { getAdSpaces } from '@/lib/ad-queries'
import { adminNavItems } from '@/lib/admin-nav'
import { doorOf } from '@/lib/admin-doors'
import { requireStaff } from '@/lib/auth'
import { DECK_PRICES } from '@/lib/esp-admin'
import { countActiveStaff, financeKpis, liveAdsBySpace } from '@/lib/esp-admin-queries'
import { formatMoney, formatNumber, formatQuantity, ltr } from '@/lib/format'
import { getOpenProjectsMoney } from '@/lib/gestion'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { espAdmin } from '@/lib/i18n/esp-admin'
import { invoiceTotals } from '@/lib/invoices'
import { fill } from '@/lib/lbina-text'
import { getPackSettings, getPacks } from '@/lib/partner-queries'
import { tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'
import { seesPartnerMoney } from '@/lib/partner-office'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: espAdmin(toLocale((await params).locale)).finance.title }
}

/**
 * «المالية» (النموذج V3، صاحب المشروع، 02/12/2026): باب واحد للفلوس. فوق: الميزانية، الملتزَم به والمصاريف الحقيقية
 * للمشاريع المفتوحة (كانت في لوحة القيادة، §12.2 · السيناريو 12)، ومن تحتها الميزانية مشروع بمشروع. والحركات المالية
 * (المصاريف، الشراءات، كشف الحساب، الفواتير) روابط — كلّ وحدة بصلاحيتها. وفواتير الباقات اللي مازالت للقبض (TTC)
 * لمن يطّلع على الشركاء، كيما النموذج («شنوّة يلزم يتقبض»).
 *
 * «استوديو التصميم» A7 (07/12/2026) — «المالية والباقات»: فوق بطاقات المؤشّرات (فواتير للقبض · مصاريف الورشات ·
 * مداخيل الشهر · الإشهار الشغّال)؛ ثمّ الباكات ومساحات البانيير في جدول واحد بأسوامها من القاعدة (نفسها في /packs وفي
 * العرض التجاري، والعمود «في العرض المطبوع» يقارن بأسوام /presentations)، وسطر الفريق والصلاحيات. التعديل في صفحتو.
 */
export default async function FinancesPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const f = espAdmin(locale).finance
  const session = await requireStaff(locale)
  const has = (p: string) => session.permissions.has(p)
  const base = `/${locale}/admin`
  const today = tunisToday()
  // the partners' money (pack invoices, packs, ad spaces): not the sales agent's (lib/partner-office.ts, 11/12/2026)
  const partners = seesPartnerMoney(session.permissions)

  const [items, money, dueRows, kpis, packs, settings, spaces, live, staff] = await Promise.all([
    adminNavItems(session, t, base),
    has('budgets.read') ? getOpenProjectsMoney() : Promise.resolve([]),
    // فواتير الباقات المبعوثة وما تخلّصتش: نفس حساب صفحة الفواتير (invoiceTotals)
    partners
      ? sb().from('pack_invoices').select('status, amount_ht, amount_vat, amount_ttc').eq('status', 'issued').limit(5000).then((r) => r.data ?? [])
      : Promise.resolve(null),
    financeKpis({ partners, budgets: has('budgets.read') }, today),
    partners ? getPacks(false) : Promise.resolve([]),
    partners ? getPackSettings() : Promise.resolve(null),
    partners ? getAdSpaces(false) : Promise.resolve([]),
    partners ? liveAdsBySpace(today) : Promise.resolve(new Map<string, number>()),
    has('users.manage') ? countActiveStaff() : Promise.resolve(null),
  ])
  const invoicesDue =
    dueRows === null
      ? null
      : invoiceTotals((dueRows as { amount_ht: unknown; amount_vat: unknown; amount_ttc: unknown }[]).map((r) => ({ status: 'issued' as const, amount_ht: Number(r.amount_ht), amount_vat: Number(r.amount_vat), amount_ttc: Number(r.amount_ttc) }))).due
  const moves = items.filter((i) => doorOf(i.href) === 'finance')
  // ما عندو حتّى صفحة مالية: يرجع لـ«اليوم»
  // nothing of money here: the sales agent has only the packs in this door, and they open from the partners (11/12/2026)
  if (!has('budgets.read') && invoicesDue === null && moves.every((m) => m.href === `${base}/packs`)) redirect(base)

  const budgeted = money.filter((p) => p.hasBudget)
  const sumOf = (pick: (p: (typeof money)[number]) => number) => money.reduce((sum, p) => sum + Math.round(pick(p) * 1000), 0) / 1000
  const budgetTotal = sumOf((p) => p.totals.current)
  const committedTotal = sumOf((p) => p.totals.committed)
  const paidTotal = sumOf((p) => p.totals.paid)

  // المبلغ وحروفو تحتو — نفس الدالّة في الجدول
  const amount = (v: number, cls = '') => (
    <>
      <span className={`num ${cls}`}>{formatMoney(v, locale)}</span>
      <AmountWords amount={v} locale={locale} />
    </>
  )
  const rate = settings?.annual_discount_rate ?? 0

  // ── الجدول الواحد: الباكات، مساحات البانيير، والفريق ──
  type Row = { key: string; item: React.ReactNode; price: React.ReactNode; state: React.ReactNode; deck: React.ReactNode; action: React.ReactNode }
  const [deckA, deckB] = f.deckDiff.split('{price}')
  const none = <span className="text-faint">{f.deckNone}</span>
  const rows: Row[] = [
    ...packs.map((p) => {
      const deck = DECK_PRICES[p.code]
      return {
        key: `pack-${p.code}`,
        item: <strong className="font-display font-semibold text-ink">{fill(f.packRow, { name: nameOf(locale, p) })}</strong>,
        price: p.price_on_request ? (
          <span className="text-sm font-semibold text-ink">{f.onRequest}</span>
        ) : p.is_free ? (
          <span className="text-sm font-semibold text-ink">{f.free}</span>
        ) : (
          <div>
            {amount(p.monthly_price, 'font-bold text-ink')} <span className="text-xs text-muted">{f.perMonth}</span>
            {p.sells_annual && rate > 0 && <span className="mt-1 block text-xs font-semibold text-ok">{fill(f.perYearRule, { rate: formatQuantity(rate) })}</span>}
          </div>
        ),
        state: (
          <span className="flex flex-wrap gap-1">
            <Tag tone={p.is_active ? 'ok' : 'gray'}>{p.is_active ? f.active : f.inactive}</Tag>
            {p.has_banner && <Tag tone="gold">{f.withBanner}</Tag>}
          </span>
        ),
        deck:
          deck === undefined ? (
            none
          ) : deck === p.monthly_price ? (
            <Tag tone="ok">{f.deckSame}</Tag>
          ) : (
            <span className="text-sm font-semibold text-bad">
              {deckA}
              {amount(deck)}
              {deckB}
            </span>
          ),
        action: (
          <Link href={`${base}/packs`} className={`${btnGhost} ${btnSmall}`}>
            {f.editPrices}
          </Link>
        ),
      }
    }),
    ...spaces.map((s) => {
      const n = live.get(s.code) ?? 0
      return {
        key: `ad-${s.code}`,
        item: <strong className="font-display font-semibold text-ink">{fill(f.adRow, { name: nameOf(locale, s) })}</strong>,
        price:
          s.monthly_price > 0 ? (
            <div>
              {amount(s.monthly_price, 'font-bold text-ink')} <span className="text-xs text-muted">{f.perMonth}</span>
            </div>
          ) : (
            <span className="text-sm font-semibold text-ink">{f.contactUs}</span>
          ),
        state: (
          <span className="flex flex-wrap gap-1">
            <Tag tone={s.is_active ? 'ok' : 'gray'}>{s.is_active ? f.active : f.inactive}</Tag>
            {n > 0 && <Tag tone="gold">{fill(f.adsActive, { n: formatNumber(n) })}</Tag>}
          </span>
        ),
        deck: none,
        action: (
          <Link href={`${base}/publicite`} className={`${btnPrimary} ${btnSmall}`}>
            {f.manageAds}
          </Link>
        ),
      }
    }),
    ...(staff !== null
      ? [
          {
            key: 'team',
            item: <strong className="font-display font-semibold text-ink">{f.teamRow}</strong>,
            price: none,
            state: <Tag tone="gray">{fill(f.teamUsers, { n: formatNumber(staff) })}</Tag>,
            deck: none,
            action: (
              <Link href={`${base}/utilisateurs#roles-matrix`} className={`${btnGhost} ${btnSmall}`}>
                {f.editRoles}
              </Link>
            ),
          },
        ]
      : []),
  ]

  const showKpis = invoicesDue !== null || kpis.monthExpenses !== null || kpis.monthRevenue !== null || kpis.ads !== null

  // compact (owner 08/12/2026): the budget table, one row per project; the row opens the project's budget
  const budgetCols: Col[] = [
    { key: 'project', label: t.estimates.project, phone: 'title' },
    { key: 'current', label: t.budget.current, num: true, phone: 'meta' },
    { key: 'committed', label: t.budget.committed, num: true, phone: 'hide' },
    { key: 'paid', label: t.budget.paid, num: true, phone: 'hide' },
    { key: 'gap', label: t.dashboard.gap, num: true, phone: 'meta' },
  ]

  return (
    <>
      {/* compact (owner 08/12/2026, «admin compact»): no lede; the numbers in ONE strip; the projects' budget in its own box;
          the packs & banners table and the links each folded behind one line with their count */}
      <PageHead title={f.title} />

      {/* ── A7: بطاقات المؤشّرات — كلّ وحدة بصلاحيتها؛ ومجاميع الميزانية في نفس الشريط ── */}
      {(showKpis || has('budgets.read')) && (
        <div className="aa-strip" role="group" aria-label={f.title}>
          {showKpis && (
            <div id="finance-kpis" className="aa-group">
              {invoicesDue !== null && (
                <Kpi
                  id="kpi-invoices"
                  label={f.kpiInvoices}
                  value={formatMoney(invoicesDue, locale)}
                  sub={<AmountWords amount={invoicesDue} locale={locale} />}
                  href={`${base}/factures?statut=issued`}
                  badge={{ tone: (dueRows ?? []).length > 0 ? 'warn' : 'gray', text: fill(f.kpiInvoicesCount, { n: formatNumber((dueRows ?? []).length) }) }}
                />
              )}
              {kpis.monthExpenses !== null && (
                <Kpi
                  id="kpi-expenses"
                  label={f.kpiExpenses}
                  value={formatMoney(kpis.monthExpenses, locale)}
                  sub={
                    <>
                      <AmountWords amount={kpis.monthExpenses} locale={locale} />
                      <span className="sr-only">{f.kpiExpensesHint}</span>
                    </>
                  }
                />
              )}
              {kpis.monthRevenue !== null && (
                <Kpi
                  id="kpi-revenue"
                  label={f.kpiRevenue}
                  value={formatMoney(kpis.monthRevenue, locale)}
                  sub={
                    <>
                      <AmountWords amount={kpis.monthRevenue} locale={locale} />
                      <span className="sr-only">{f.kpiRevenueHint}</span>
                    </>
                  }
                  href={`${base}/factures?statut=paid`}
                />
              )}
              {kpis.ads !== null && (
                <Kpi
                  id="kpi-ads"
                  label={f.kpiAds}
                  value={ltr(`${formatNumber(kpis.ads.active)} / ${formatNumber(kpis.ads.total)}`)}
                  sub={<span className="sr-only">{f.kpiAdsHint}</span>}
                  href={`${base}/publicite`}
                  badge={kpis.ads.test > 0 ? { tone: 'gold', text: fill(f.kpiAdsTest, { n: formatNumber(kpis.ads.test) }) } : undefined}
                />
              )}
            </div>
          )}
          {/* ── الميزانية: المجاميع (كانت في لوحة القيادة) ── */}
          {has('budgets.read') && (
            <div id="finance-metrics" className="aa-group">
              <Kpi id="kpi-budget" value={formatMoney(budgetTotal, locale)} sub={<AmountWords amount={budgetTotal} locale={locale} />} label={t.dashboard.budgetTotal} />
              <Kpi id="kpi-committed" value={formatMoney(committedTotal, locale)} sub={<AmountWords amount={committedTotal} locale={locale} />} label={t.dashboard.committedTotal} />
              <Kpi id="kpi-paid" value={formatMoney(paidTotal, locale)} sub={<AmountWords amount={paidTotal} locale={locale} />} label={t.dashboard.paidTotal} />
            </div>
          )}
        </div>
      )}

      {/* ── الميزانية مشروع بمشروع: القائمة تتسحب في صندوقها ── */}
      {has('budgets.read') && (
        <section id="finance-budget" aria-label={t.dashboard.budgetTitle}>
          <h2 className="aa-h2">
            {t.dashboard.budgetTitle} <span className="num text-muted">({formatNumber(budgeted.length)})</span>
          </h2>
          {budgeted.length === 0 ? (
            <Empty ai="calculator" title={t.dashboard.noBudget} />
          ) : (
            <Fit className="ak-fit--card ak-fit--duo" label={t.dashboard.budgetTitle}>
              <Table
                dense
                caption={t.dashboard.budgetTitle}
                cols={budgetCols}
                rows={budgeted.map((p) => {
                  // الفارق: الكلفة النهائية المقدَّرة ناقص الميزانية — موجب = تجاوز
                  const gap = Math.round((p.totals.finalEstimate - p.totals.current) * 1000) / 1000
                  return {
                    key: p.id,
                    href: `${base}/projets/${p.id}/budget`,
                    tone: p.totals.alert === 'over' ? ('bad' as const) : undefined,
                    cells: {
                      project: (
                        <span className="grid gap-1">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <b className="font-semibold">{p.name}</b>
                            <span className="num text-xs font-normal text-faint">{ltr(p.ref)}</span>
                            <BudgetAlert status={p.totals} t={t} />
                          </span>
                          <span className="block min-w-28">
                            <BudgetBar status={p.totals} />
                          </span>
                        </span>
                      ),
                      current: (
                        <>
                          {formatMoney(p.totals.current, locale)}
                          <AmountWords amount={p.totals.current} locale={locale} />
                        </>
                      ),
                      committed: (
                        <>
                          {formatMoney(p.totals.committed, locale)}
                          <AmountWords amount={p.totals.committed} locale={locale} />
                        </>
                      ),
                      paid: (
                        <>
                          {formatMoney(p.totals.paid, locale)}
                          <AmountWords amount={p.totals.paid} locale={locale} />
                        </>
                      ),
                      gap: (
                        <span className={gap > 0 ? 'font-bold text-bad' : 'text-muted'}>
                          {formatMoney(gap, locale)}
                          <AmountWords amount={gap} locale={locale} />
                        </span>
                      ),
                    },
                  }
                })}
              />
            </Fit>
          )}
        </section>
      )}

      <div className="ak-folds aa-folds">
        {/* ── A7: الباكات ومساحات البانيير والفريق — جدول واحد (بطاقات على الهاتف)، مطويّ بعدده ── */}
        {rows.length > 0 && (
          <details className="ak-fold">
            <summary>
              {f.tableTitle} (<span className="num">{formatNumber(rows.length)}</span>)
            </summary>
            <div>
              <p className="mb-2 text-xs leading-5 text-muted">{f.tableHint}</p>
              <ul id="finance-table-cards" className="grid gap-2 @3xl:hidden">
                {rows.map((r) => (
                  <li key={r.key} data-row={r.key} className="grid gap-1.5 rounded-[14px] border border-line bg-white p-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      {r.item}
                      {r.state}
                    </div>
                    {r.price}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-muted">
                        {f.colDeck}: {r.deck}
                      </span>
                      {r.action}
                    </div>
                  </li>
                ))}
              </ul>
              <div className="hidden @3xl:block">
                <table id="finance-table" className="w-full">
                  <thead>
                    <tr>
                      <th className="ui-th">{f.colItem}</th>
                      <th className="ui-th">{f.colPrice}</th>
                      <th className="ui-th">{f.colState}</th>
                      <th className="ui-th">{f.colDeck}</th>
                      <th className="ui-th">{f.colAction}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.key} data-row={r.key}>
                        <td className="ui-td">{r.item}</td>
                        <td className="ui-td">{r.price}</td>
                        <td className="ui-td">{r.state}</td>
                        <td className="ui-td">{r.deck}</td>
                        <td className="ui-td">{r.action}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </details>
        )}

        {moves.length > 0 && (
          <details className="ak-fold">
            <summary>
              {f.moves} (<span className="num">{formatNumber(moves.length)}</span>)
            </summary>
            <div>
              <ul id="finance-moves" className="grid gap-1.5 @lg:grid-cols-2 @4xl:grid-cols-3">
                {moves.map((m) => (
                  <li key={m.href}>
                    <Link href={m.href} className="flex min-h-10 items-center justify-between gap-3 rounded-[14px] border-[1.5px] border-line bg-white px-3 py-1.5 font-display text-sm font-medium text-ink transition hover:border-ink hover:bg-[#fbf5e4]">
                      <span className="flex min-w-0 items-center gap-2.5">
                        {m.icon && <Icon name={m.icon} className="size-5 shrink-0" />}
                        <span className="min-w-0">{m.label}</span>
                      </span>
                      {m.badge ? <span className="num shrink-0 rounded-full bg-gold-light px-2 text-xs font-bold text-brand-deep">{m.badge}</span> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </details>
        )}
      </div>
    </>
  )
}
