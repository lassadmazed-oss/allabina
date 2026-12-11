import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import ExpenseForm from '@/components/ExpenseForm'
import { cancelExpenseAction } from '@/lib/actions/expenses'
import { Btn, Empty, Notice, PageHead, Sheet, Table, btn, type Col } from '@/components/admin/kit'
import FieldMessages from '@/components/admin/kit/FieldMessages'
import Fit from '@/components/admin/kit/Fit'
import SearchChip from '@/components/admin/SearchChip'
import { Field, Pill, btnDanger } from '@/components/ui'
import { searchIds, searchedIds, type ListSearch } from '@/lib/admin-search-queries'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { getLots } from '@/lib/estimates'
import { sumTax } from '@/lib/budget'
import { formatDate, formatMoney, ltr } from '@/lib/format'
import { getExpenseAmounts } from '@/lib/gestion'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { adminSearchText } from '@/lib/i18n/v4/admin-search'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).expenses.title }
}

type Row = {
  id: string
  ref: string
  project_id: string | null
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
  searchParams: Promise<{ project?: string; q?: string; new?: string; cancel?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const here = `/${locale}/admin/depenses`
  // the filter: one project, or «مصاريف عامّة» (the office's expenses, with no project)
  const general = sp.project === 'general'
  const projectId = sp.project && isUuid(sp.project) ? sp.project : ''

  const listOf = (found: ListSearch | null) => {
    let query = sb()
      .from('actual_expenses')
      .select('id, ref, project_id, work_category_id, kind, label, amount, expense_date, payee, source, payment_id, cancelled_at, cancel_reason, projects(ref, name)')
    if (projectId) query = query.eq('project_id', projectId)
    if (general) query = query.is('project_id', null)
    if (found) query = query.in('id', searchedIds(found))
    return Promise.resolve(query.order('expense_date', { ascending: false }).order('created_at', { ascending: false }).limit(300))
  }
  // speed (11/12/2026): with no search typed, the list, the projects and the lots need no session: they start with the
  // session check (a refused session drops them), and the amounts as soon as the list is there. A search needs the
  // session (its rights), so then the list waits for it, as before.
  const searching = typeof sp.q === 'string' && sp.q.trim() !== ''
  const earlyList = searching ? null : started(listOf(null))
  const otherReads = started(
    Promise.all([
      Promise.resolve(sb().from('projects').select('id, ref, name').neq('status', 'archived').order('created_at', { ascending: false }).limit(200)),
      getLots(),
    ]),
  )
  const session = await requireStaff(locale, 'budgets.read')
  const canExpense = session.permissions.has('expenses.direct')
  const canCancel = session.permissions.has('expenses.cancel')
  // «بحث: …» (manager 10/12/2026): what the admin search box finds for expenses — code, label, payee, note
  // (no text typed: no search, null, as searchIds gives)
  const foundRead = searching ? searchIds(session, locale, 'expense', sp.q) : Promise.resolve(null)
  const listRead = earlyList ?? foundRead.then(listOf)
  const amountsRead = started(listRead.then(({ data }) => getExpenseAmounts(((data ?? []) as unknown as Row[]).map((r) => r.id))))

  const [{ data }, [{ data: projectData }, lots], found] = await Promise.all([listRead, otherReads, foundRead])
  // the line just recorded comes first, highlighted (owner 09/12/2026): whatever its date, it is the one you look for
  const fresh = sp.new && isUuid(sp.new) ? sp.new : ''
  const listed = (data ?? []) as unknown as Row[]
  const rows = fresh ? [...listed.filter((r) => r.id === fresh), ...listed.filter((r) => r.id !== fresh)] : listed
  // «ألغِ»: a direct expense still standing (an invoice payment is cancelled from its order)
  const cancellable = (r: Row) => canCancel && !r.cancelled_at && !r.payment_id
  const toCancel = sp.cancel && isUuid(sp.cancel) ? rows.find((r) => r.id === sp.cancel && cancellable(r)) : undefined
  const projects = (projectData ?? []) as { id: string; ref: string; name: string }[]
  const total = rows.filter((r) => !r.cancelled_at).reduce((sum, r) => sum + Math.round(Number(r.amount) * 1000), 0) / 1000
  const lotName = (id: string | null) => (id ? nameOf(locale, lots.find((l) => l.id === id)) : t.budget.general)
  // «تابلو TVA وهور TVA»: الأرقام الثلاثة لكلّ مصروف ولمجموعها، كما حسبتها القاعدة
  const amounts = await amountsRead
  const sum = sumTax(rows.filter((r) => !r.cancelled_at).map((r) => ({ ttc: Number(r.amount), ht: amounts.get(r.id)?.ht ?? 0 })))

  const NEW_SHEET = 'expense-new'
  const CANCEL_SHEET = 'expense-cancel'
  const projectHref = projectId || general ? `${here}?project=${projectId || 'general'}` : here
  const closeHref = found ? `${projectHref}${projectHref === here ? '?' : '&'}q=${encodeURIComponent(found.text)}` : projectHref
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
        <div className={found ? 'ak-qline' : undefined}>
          {found && <SearchChip text={found.text} clear={projectHref} w={adminSearchText(locale)} />}
          <form className="aa-filter">
            {found && <input type="hidden" name="q" value={found.text} />}
            <select id="f-project" name="project" defaultValue={general ? 'general' : projectId} aria-label={t.estimates.project} className="aa-filter-sel aa-filter-sel--wide">
              <option value="">{t.expenses.anyProject}</option>
              <option value="general">{t.expenses.generalShort}</option>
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
        </div>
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
            actionsLabel={t.common.actions}
            rows={rows.map((e) => ({
              key: e.id,
              tone: e.cancelled_at ? ('dim' as const) : e.id === fresh ? ('gold' as const) : undefined,
              actions: cancellable(e) ? (
                <Link id={`cancel-${e.id}`} href={`${here}?cancel=${e.id}#${CANCEL_SHEET}`} scroll={false} className={btn('line', 'sm')}>
                  {t.expenses.cancel}
                </Link>
              ) : undefined,
              cells: {
                date: <span className="text-xs">{formatDate(e.expense_date)}</span>,
                label: (
                  <span className={e.cancelled_at ? 'line-through decoration-bad/40' : undefined}>
                    <span className="font-semibold">{e.label}</span>
                    {e.id === fresh && (
                      <>
                        {' '}
                        <Pill tone="gold">{t.expenses.newBadge}</Pill>
                      </>
                    )}
                    <span className="block text-xs font-normal text-muted">
                      {ltr(e.ref)} · {(t.expenses.kinds as Record<string, string>)[e.kind] ?? e.kind}
                      {e.payee ? ` · ${e.payee}` : ''}
                    </span>
                  </span>
                ),
                project: e.project_id ? (
                  <Link href={`/${locale}/admin/projets/${e.project_id}/budget`} className="text-brand underline-offset-4 hover:underline">
                    {e.projects?.name ?? '—'}
                  </Link>
                ) : (
                  <span className="text-muted">{t.expenses.generalShort}</span>
                ),
                lot: <span className="text-muted">{e.project_id ? lotName(e.work_category_id) : '—'}</span>,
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
        <Sheet id={NEW_SHEET} title={t.expenses.new} kicker={t.expenses.title} size="wide" defaultOpen={!!sp.err && !toCancel} closeHref={sp.err && !toCancel ? closeHref : undefined} closeLabel={t.v4admin.close} notice={sp.err && !toCancel ? <Notice err={sp.err} t={t} /> : null}>
          <p className="mb-3 text-xs leading-5 text-muted">{t.expenses.newHint}</p>
          <div className="aa-sheet-form">
            <ExpenseForm locale={locale} t={t} lots={lots} back={here} projects={projects} />
          </div>
        </Sheet>
      )}

      {/* «ألغِ» from the ledger itself (sweep 09/12/2026: it was only on the project's budget page). The money stays,
          crossed out, with its reason; a failed cancel comes back here with this sheet open */}
      {toCancel && (
        <Sheet id={CANCEL_SHEET} title={t.expenses.cancelTitle} kicker={ltr(toCancel.ref)} defaultOpen closeHref={here} closeLabel={t.v4admin.close} notice={<Notice err={sp.err} t={t} />}>
          <p className="mb-1 text-sm font-semibold text-ink">
            {toCancel.label} · <span className="num">{formatMoney(Number(toCancel.amount), locale)}</span>
            <AmountWords amount={Number(toCancel.amount)} locale={locale} className="text-xs font-normal text-muted" />
          </p>
          <p className="mb-3 text-xs leading-5 text-muted">
            {formatDate(toCancel.expense_date)} · {toCancel.projects?.name ?? t.expenses.generalShort} · {t.expenses.cancelHint}
          </p>
          <form id="expense-cancel-form" action={cancelExpenseAction} className="grid gap-3">
            <FieldMessages messages={{ reason: t.err.reason_required }} fallback={t.expenses.needAny} />
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="back" value={`${here}?cancel=${toCancel.id}`} />
            <input type="hidden" name="expense_id" value={toCancel.id} />
            <Field label={t.expenses.cancelReason}>
              <input id="exp-cancel-reason" name="reason" required minLength={3} maxLength={300} className="ui-input" />
            </Field>
            <div>
              <button type="submit" className={btnDanger}>
                {t.expenses.cancelTitle}
              </button>
            </div>
          </form>
        </Sheet>
      )}
    </>
  )
}
