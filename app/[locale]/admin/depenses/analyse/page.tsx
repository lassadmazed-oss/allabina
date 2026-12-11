import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import PrintButton from '@/components/PrintButton'
import { Chips, Empty, PageHead, Sheet, Table, btn, type Col } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { getLots } from '@/lib/estimates'
import {
  byMonth,
  changeOf,
  drillOf,
  matches,
  monthsEnding,
  parseDrill,
  periodOf,
  sliceBy,
  sumOf,
  within,
  type Dim,
  type ExpenseFact,
  type Slice,
} from '@/lib/expense-analytics'
import { cleanFilter, loadBudgets, loadExpenseFacts, loadProjectChoices } from '@/lib/expense-analytics-data'
import { formatDate, formatMoney, formatNumber, formatPercent, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { expenseAnalytics, fillIn } from '@/lib/i18n/v4/expense-analytics'
import { EXPENSE_KINDS } from '@/lib/budget'
import { tunisToday } from '@/lib/sites'
import '@/styles/v4/expense-analytics.css'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: expenseAnalytics(toLocale((await params).locale)).title }
}

type Search = { p?: string; from?: string; to?: string; project?: string; kind?: string; lot?: string; list?: string }

const LIST_SHEET = 'analyse-list'
/** the rows a breakdown shows; the rest is one line «and n others» */
const TOP = 4
/** the drill-down list on screen (all of them in the CSV) */
const LIST_CAP = 200

/**
 * «تحليل المصاريف» (owner 09/12/2026: «Faten's account should have an analytics page that tracks all the expenses, and
 * anyone with her role too»): every expense standing in the ledger, direct or from an invoice payment, never a cancelled
 * one. The period's totals against the period before, then the breakdowns, the biggest first; any bar or row opens its
 * expenses in the page's sheet. Its own permission (`expenses.analytics`): the roles of the money, and the project
 * leaders. Read only: nothing is written from here.
 */
