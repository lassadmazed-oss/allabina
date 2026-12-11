import AmountWords from '@/components/AmountWords'
import { notFound } from 'next/navigation'
import ExpenseForm from '@/components/ExpenseForm'
import { BudgetTable, type BudgetTableRow } from '@/components/gestion'
import { AdvancesCard } from '@/components/SiteDay'
import { Notice, PageHead } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { Banner, Card, Empty, Field, Pill, btnDanger, btnPrimary, btnSmall, inputCls, tdCls } from '@/components/ui'
import { adoptBudgetAction, cancelExpenseAction, reviseBudgetAction } from '@/lib/actions/expenses'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { budgetTotals, taxTotals } from '@/lib/budget'
import { getLots } from '@/lib/estimates'
import { formatDate, formatMoney, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getBudgetRows, getExpenseAmounts } from '@/lib/gestion'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getAdvanceRequests, getAdvances, getFloats } from '@/lib/site-day-queries'
import { getMembers } from '@/lib/site-queries'
import { tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'
import '@/styles/v4/admin-fit.css'
import KeepFold from '@/components/admin/kit/KeepFold'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).budget.title }
}

type Version = { id: string; ref: string; title: string; version_no: number; total: number | null; tax_mode: string }
type Revision = {
  id: number
  previous_amount: number
  new_amount: number
  reason: string
  created_at: string
  author: { full_name: string } | null
  project_budgets: { work_category_id: string | null } | null
}
type Expense = {
  id: string
  ref: string
  work_category_id: string | null
  kind: string
  label: string
  amount: number
  expense_date: string
  payee: string | null
  payment_id: string | null
  cancelled_at: string | null
  cancel_reason: string | null
}

/**
 * ميزانية المشروع ومصاريفه (§7.3 · السيناريوهات 11 و12).
 * الأرقام من نظرة واحدة في القاعدة (project_budget_overview) وتعريفاتها في lib/budget.ts.
 * Compact (owner 08/12, admin part A): the state first (over-budget line, adopt, the budget by lot); the rest folds behind
 * one line with its count: expenses (with their total, the list scrolls in its own box), the tax table, revise, the
 * revisions, the floats (open when a request waits).
 */
