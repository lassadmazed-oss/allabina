import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import ExpenseForm from '@/components/ExpenseForm'
import { Card, Empty, Flash, PageHeader, Pill, btnGhost, inputCls, tdCls, thCls } from '@/components/ui'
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
  const canExpense = session.permissions.has('expenses.manage')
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

  return (
    <>
      <PageHeader title={t.expenses.title} lede={t.expenses.lede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <Card className="mb-4">
        <form className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <select id="f-project" name="project" defaultValue={projectId} aria-label={t.estimates.project} className={inputCls}>
            <option value="">{t.expenses.anyProject}</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {`${p.ref} — ${p.name}`}
              </option>
            ))}
          </select>
          <button type="submit" className={btnGhost}>
            {t.common.filter}
          </button>
        </form>
      </Card>

      <Card>
        {/* المجموع بأرقامه الثلاثة */}
        <dl id="expenses-tax" className="mb-4 grid gap-3 rounded-xl bg-canvas px-4 py-3 text-sm sm:grid-cols-3">
          {(
            [
              [t.expenses.colHt, sum.ht, 'font-semibold text-ink'],
              [t.expenses.colVat, sum.vat, 'text-muted'],
              [t.expenses.colTtc, total, 'font-bold text-brand'],
            ] as const
          ).map(([label, value, cls]) => (
            <div key={label}>
              <dt className="text-xs text-muted">
                {t.expenses.total} · {label}
              </dt>
              <dd className={`num ${cls}`}>{formatMoney(value, locale)}</dd>
              <dd className="basis-full text-end">
                <AmountWords amount={value} locale={locale} />
              </dd>
            </div>
          ))}
        </dl>
        {rows.length === 0 ? (
          <Empty>{t.expenses.empty}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className={thCls}>{t.common.date}</th>
                  <th className={thCls}>{t.expenses.label}</th>
                  <th className={thCls}>{t.estimates.project}</th>
                  <th className={thCls}>{t.estimates.lot}</th>
                  <th className={thCls}>{t.expenses.colHt}</th>
                  <th className={thCls}>{t.expenses.colVat}</th>
                  <th className={thCls}>{t.expenses.colTtc}</th>
                  <th className={thCls}>{t.common.status}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => (
                  <tr key={e.id} className={e.cancelled_at ? 'text-muted line-through decoration-bad/40' : ''}>
                    <td className={`${tdCls} text-xs`}>{formatDate(e.expense_date)}</td>
                    <td className={tdCls}>
                      <span className="font-semibold">{e.label}</span>
                      <span className="block text-xs text-muted">
                        {ltr(e.ref)} · {(t.expenses.kinds as Record<string, string>)[e.kind] ?? e.kind}
                        {e.payee ? ` · ${e.payee}` : ''}
                      </span>
                    </td>
                    <td className={tdCls}>
                      <Link href={`/${locale}/admin/projets/${e.project_id}/budget`} className="text-brand underline-offset-4 hover:underline">
                        {e.projects?.name ?? '—'}
                      </Link>
                    </td>
                    <td className={`${tdCls} text-muted`}>{lotName(e.work_category_id)}</td>
                    <td className={`${tdCls} num`}>{formatMoney(amounts.get(e.id)?.ht ?? 0, locale)}
                    <AmountWords amount={amounts.get(e.id)?.ht ?? 0} locale={locale} /></td>
                    <td className={`${tdCls} num text-muted`}>{formatMoney(amounts.get(e.id)?.vat ?? 0, locale)}
                    <AmountWords amount={amounts.get(e.id)?.vat ?? 0} locale={locale} /></td>
                    <td className={`${tdCls} num font-semibold`}>{formatMoney(Number(e.amount), locale)}
                    <AmountWords amount={Number(e.amount)} locale={locale} /></td>
                    <td className={tdCls}>
                      {e.cancelled_at ? (
                        <span title={e.cancel_reason ?? ''}>
                          <Pill tone="red">{t.expenses.cancelled}</Pill>
                        </span>
                      ) : (
                        <Pill tone={e.payment_id ? 'blue' : 'gray'}>{e.payment_id ? t.expenses.fromPayment : t.expenses.direct}</Pill>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {canExpense && (
        <Card title={t.expenses.new} hint={t.expenses.newHint} className="mt-5">
          <ExpenseForm locale={locale} t={t} lots={lots} back={here} projects={projects} />
        </Card>
      )}
    </>
  )
}
