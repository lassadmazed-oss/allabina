import { requireStaff } from '@/lib/auth'
import { getLots } from '@/lib/estimates'
import { expensesCsv, matches, monthsEnding, parseDrill, periodOf, within } from '@/lib/expense-analytics'
import { cleanFilter, loadExpenseFacts } from '@/lib/expense-analytics-data'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { expenseAnalytics } from '@/lib/i18n/v4/expense-analytics'
import { tunisToday } from '@/lib/sites'

/**
 * «تحليل المصاريف» → CSV: the expenses of the screen (the period, the filters, and the bar opened if any), for the
 * accountant. Same permission as the page (`expenses.analytics`): no session → sign in, no permission → «forbidden».
 */
export async function GET(request: Request, { params }: { params: Promise<{ locale: string }> }): Promise<Response> {
  const locale = toLocale((await params).locale)
  await requireStaff(locale, 'expenses.analytics')
  const t = getDict(locale)
  const x = expenseAnalytics(locale)
  const sp = Object.fromEntries(new URL(request.url).searchParams) as Record<string, string | undefined>

  const period = periodOf(sp, tunisToday())
  const drill = parseDrill(sp.list)
  // a month's bar reaches back over the 12 months of the chart
  const from = drill?.dim === 'month' ? `${monthsEnding(period.to)[0]}-01` : period.from
  const [facts, lots] = await Promise.all([loadExpenseFacts(from, period.to, cleanFilter(sp)), getLots()])
  const rows = (drill ? facts.filter(matches(drill)) : within(facts, period.from, period.to)).sort((a, b) => a.date.localeCompare(b.date) || a.ref.localeCompare(b.ref))

  const csv = expensesCsv(
    rows,
    { head: x.csvHead, kinds: t.expenses.kinds as Record<string, string>, direct: x.direct, invoice: x.invoice, general: x.general },
    (id) => (id ? nameOf(locale, lots.find((l) => l.id === id)) : x.noLot),
  )
  const name = `depenses-al-labina-${period.from}-${period.to}${drill ? `-${drill.dim}` : ''}.csv`
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