export default async function ProjectBudgetPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  // السرعة (11/12/2026، Agent 1): كلّهم بالمعرّف برك — يبداو مع الجلسة. ما يتستعمل منهم شيء قبل `requireStaff` و`isUuid`،
  // بنفس الترتيب؛ والرقم الغالط ما يقرا شيء
  const valid = isUuid(id)
  // السرعة (25/11/2026): كلّ شيء مع بعضو؛ مبالغ المصاريف تبدا كيف توصل المصاريف — كانت ثلاث رحلات متتابعة
  const expensesRead = valid
    ? Promise.resolve(
        sb()
          .from('actual_expenses')
          .select('id, ref, work_category_id, kind, label, amount, expense_date, payee, payment_id, cancelled_at, cancel_reason')
          .eq('project_id', id)
          .order('expense_date', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(200)
      )
    : null
  const dataRead = started(
    valid
      ? Promise.all([
          sb().from('projects').select('id, ref, name, status').eq('id', id).maybeSingle(),
          getLots(),
          getBudgetRows(id),
          sb()
            .from('estimate_version_overview')
            .select('id, ref, title, version_no, total, tax_mode')
            .eq('project_id', id)
            .eq('status', 'validated')
            .order('decided_at', { ascending: false }),
          sb()
            .from('project_budget_revisions')
            .select('id, previous_amount, new_amount, reason, created_at, author:users!project_budget_revisions_created_by_fkey(full_name), project_budgets!inner(project_id, work_category_id)')
            .eq('project_budgets.project_id', id)
            .order('created_at', { ascending: false })
            .limit(50),
          expensesRead!,
          expensesRead!.then(({ data }) => getExpenseAmounts(((data ?? []) as Expense[]).map((e) => e.id))),
          // العهدة (24/11/2026): ما سُلّم لمن يسيّر الحضيرة وما صرفه منه
          getAdvances(id),
          getFloats(id),
          getAdvanceRequests(id),
          getMembers(id),
        ])
      : Promise.resolve(null),
  )
  const session = await requireStaff(locale, 'budgets.read')
  const has = (p: string) => session.permissions.has(p)
  if (!valid) notFound()
  const here = `/${locale}/admin/projets/${id}/budget`

  const [{ data: project }, lots, rows, { data: versionData }, { data: revisionData }, { data: expenseData }, amounts, advances, floats, advanceRequests, team] = (await dataRead)!
  if (!project) notFound()

  const versions = (versionData ?? []) as Version[]
  const revisions = (revisionData ?? []) as unknown as Revision[]
  const expenses = (expenseData ?? []) as Expense[]
  const adopted = rows.some((r) => r.budget_id !== null)
  // الميزانية مفصّلة (25/11/2026): من يعتمدها ليس بالضرورة من يحيّنها
  const canAdopt = has('budgets.adopt')
  const canRevise = has('budgets.revise')
  const canExpense = has('expenses.direct')
  const canCancelMoney = has('expenses.cancel')

  const lotName = (lotId: string | null) => (lotId ? nameOf(locale, lots.find((l) => l.id === lotId)) : t.budget.general)
  const sortOf = (lotId: string | null) => (lotId ? (lots.find((l) => l.id === lotId)?.sort ?? 9999) : 99999)
  const ordered = [...rows].sort((a, b) => sortOf(a.work_category_id) - sortOf(b.work_category_id))
  const total = budgetTotals(rows)
  const tableRows: BudgetTableRow[] = ordered.map((r) => ({ key: r.work_category_id ?? 'general', label: lotName(r.work_category_id), status: r.status }))
  const spent = expenses.filter((e) => !e.cancelled_at).reduce((sum, e) => sum + Math.round(Number(e.amount) * 1000), 0) / 1000
  // «تابلو TVA وهور TVA»: الأرقام الثلاثة كما حسبتها القاعدة
  const tax = taxTotals(rows)

  return (
    <>
      <PageHead title={t.budget.title} sub={`${project.ref} · ${project.name}`} />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <KeepFold />

      {total.overLines > 0 && (
        <div className="mb-3">
          <Banner tone="bad">{t.budget.overBanner}</Banner>
        </div>
      )}

      {!adopted && (
        <Card title={t.budget.adoptTitle} hint={t.budget.adoptHint} className="mb-3 border-gold-light/60">
          {versions.length === 0 ? (
            <Empty>{t.budget.noValidated}</Empty>
          ) : canAdopt ? (
            <form action={adoptBudgetAction} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="project_id" value={id} />
              <Field label={t.estimates.title}>
                <select id="adopt-version" name="version_id" required defaultValue={versions[0].id} className="ui-input">
                  {versions.map((v) => (
                    <option key={v.id} value={v.id}>
                      {`${v.ref} · v${v.version_no} — ${v.title}`}
                    </option>
                  ))}
                </select>
              </Field>
              <button type="submit" className={btnPrimary}>
                {t.budget.adopt}
              </button>
            </form>
          ) : (
            <Empty>{t.budget.notAdopted}</Empty>
          )}
        </Card>
      )}

      {/* nothing adopted and no line yet: the adopt card above already says so */}
      {rows.length > 0 ? (
        <Card hint={t.budget.definitions}>
          {/* compact: the lots scroll in their own box, the header row on top and the total row at the bottom stay in view */}
          <Fit min={240} label={t.budget.title}>
            <BudgetTable rows={tableRows} total={total} locale={locale} t={t} />
          </Fit>
        </Card>
      ) : null}

      <div className="ak-folds mt-3">
        <details id="budget-expenses" className="ak-fold">
          <summary>
            {t.expenses.title} (<span className="num">{expenses.length}</span>) · <span className="num">{formatMoney(spent, locale)}</span>
          </summary>
          <div>
            {expenses.length === 0 ? (
              <Empty>{t.expenses.empty}</Empty>
            ) : (
              <Fit min={240} label={t.expenses.title}>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th className="ui-th">{t.common.date}</th>
                        <th className="ui-th">{t.expenses.label}</th>
                        <th className="ui-th">{t.estimates.lot}</th>
                        <th className="ui-th">{t.expenses.colHt}</th>
                        <th className="ui-th">{t.expenses.colVat}</th>
                        <th className="ui-th">{t.expenses.colTtc}</th>
                        <th className="ui-th">{t.common.status}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {expenses.map((e) => (
                        <tr key={e.id} className={e.cancelled_at ? 'text-muted line-through decoration-bad/40' : ''}>
                          <td className={`${tdCls} text-xs`}>{formatDate(e.expense_date)}</td>
                          <td className="ui-td">
                            <span className="font-semibold">{e.label}</span>
                            <span className="block text-xs text-muted">
                              {ltr(e.ref)} · {(t.expenses.kinds as Record<string, string>)[e.kind] ?? e.kind}
                              {e.payee ? ` · ${e.payee}` : ''}
                            </span>
                          </td>
                          <td className={`${tdCls} text-muted`}>{lotName(e.work_category_id)}</td>
                          <td className={`${tdCls} num`}>{formatMoney(amounts.get(e.id)?.ht ?? 0, locale)}
                          <AmountWords amount={amounts.get(e.id)?.ht ?? 0} locale={locale} /></td>
                          <td className={`${tdCls} num text-muted`}>{formatMoney(amounts.get(e.id)?.vat ?? 0, locale)}
                          <AmountWords amount={amounts.get(e.id)?.vat ?? 0} locale={locale} /></td>
                          <td className={`${tdCls} num font-semibold`}>{formatMoney(Number(e.amount), locale)}
                          <AmountWords amount={Number(e.amount)} locale={locale} /></td>
                          <td className={`${tdCls} no-underline`}>
                            {e.cancelled_at ? (
                              <span title={e.cancel_reason ?? ''}>
                                <Pill tone="red">{t.expenses.cancelled}</Pill>
                              </span>
                            ) : e.payment_id ? (
                              <Pill tone="blue">{t.expenses.fromPayment}</Pill>
                            ) : canCancelMoney ? (
                              <form action={cancelExpenseAction} className="flex items-center gap-1.5">
                                <input type="hidden" name="locale" value={locale} />
                                <input type="hidden" name="back" value={here} />
                                <input type="hidden" name="expense_id" value={e.id} />
                                <input name="reason" required minLength={3} aria-label={t.expenses.cancelReason} placeholder={t.expenses.cancelReason} className={`${inputCls} w-40`} />
                                <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                                  {t.expenses.cancel}
                                </button>
                              </form>
                            ) : (
                              <Pill tone="gray">{t.expenses.direct}</Pill>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Fit>
            )}

            {canExpense && (
              <details className="mt-4 border-t border-line pt-4" open={expenses.length === 0}>
                <summary className="cursor-pointer text-sm font-semibold text-brand">{t.expenses.new}</summary>
                <p className="mt-1 mb-3 text-xs leading-6 text-muted">{t.expenses.newHint}</p>
                <ExpenseForm locale={locale} t={t} lots={lots} back={here} projectId={id} />
              </details>
            )}
          </div>
        </details>
        {rows.length > 0 && (
          <details id="budget-tax-fold" className="ak-fold">
            <summary>{t.expenses.taxTitle}</summary>
            <div>
              <p className="mb-2 text-xs leading-5 text-muted">{t.expenses.taxHint}</p>
              <div className="table-wrap">
                <table id="budget-tax">
                  <thead>
                    <tr>
                      <th className="ui-th"></th>
                      <th className="ui-th">{t.expenses.colHt}</th>
                      <th className="ui-th">{t.expenses.colVat}</th>
                      <th className="ui-th">{t.expenses.colTtc}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(
                      [
                        [t.budget.current, tax.current],
                        [t.budget.committed, tax.committed],
                        [t.budget.paid, tax.paid],
                      ] as const
                    ).map(([label, x]) => (
                      <tr key={label}>
                        <td className={`${tdCls} font-semibold`}>{label}</td>
                        <td className={`${tdCls} num`}>{formatMoney(x.ht, locale)}
                        <AmountWords amount={x.ht} locale={locale} /></td>
                        <td className={`${tdCls} num text-muted`}>{formatMoney(x.vat, locale)}
                        <AmountWords amount={x.vat} locale={locale} /></td>
                        <td className={`${tdCls} num font-bold text-brand`}>{formatMoney(x.ttc, locale)}
                        <AmountWords amount={x.ttc} locale={locale} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </details>
        )}
        {canRevise && adopted && (
          <details id="budget-revise" className="ak-fold">
            <summary>{t.budget.reviseTitle}</summary>
            <div>
              <p className="mb-2 text-xs leading-5 text-muted">{t.budget.reviseHint}</p>
              <form action={reviseBudgetAction} className="grid gap-3 sm:grid-cols-2 @2xl:grid-cols-[16rem_10rem_1fr_auto] lg:items-end">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="project_id" value={id} />
                <Field label={t.estimates.lot}>
                  <select id="rev-lot" name="work_category_id" defaultValue="" className="ui-input">
                    <option value="">{t.budget.general}</option>
                    {lots
                      .filter((l) => l.is_active || rows.some((r) => r.work_category_id === l.id))
                      .map((l) => (
                        <option key={l.id} value={l.id}>
                          {nameOf(locale, l)}
                        </option>
                      ))}
                  </select>
                </Field>
                <Field label={t.budget.newAmount}>
                  <input id="rev-amount" name="amount" inputMode="decimal" dir="ltr" required placeholder="0,000" className="ui-input" />
                </Field>
                <Field label={t.budget.reason}>
                  <input id="rev-reason" name="reason" required minLength={3} maxLength={300} className="ui-input" />
                </Field>
                <button type="submit" className={btnPrimary}>
                  {t.budget.revise}
                </button>
              </form>
            </div>
          </details>
        )}
        {revisions.length > 0 && (
          <details id="budget-revisions" className="ak-fold">
            <summary>
              {t.budget.revisions} (<span className="num">{revisions.length}</span>)
            </summary>
            <div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th className="ui-th">{t.common.date}</th>
                      <th className="ui-th">{t.estimates.lot}</th>
                      <th className="ui-th">{t.budget.current}</th>
                      <th className="ui-th">{t.budget.reason}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {revisions.map((r) => (
                      <tr key={r.id}>
                        <td className={`${tdCls} text-xs`}>{formatDate(r.created_at)}</td>
                        <td className="ui-td">{lotName(r.project_budgets?.work_category_id ?? null)}</td>
                        <td className={`${tdCls} num`}>
                          <span className="text-muted">{formatMoney(Number(r.previous_amount), locale)}
                          <AmountWords amount={Number(r.previous_amount)} locale={locale} /></span> {locale === 'ar' ? '←' : '→'}{' '}
                          <span className="font-semibold">{formatMoney(Number(r.new_amount), locale)}
                          <AmountWords amount={Number(r.new_amount)} locale={locale} /></span>
                        </td>
                        <td className={`${tdCls} text-sm`}>
                          {r.reason}
                          {r.author && (
                            <span className="block text-xs text-faint">
                              {t.common.by} {r.author.full_name}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </details>
        )}
        <AdvancesCard fold projectId={id} advances={advances} floats={floats} members={team.filter((m) => m.status === 'active')} requests={advanceRequests} canGive={has('expenses.advance')} canCancel={canCancelMoney} today={tunisToday()} locale={locale} t={t} />
      </div>
    </>
  )
}