export default async function ExpenseAnalyticsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Search> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const x = expenseAnalytics(locale)
  const here = `/${locale}/admin/depenses/analyse`

  const period = periodOf(sp, tunisToday())
  const filter = cleanFilter(sp)
  const months = monthsEnding(period.to)
  const windowFrom = `${months[0]}-01`
  // speed (11/12/2026): the ledger's reads need no session: they start with the session check (a refused session drops
  // them, and a failed read still fails the page after it, as before)
  const reads = started(
    Promise.all([
      loadExpenseFacts(windowFrom < period.prevFrom ? windowFrom : period.prevFrom, period.to, filter),
      loadProjectChoices(),
      getLots(),
    ]),
  )
  await requireStaff(locale, 'expenses.analytics')
  const [facts, projects, lots] = await reads
  const rows = within(facts, period.from, period.to)
  const sum = sumOf(rows)
  const before = sumOf(within(facts, period.prevFrom, period.prevTo))
  const monthRows = within(facts, windowFrom, period.to)
  const monthBars = byMonth(monthRows, months)
  const slices: Record<Exclude<Dim, 'month'>, Slice[]> = {
    project: sliceBy(rows, 'project'),
    kind: sliceBy(rows, 'kind'),
    lot: sliceBy(rows, 'lot'),
    payee: sliceBy(rows, 'payee'),
    src: sliceBy(rows, 'src'),
  }
  const drill = parseDrill(sp.list)
  const drillRows = drill ? (drill.dim === 'month' ? monthRows : rows).filter(matches(drill)) : []
  const drillProject = drill?.dim === 'project' && drill.value !== 'general' ? drill.value : null
  const budgets = await loadBudgets([...slices.project.map((s) => s.key), ...(drillProject ? [drillProject] : [])].filter((k) => k !== 'general'))

  // ── the URL: the period and the filters stay; a bar adds its `list` ──
  const keep: Record<string, string> = {
    p: period.key,
    from: period.key === 'custom' ? period.from : '',
    to: period.key === 'custom' ? period.to : '',
    project: filter.project,
    kind: filter.kind,
    lot: filter.lot,
  }
  const href = (extra: Record<string, string> = {}, path = here) => {
    const q = new URLSearchParams()
    for (const [k, v] of Object.entries({ ...keep, ...extra })) if (v && !(k === 'p' && v === 'month')) q.set(k, v)
    const s = q.toString()
    return s ? `${path}?${s}` : path
  }
  const open = (dim: Dim, key: string) => `${href({ list: drillOf(dim, key) })}#${LIST_SHEET}`

  // ── names ──
  const kinds = t.expenses.kinds as Record<string, string>
  const lotName = (id: string | null) => (id && id !== 'none' ? nameOf(locale, lots.find((l) => l.id === id)) : x.noLot)
  const monthName = (ym: string) => `${x.months[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`
  const nameOfKey = (dim: Dim, key: string, sample?: ExpenseFact): string => {
    switch (dim) {
      case 'month':
        return monthName(key)
      case 'project':
        return key === 'general' ? x.general : sample ? `${sample.projectRef ?? ''} — ${sample.projectName ?? ''}` : (projects.find((p) => p.id === key)?.name ?? key)
      case 'kind':
        return kinds[key] ?? key
      case 'lot':
        return lotName(key)
      case 'payee':
        return key === 'none' ? x.noPayee : (sample?.payee?.trim() ?? key)
      case 'src':
        return key === 'direct' ? x.direct : x.invoice
    }
  }
  const pct = (share: number) => {
    const p = Math.round(share * 100)
    return share > 0 && p === 0 ? ltr('<1 %') : formatPercent(p)
  }
  const delta = (now: number, then: number) => {
    const c = changeOf(now, then)
    if (c === null) return x.noBefore
    const p = Math.round(Math.abs(c) * 100)
    return p === 0 ? x.same : fillIn(c > 0 ? x.up : x.down, { p: formatPercent(p) })
  }
  const periodText = `${formatDate(period.from)} → ${formatDate(period.to)}`
  const beforeText = fillIn(x.before, { from: formatDate(period.prevFrom), to: formatDate(period.prevTo) })

  /** one breakdown: the biggest first, a thin bar against the biggest, the share of the total in words and figures */
  const bars = (dim: Exclude<Dim, 'month'>, extra?: (s: Slice) => React.ReactNode) => {
    const list = slices[dim]
    const top = list.slice(0, TOP)
    const rest = list.slice(TOP)
    const peak = top[0]?.ttc || 1
    return (
      <ol className="xa-bars">
        {top.map((s) => {
          const name = nameOfKey(dim, s.key, s.sample)
          return (
            <li key={s.key}>
              <Link href={open(dim, s.key)} scroll={false} className="xa-row" aria-label={fillIn(x.open, { what: name })}>
                <span className="xa-name">{name}</span>
                <span className="xa-val num">{formatMoney(s.ttc, locale)}</span>
                <span className="xa-pct num">{pct(s.share)}</span>
                <span className="xa-track" aria-hidden="true">
                  <span className="xa-fill" style={{ inlineSize: `${Math.max(1.5, (s.ttc / peak) * 100)}%` }} />
                </span>
                {extra?.(s)}
              </Link>
            </li>
          )
        })}
        {rest.length > 0 && (
          <li className="xa-rest">
            {fillIn(x.others, { n: rest.length })} · {pct(rest.reduce((n, s) => n + s.share, 0))} {x.share}
          </li>
        )}
      </ol>
    )
  }

  /** the project's budget, from its budget page: spent so far (every period) against the adopted budget; red past 100 % */
  const budgetLine = (s: Slice) => {
    if (s.key === 'general') return null
    const b = budgets.get(s.key)
    if (!b?.hasBudget || !(b.budget > 0)) return <span className="xa-budget">{x.noBudget}</span>
    const used = (b.spent / b.budget) * 100
    const state = used > 100 ? ' is-over' : used >= 90 ? ' is-near' : ''
    return (
      <span className={`xa-budget${state}`}>
        <span>{fillIn(used > 100 ? x.over : x.budget, { p: formatPercent(Math.round(used)) })}</span>
        <span className="xa-track xa-track--budget" aria-hidden="true">
          <span className="xa-fill" style={{ inlineSize: `${Math.min(100, Math.max(1.5, used))}%` }} />
        </span>
      </span>
    )
  }

  const monthPeak = Math.max(...monthBars.map((m) => m.ttc), 0) || 1
  const firstIn = period.from.slice(0, 7)
  const lastIn = period.to.slice(0, 7)
  const drillSum = sumOf(drillRows)
  const drillName = drill ? `${x.panels[drill.dim]} · ${nameOfKey(drill.dim, drill.value, drillRows[0])}` : ''
  const drillBudget = drillProject ? budgets.get(drillProject) : undefined

  const listCols: Col[] = [
    { key: 'date', label: t.common.date, num: true, phone: 'meta' },
    { key: 'label', label: t.expenses.label, phone: 'title' },
    { key: 'ttc', label: x.ttc, num: true, phone: 'meta' },
  ]

  return (
    <>
      {/* one screen (owner 08/12/2026): the period chips and the filters on the title's rows, the totals in one strip, the
          breakdowns in one box that scrolls */}
      <PageHead
        title={x.title}
        sub={
          <span className="num">
            {periodText}
            <span className="xa-before"> · {beforeText}</span>
          </span>
        }
        action={
          <span className="xa-actions">
            <a href={href({}, `${here}/export`)} download className={btn('line', 'sm')} title={x.csvTitle}>
              {x.csv}
            </a>
            <PrintButton label={x.print} className={btn('line', 'sm')} />
          </span>
        }
      >
        <div className="xa-filters">
          <Chips
            label={x.periodsLabel}
            items={(['month', 'last', 'year', 'custom'] as const).map((k) => ({
              href: k === 'custom' ? href({ p: 'custom', from: period.from, to: period.to }) : href({ p: k, from: '', to: '' }),
              label: x.periods[k],
              on: period.key === k,
            }))}
          />
          <form className="aa-filter" action={here}>
            <input type="hidden" name="p" value={period.key} />
            {period.key === 'custom' && (
              <>
                <input type="date" name="from" defaultValue={period.from} max={period.to} aria-label={x.from} className="aa-filter-in xa-date" dir="ltr" required />
                <input type="date" name="to" defaultValue={period.to} aria-label={x.to} className="aa-filter-in xa-date" dir="ltr" required />
              </>
            )}
            <select name="project" defaultValue={filter.project} aria-label={t.estimates.project} className="aa-filter-sel aa-filter-sel--wide">
              <option value="">{x.anyProject}</option>
              <option value="general">{x.general}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {`${p.ref} — ${p.name}`}
                </option>
              ))}
            </select>
            <select name="kind" defaultValue={filter.kind} aria-label={t.expenses.kind} className="aa-filter-sel">
              <option value="">{x.anyKind}</option>
              {EXPENSE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {kinds[k] ?? k}
                </option>
              ))}
            </select>
            <select name="lot" defaultValue={filter.lot} aria-label={t.estimates.lot} className="aa-filter-sel">
              <option value="">{x.anyLot}</option>
              <option value="none">{x.noLot}</option>
              {lots.map((l) => (
                <option key={l.id} value={l.id}>
                  {nameOf(locale, l)}
                </option>
              ))}
            </select>
            <button type="submit" className={btn('line', 'sm')}>
              {x.filter}
            </button>
          </form>
        </div>
      </PageHead>

      {/* the period's three totals, each against the period before; the arrow and the sign say which way, not the colour */}
      <dl id="analyse-totals" className="aa-strip aa-strip--sums xa-totals">
        {(
          [
            [x.ht, sum.ht, before.ht],
            [x.vat, sum.vat, before.vat],
            [x.ttc, sum.ttc, before.ttc],
          ] as const
        ).map(([label, value, then]) => (
          <div key={label}>
            <dt>
              {label}
              {label === x.ttc && (
                <>
                  {' · '}
                  <span className="num">{formatNumber(sum.count)}</span> {x.count}
                </>
              )}
            </dt>
            <dd className="num">{formatMoney(value, locale)}</dd>
            <dd>
              <AmountWords amount={value} locale={locale} />
            </dd>
            <dd className="xa-delta" title={beforeText}>
              {delta(value, then)}
            </dd>
          </div>
        ))}
        {/* direct expenses or invoice payments: one split bar, its two parts named with their share (the legend), each
            opening its list */}
        <div id="analyse-src" className="xa-src">
          <dt>{x.panels.src}</dt>
          <dd className="xa-split" aria-hidden="true">
            {slices.src.map((s) => (
              <span key={s.key} className={s.key === 'direct' ? 'is-in' : undefined} style={{ inlineSize: `${s.share * 100}%` }} />
            ))}
          </dd>
          <dd className="xa-src-keys">
            {slices.src.map((s) => (
              <Link key={s.key} href={open('src', s.key)} scroll={false} aria-label={fillIn(x.open, { what: nameOfKey('src', s.key) })}>
                <i className={`xa-key${s.key === 'direct' ? ' is-in' : ''}`} aria-hidden="true" />
                {nameOfKey('src', s.key)} <b className="num">{pct(s.share)}</b>
              </Link>
            ))}
          </dd>
        </div>
      </dl>

      {rows.length === 0 && monthRows.length === 0 ? (
        <Empty ai="coins" title={x.empty} text={x.emptyHint} />
      ) : (
        <Fit className="xa-box" label={x.title}>
          <div className="xa-grid">
            <section className="xa-panel xa-panel--months" id="analyse-month" aria-labelledby="analyse-month-h">
              <h2 id="analyse-month-h" className="xa-h">
                {x.panels.month} <small>{x.monthUnit}</small>
              </h2>
              <ol className="xa-cols">
                {monthBars.map((m) => {
                  const inside = m.month >= firstIn && m.month <= lastIn
                  return (
                    <li key={m.month} className={inside ? 'is-in' : undefined}>
                      <Link href={open('month', m.month)} scroll={false} aria-label={fillIn(x.open, { what: monthName(m.month) })}>
                        <span className="xa-col-v num">{formatNumber(m.ttc / 1000, 1)}</span>
                        <span className="xa-col" aria-hidden="true">
                          <span className="xa-col-fill" style={{ blockSize: `${m.ttc > 0 ? Math.max(2, (m.ttc / monthPeak) * 100) : 0}%` }} />
                        </span>
                        <span className="xa-col-m">
                          <span className="xa-m-long">{x.months[Number(m.month.slice(5, 7)) - 1]}</span>
                          <span className="xa-m-short">{m.month.slice(5, 7)}</span>
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ol>
              <p className="xa-legend">
                <span>
                  <i className="xa-key is-in" aria-hidden="true" /> {x.inPeriod}
                </span>
                <span>
                  <i className="xa-key" aria-hidden="true" /> {x.outPeriod}
                </span>
              </p>
            </section>
            <section className="xa-panel" id="analyse-payee" aria-labelledby="analyse-payee-h">
              <h2 id="analyse-payee-h" className="xa-h">
                {x.panels.payee} <small className="num">({formatNumber(slices.payee.length)})</small>
              </h2>
              {bars('payee')}
            </section>
            <section className="xa-panel" id="analyse-project" aria-labelledby="analyse-project-h">
              <h2 id="analyse-project-h" className="xa-h">
                {x.panels.project} <small className="num">({formatNumber(slices.project.length)})</small>
              </h2>
              {bars('project', budgetLine)}
            </section>
            <section className="xa-panel" id="analyse-kind" aria-labelledby="analyse-kind-h">
              <h2 id="analyse-kind-h" className="xa-h">
                {x.panels.kind} <small className="num">({formatNumber(slices.kind.length)})</small>
              </h2>
              {bars('kind')}
            </section>
            <section className="xa-panel" id="analyse-lot" aria-labelledby="analyse-lot-h">
              <h2 id="analyse-lot-h" className="xa-h">
                {x.panels.lot} <small className="num">({formatNumber(slices.lot.length)})</small>
              </h2>
              {bars('lot')}
            </section>
          </div>
        </Fit>
      )}

      {/* the expenses behind a bar or a row, in the page's sheet (never a new page) */}
      {drill && (
        <Sheet id={LIST_SHEET} title={drillName} kicker={drill.dim === 'month' ? monthName(drill.value) : periodText} size="wide" defaultOpen closeHref={href()} closeLabel={x.close}>
          <dl className="aa-strip aa-strip--sums">
            <div>
              <dt>{fillIn(x.listOf, { n: formatNumber(drillSum.count), sum: x.ttc })}</dt>
              <dd className="num">{formatMoney(drillSum.ttc, locale)}</dd>
              <dd>
                <AmountWords amount={drillSum.ttc} locale={locale} />
              </dd>
            </div>
            {drillBudget?.hasBudget && (
              <>
                <div>
                  <dt>{x.budgetAdopted}</dt>
                  <dd className="num">{formatMoney(drillBudget.budget, locale)}</dd>
                  <dd>
                    <AmountWords amount={drillBudget.budget} locale={locale} />
                  </dd>
                </div>
                <div>
                  <dt>{x.spentToDate}</dt>
                  <dd className="num">{formatMoney(drillBudget.spent, locale)}</dd>
                  <dd>
                    <AmountWords amount={drillBudget.spent} locale={locale} />
                  </dd>
                </div>
              </>
            )}
          </dl>
          <p className="xa-sheet-act">
            <a href={href({ list: drillOf(drill.dim, drill.value) }, `${here}/export`)} download className={btn('line', 'sm')} title={x.csvTitle}>
              {x.csv}
            </a>
            {drillRows.length > LIST_CAP && <span className="text-xs text-muted">{fillIn(x.listCap, { n: LIST_CAP })}</span>}
          </p>
          <Table
            dense
            caption={drillName}
            cols={listCols}
            rows={drillRows.slice(0, LIST_CAP).map((e) => ({
              key: e.id,
              cells: {
                date: <span className="text-xs">{formatDate(e.date)}</span>,
                label: (
                  <span>
                    <span className="font-semibold">{e.label}</span>
                    <span className="block text-xs text-muted">
                      {ltr(e.ref)} · {kinds[e.kind] ?? e.kind} · {e.projectId ? `${e.projectRef ?? ''} — ${e.projectName ?? ''}` : x.general}
                      {e.payee ? ` · ${e.payee}` : ''}
                    </span>
                  </span>
                ),
                ttc: (
                  <span>
                    <span className="font-semibold">{formatMoney(e.ttc, locale)}</span>
                    <AmountWords amount={e.ttc} locale={locale} />
                  </span>
                ),
              },
            }))}
          />
        </Sheet>
      )}
    </>
  )
}
