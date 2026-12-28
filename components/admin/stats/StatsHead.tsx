import { btn, Chips, PageHead, Tabs } from '@/components/admin/kit'
import { formatDate, fillText } from '@/lib/format'
import type { Locale } from '@/lib/i18n'
import { statsTexts } from '@/lib/i18n/v4/statistiques'
import { comparable, PERIODS, type StatsPeriod } from '@/lib/stats'
import { hourOf } from '@/lib/stats-labels'
import '@/styles/v4/statistiques.css'

/** رابط يحمل الفترة (7 أيّام هي العادية: بلا «?») */
export function periodHref(path: string, period: Pick<StatsPeriod, 'key' | 'from' | 'to'>): string {
  if (period.key === '7') return path
  const q = new URLSearchParams({ p: period.key })
  if (period.key === 'custom') {
    q.set('from', period.from)
    q.set('to', period.to)
  }
  return `${path}?${q.toString()}`
}

/** راس «الإحصائيات»: الأقسام الثلاثة، ومعاهم الفترة (إلّا «الناس الكلّ»: القائمة كاملة) */
export default function StatsHead({
  locale,
  tab,
  period,
  since,
  until,
  excel,
  children,
}: {
  locale: Locale
  tab: 'visits' | 'path' | 'people'
  period?: StatsPeriod
  /** أوّل نهار تسجّل */
  since?: string | null
  /** الفترة تكمل اليوم: المقارنة وقفت في نفس الساعة هذي */
  until?: Date | null
  excel: string
  children?: React.ReactNode
}) {
  const x = statsTexts(locale)
  const base = `/${locale}/admin/statistiques`
  const paths = { visits: base, path: `${base}/parcours`, people: `${base}/gens` }
  const here = paths[tab]
  const to = (path: string) => (period ? periodHref(path, period) : path)
  const sub = !period
    ? undefined
    : since === null
      ? x.notYet
      : since === undefined
        ? undefined
        : comparable(since, period.prevFrom)
          ? tab !== 'visits' // المقارنة في «الزوّار» برك
            ? undefined
            : fillText(until ? (period.key === 'today' ? x.beforeToday : x.beforeHour) : x.before, {
                from: formatDate(period.prevFrom),
                to: formatDate(period.prevTo),
                h: until ? hourOf(until.toISOString()) : '',
              })
          : fillText(x.since, { d: formatDate(since) })
  return (
    <PageHead
      title={x.title}
      sub={sub}
      action={
        <a href={excel} download className={btn('line', 'sm')} title={tab === 'people' ? x.excelPeople : x.excelTitle}>
          {x.excel}
        </a>
      }
    >
      <div className="st-head">
        <Tabs
          label={x.tabsLabel}
          items={(['visits', 'path', 'people'] as const).map((k) => ({ href: k === 'people' ? paths.people : to(paths[k]), label: x.tabs[k], on: k === tab }))}
        />
        {period && (
          <div className="st-period">
            <Chips
              label={x.periodsLabel}
              items={PERIODS.map((k) => ({
                href: periodHref(here, k === 'custom' ? { key: k, from: period.from, to: period.to } : { key: k, from: '', to: '' }),
                label: x.periods[k],
                on: period.key === k,
              }))}
            />
            {period.key === 'custom' && (
              <form className="st-dates" action={here}>
                <input type="hidden" name="p" value="custom" />
                <input type="date" name="from" defaultValue={period.from} aria-label={x.from} dir="ltr" required />
                <input type="date" name="to" defaultValue={period.to} aria-label={x.to} dir="ltr" required />
                <button type="submit" className={btn('line', 'sm')}>
                  {x.show}
                </button>
              </form>
            )}
          </div>
        )}
        {children}
      </div>
    </PageHead>
  )
}
