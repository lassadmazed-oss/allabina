import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { toLocale } from '@/lib/i18n'
import { statsTexts } from '@/lib/i18n/v4/statistiques'
import { tunisToday } from '@/lib/sites'
import { bizCount, funnelOf, simSteps, statsPeriod, totals } from '@/lib/stats'
import { governorateNames, itemNames, loadStats } from '@/lib/stats-data'
import { pageName, placeName, simStepName, sourceName } from '@/lib/stats-labels'
import { xlsxFromRows, type XlsxCell } from '@/lib/xlsx-write'

/** أرقام الفترة في ملفّ Excel. نفس صلاحية الصفحة، والتنزيل يتسجّل في سجلّ التدقيق. ما فيه حتّى اسم. */
export async function GET(request: Request, { params }: { params: Promise<{ locale: string }> }): Promise<Response> {
  const locale = toLocale((await params).locale)
  const session = await requireStaff(locale, 'stats.read')
  const x = statsTexts(locale)
  const sp = Object.fromEntries(new URL(request.url).searchParams) as { p?: string; from?: string; to?: string }
  const period = statsPeriod(sp, tunisToday())
  const [a, places] = await Promise.all([loadStats(period.from, period.to), governorateNames(locale)])
  const names = await itemNames(a.rows.filter((r) => r.dim === 'item').map((r) => r.key), locale)
  const sum = totals(a)
  const minutes = (s: number) => Math.round(s / 6) / 10

  const plain = (s: string) => s.replace(/[\u2066-\u2069]/g, '')
  const rows: XlsxCell[][] = [[x.xl.section, x.xl.what, x.xl.visitors, x.xl.visits, x.xl.views, x.xl.minutes]]
  const line = (section: string, what: string, v: { visitors: number; visits: number; views: number; seconds: number }) => rows.push([section, plain(what), v.visitors, v.visits, v.views, minutes(v.seconds)])
  line(x.title, `${period.from} / ${period.to}`, sum)
  rows.push([x.title, x.kpi.accounts, bizCount(a, 'account'), null, null, null], [x.title, x.kpi.requests, bizCount(a, 'request'), null, null, null])
  for (const s of funnelOf(a)) rows.push([x.funnel, x.steps[s.key], s.n, null, null, null])
  for (const d of a.days) line(x.xl.day, d.day, d)
  const dims: [string, string, (k: string) => string][] = [
    ['source', x.sources, (k) => sourceName(k, locale)],
    ['page', x.pages, (k) => pageName(k, locale)],
    ['item', x.items, (k) => `${names.get(k) ?? k.slice(k.indexOf(' ') + 1)} (${pageName(k.slice(0, k.indexOf(' ')), locale)})`],
    ['place', x.places, (k) => placeName(k, locale, places)],
    ['device', x.devices, (k) => x.device[k] ?? k],
    ['os', x.devices, (k) => x.os[k] ?? k],
    ['browser', x.devices, (k) => x.browser[k] ?? k],
    ['hour', x.hours, (k) => `${k}:00`],
    ['landing', x.landings, (k) => pageName(k, locale)],
  ]
  for (const [dim, section, name] of dims) for (const r of a.rows.filter((v) => v.dim === dim)) line(section, name(r.key), r)
  for (const s of simSteps(a)) rows.push([x.sim, `${s.at}. ${simStepName(s.step, locale)} (${x.reached})`, null, s.reached, null, null], [x.sim, `${s.at}. ${simStepName(s.step, locale)} (${x.stopped})`, null, s.stopped, null, null])

  await audit(session, 'stats.export', 'stats', null, { note: `${period.from} / ${period.to}` })
  const file = xlsxFromRows(rows, { sheet: x.sheets.stats, rtl: locale === 'ar', widths: [26, 46, 12, 12, 12, 12] })
  return new Response(new Uint8Array(file), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="statistiques-al-labina-${period.from}-${period.to}.xlsx"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
