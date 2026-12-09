import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import ExpenseForm from '@/components/ExpenseForm'
import { Btn, Empty, Notice, PageHead, Sheet, Table, btn, type Col } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { Pill } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { getLots } from '@/lib/estimates'
import { sumTax } from '@/lib/budget'
import { formatDate, formatMoney, ltr } from '@/lib/format'
import { getExpenseAmounts } from '@/lib/gestion'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).expenses.title }
}

type Row = {
  id: string
  ref: string
  project_id: string
  work_category_id: string | null
  kind: string
  label: string
  amount: number
  expense_date: string
  payee: string | null
  source: string | null
  payment_id: string | null
  cancelled_at: string | null
  cancel_reason: string | null
  projects: { ref: string; name: string } | null
}

/**
 * دفتر المصاريف الحقيقية (§8 · السيناريو 11): كلّ ما خرج فعلاً. دفوعات
 * الفواتير تدخله آلياً؛ والمصروف المباشر يُسجَّل هنا أو من ميزانية المشروع.
 */
export default async function ExpensesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ project?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'budgets.read')
  const canExpense = session.permissions.has('expenses.direct')
  const here = `/${locale}/admin/depenses`
  const projectId = sp.project && isUuid(sp.project) ? sp.project : ''

  let query = sb()
    .from('actual_expenses')
    .select('id, ref, project_id, work_category_id, kind, label, amount, expense_date, payee, source, payment_id, cancelled_at, cancel_reason, projects(ref, name)')
  if (projectId) query = query.eq('project_id', projectId)

  const [{ data }, { data: projectData }, lots] = await Promise.all([
    query.order('expense_date', { ascending: false }).order('created_at', { ascending: false }).limit(300),
    sb().from('projects').select('id, ref, name').neq('status', 'archived').order('created_at', { ascending: false }).limit(200),
    getLots(),
  ])
  const rows = (data ?? []) as unknown as Row[]
  const projects = (projectData ?? []) as { id: string; ref: string; name: string }[]
  const total = rows.filter((r) => !r.cancelled_at).reduce((sum, r) => sum + Math.round(Number(r.amount) * 1000), 0) / 1000
  const lotName = (id: string | null) => (id ? nameOf(locale, lots.find((l) => l.id === id)) : t.budget.general)
  // «تابلو TVA وهور TVA»: الأرقام الثلاثة لكلّ مصروف ولمجموعها، كما حسبتها القاعدة
  const amounts = await getExpenseAmounts(rows.map((r) => r.id))
  const sum = sumTax(rows.filter((r) => !r.cancelled_at).map((r) => ({ ttc: Number(r.amount), ht: amounts.get(r.id)?.ht ?? 0 })))

  const NEW_SHEET = 'expense-new'
  const closeHref = projectId ? `${here}?project=${projectId}` : here
  // compact (owner 08/12/2026): the kit's table; on a phone 2 cards per row with the label, the amount, the state and the date
  const cols: Col[] = [
    { key: 'date', label: t.common.date, num: true, phone: 'meta' },
    { key: 'label', label: t.expenses.label, phone: 'title' },
    { key: 'project', label: t.estimates.project, phone: 'hide' },
    { key: 'lot', label: t.estimates.lot, phone: 'hide' },
    { key: 'ht', label: t.expenses.colHt, num: true, phone: 'hide' },
    { key: 'vat', label: t.expenses.colVat, num: true, phone: 'hide' },
    { key: 'ttc', label: t.expenses.colTtc, num: true, phone: 'meta' },
    { key: 'status', label: t.common.status, phone: 'meta' },
  ]

  return (
    <>
      {/* compact (owner 08/12/2026, «admin compact»): no lede; «new expense» opens a sheet; the project filter on the title's
          row; the three totals in one strip; the ledger scrolls in its own box */}
      <PageHead
        title={t.expenses.title}
        action={
          canExpense ? (
            <Btn sheet={NEW_SHEET} kind="gold" size="sm">
              {t.expenses.new}
            </Btn>
          ) : undefined
        }
      >
        <form className="aa-filter">
          <select id="f-project" name="project" defaultValue={projectId} aria-label={t.estimates.project} className="aa-filter-sel aa-filter-sel--wide">
            <option value="">{t.expenses.anyProject}</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {`${p.ref} — ${p.name}`}
              </option>
            ))}
          </select>
          <button type="submit" className={btn('line', 'sm')}>
            {t.common.filter}
          </button>
        </form>
      </PageHead>
      <Notice ok={sp.ok} err={sp.err} t={t} />

      {/* المجموع بأرقامه الثلاثة */}
      <dl id="expenses-tax" className="aa-strip aa-strip--sums">
        {(
          [
            [t.expenses.colHt, sum.ht, 'text-ink'],
            [t.expenses.colVat, sum.vat, 'text-muted'],
            [t.expenses.colTtc, total, 'text-brand'],
          ] as const
        ).map(([label, value, cls]) => (
          <div key={label}>
            <dt>
              {t.expenses.total} · {label}
            </dt>
            <dd className={`num ${cls}`}>{formatMoney(value, locale)}</dd>
            <dd>
              <AmountWords amount={value} locale={locale} />
            </dd>
          </div>
        ))}
      </dl>

      {rows.length === 0 ? (
        <Empty ai="coins" title={t.expenses.empty} />
      ) : (
        <Fit className="ak-fit--card ak-fit--duo" label={t.expenses.title}>
          <Table
            dense
            caption={t.expenses.title}
            cols={cols}
            rows={rows.map((e) => ({
              key: e.id,
              tone: e.cancelled_at ? ('dim' as const) : undefined,
              cells: {
                date: <span className="text-xs">{formatDate(e.expense_date)}</span>,
                label: (
                  <span className={e.cancelled_at ? 'line-through decoration-bad/40' : undefined}>
                    <span className="font-semibold">{e.label}</span>
                    <span className="block text-xs font-normal text-muted">
                      {ltr(e.ref)} · {(t.expenses.kinds as Record<string, string>)[e.kind] ?? e.kind}
                      {e.payee ? ` · ${e.payee}` : ''}
                    </span>
                  </span>
                ),
                project: (
                  <Link href={`/${locale}/admin/projets/${e.project_id}/budget`} className="text-brand underline-offset-4 hover:underline">
                    {e.projects?.name ?? '—'}
                  </Link>
                ),
                lot: <span className="text-muted">{lotName(e.work_category_id)}</span>,
                ht: (
                  <>
                    {formatMoney(amounts.get(e.id)?.ht ?? 0, locale)}
                    <AmountWords amount={amounts.get(e.id)?.ht ?? 0} locale={locale} />
                  </>
                ),
                vat: (
                  <span className="text-muted">
                    {formatMoney(amounts.get(e.id)?.vat ?? 0, locale)}
                    <AmountWords amount={amounts.get(e.id)?.vat ?? 0} locale={locale} />
                  </span>
                ),
                ttc: (
                  <span className="font-semibold">
                    {formatMoney(Number(e.amount), locale)}
                    <AmountWords amount={Number(e.amount)} locale={locale} />
                  </span>
                ),
                status: e.cancelled_at ? (
                  <span title={e.cancel_reason ?? ''}>
                    <Pill tone="red">{t.expenses.cancelled}</Pill>
                  </span>
                ) : (
                  <Pill tone={e.payment_id ? 'blue' : 'gray'}>{e.payment_id ? t.expenses.fromPayment : t.expenses.direct}</Pill>
                ),
              },
            }))}
          />
        </Fit>
      )}

      {/* «new expense» in a sheet; it opens by itself when the form came back with an error */}
      {canExpense && (
        <Sheet id={NEW_SHEET} title={t.expenses.new} kicker={t.expenses.title} size="wide" defaultOpen={!!sp.err} closeHref={sp.err ? closeHref : undefined} closeLabel={t.v4admin.close}>
          {sp.err ? <Notice err={sp.err} t={t} /> : null}
          <p className="mb-3 text-xs leading-5 text-muted">{t.expenses.newHint}</p>
          <div className="aa-sheet-form">
            <ExpenseForm locale={locale} t={t} lots={lots} back={here} projects={projects} />
          </div>
        </Sheet>
      )}
    </>
  )
}
