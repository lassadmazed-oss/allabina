import Link from 'next/link'
import { Empty } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import Bars, { share, type BarRow } from '@/components/admin/stats/Bars'
import Columns from '@/components/admin/stats/Columns'
import KeepFresh from '@/components/admin/stats/KeepFresh'
import StatsHead, { periodHref } from '@/components/admin/stats/StatsHead'
import { requireStaff } from '@/lib/auth'
import { fillText, formatDate, formatNumber, formatPercent } from '@/lib/format'
import { toLocale } from '@/lib/i18n'
import { statsTexts } from '@/lib/i18n/v4/statistiques'
import { tunisToday } from '@/lib/sites'
import { barsOf, bizCount, change, comparable, cutLastDay, rowOf, rowsOf, sameHourBefore, statsPeriod, totals } from '@/lib/stats'
import { governorateNames, itemNames, loadDayUntil, loadNow, loadStats } from '@/lib/stats-data'
import { duration, hourOf, pageName, placeName, shortDay, sourceName } from '@/lib/stats-labels'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: statsTexts(toLocale((await params).locale)).title }
}

/**
 * «الإحصائيات» (سيف، 23/12/2026: «i want a full statistics page with analytics, all the data of the website visitors»):
 * قدّاش دخل، منين جا، شنوّة شاف، باش وبأنهي وقت، وشكون توّا. صلاحيتها وحدها (stats.read): المدير العامّ.
 */
export default async function StatisticsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ p?: string; from?: string; to?: string }> }) {
  const locale = toLocale((await params).locale)
  const today = tunisToday()
  const period = statsPeriod(await searchParams, today)
  await requireStaff(locale, 'stats.read')
  const x = statsTexts(locale)
  const here = `/${locale}/admin/statistiques`

  // اليوم مازال ما كملش: آخر نهار في الفترة اللي قبلها يتقصّ في نفس الساعة
  const until = sameHourBefore(period, today, Date.now())
  const [now, beforeAll, lastDay, live, places] = await Promise.all([
    loadStats(period.from, period.to),
    loadStats(period.prevFrom, period.prevTo),
    until ? loadDayUntil(until) : null,
    loadNow(),
    governorateNames(locale),
  ])
  const before = cutLastDay(beforeAll, lastDay)
  const sum = totals(now)
  const old = totals(before)
  const compare = comparable(now.since, period.prevFrom)
  const items = rowsOf(now, 'item')
  const shown = items.slice(0, 66)
  const names = await itemNames([...shown.map((r) => r.key), ...live.people.flatMap((p) => (p.page && p.item ? [`${p.page} ${p.item}`] : []))], locale)

  const visitSeconds = (s: typeof sum) => (s.visits > 0 ? s.seconds / s.visits : 0)
  /** الفرق على الفترة اللي قبلها: السهم يقول طلع ولّا هبط، بلا لون */
  const delta = (n: number, then: number, ok: boolean) => {
    const c = ok ? change(n, then) : null
    return c === null ? null : c === 0 ? '=' : `${c > 0 ? '▲' : '▼'} ${formatPercent(Math.abs(c))}`
  }
  const accounts = bizCount(now, 'account')
  const requests = bizCount(now, 'request')
  const calls = bizCount(now, 'call_me')
  const kpis: { key: string; label: string; value: string; hint?: string; also?: string; delta: string | null }[] = [
    { key: 'visitors', label: x.kpi.visitors, value: formatNumber(sum.visitors), hint: x.kpi.visitorsHint, delta: delta(sum.visitors, old.visitors, compare) },
    { key: 'visits', label: x.kpi.visits, value: formatNumber(sum.visits), delta: delta(sum.visits, old.visits, compare) },
    { key: 'views', label: x.kpi.views, value: formatNumber(sum.views), delta: delta(sum.views, old.views, compare) },
    { key: 'time', label: x.kpi.time, value: duration(visitSeconds(sum), locale), hint: x.kpi.timeHint, delta: delta(visitSeconds(sum), visitSeconds(old), compare) },
    // هاذم من جداولهم: موجودين من قبل ما يبدا التسجيل
    { key: 'accounts', label: x.kpi.accounts, value: formatNumber(accounts), delta: delta(accounts, bizCount(before, 'account'), true) },
    { key: 'requests', label: x.kpi.requests, value: formatNumber(requests), also: calls > 0 ? fillText(x.kpi.callMe, { n: formatNumber(calls) }) : undefined, delta: delta(requests, bizCount(before, 'request'), true) },
  ]

  const { size, bars } = barsOf(now.days, period.from, period.to)
  const columns = bars.map((b) => ({
    key: b.from,
    n: b.visitors,
    label: shortDay(b.to),
    tip: fillText(x.dayTip, { d: b.from === b.to ? formatDate(b.to) : `${formatDate(b.from)} ← ${formatDate(b.to)}`, n: formatNumber(b.visitors), v: formatNumber(b.views) }),
    href: b.visitors > 0 && bars.length > 1 ? periodHref(here, { key: 'custom', from: b.from, to: b.to }) : undefined,
  }))
  const hours = Array.from({ length: 24 }, (_, h) => {
    const key = String(h).padStart(2, '0')
    const n = rowOf(now, 'hour', key)?.visits ?? 0
    return { key, n, label: String(h), tip: fillText(x.hourTip, { h: String(h), n: formatNumber(n) }) }
  })

  const list = (dim: string, name: (key: string) => React.ReactNode): BarRow[] => rowsOf(now, dim).map((r) => ({ key: r.key, name: name(r.key), n: r.visitors }))
  const itemName = (key: string) => {
    const [page, item] = [key.slice(0, key.indexOf(' ')), key.slice(key.indexOf(' ') + 1)]
    return (
      <>
        <bdi>{names.get(key) ?? item}</bdi> <small>{pageName(page, locale)}</small>
      </>
    )
  }
  const habit = (n: number) => `${formatNumber(n)} · ${share(n, sum.visits)}`
  const habits: [string, string][] = [
    [x.onePage, habit(rowOf(now, 'depth', 'one')?.visits ?? 0)],
    [x.morePages, habit(rowOf(now, 'depth', 'more')?.visits ?? 0)],
    [x.withAccount, habit(rowOf(now, 'account', 'yes')?.visits ?? 0)],
    [x.inFrench, habit(rowOf(now, 'locale', 'fr')?.visits ?? 0)],
    [x.perVisit, sum.visits > 0 ? formatNumber(sum.views / sum.visits, 1) : '—'],
  ]

  return (
    <>
      <KeepFresh />
      <StatsHead locale={locale} tab="visits" period={period} since={now.since} until={lastDay?.known ? until : null} excel={periodHref(`${here}/export`, period)} />

      <dl id="stats-kpis" className="st-kpis">
        {kpis.map((k) => (
          <div key={k.key} title={k.hint}>
            <dt>{k.label}</dt>
            <dd className="num">{k.value}</dd>
            {k.delta && <dd className="st-delta num">{k.delta}</dd>}
            {k.also && <dd className="st-also">{k.also}</dd>}
          </div>
        ))}
      </dl>

      <Fit className="st-box" label={x.title}>
        <div className="st-grid">
          {sum.visits === 0 ? (
            <section className="st-panel st-panel--wide">
              <Empty ai="roadmap" title={now.since === null ? x.notYet : x.empty} text={now.since === null ? undefined : x.emptyHint} />
            </section>
          ) : (
            <section id="stats-days" className="st-panel st-panel--wide">
              <h2 className="st-h">{size === 1 ? x.days : size === 7 ? x.weeks : x.months}</h2>
              <Columns cols={columns} every={Math.max(1, Math.ceil(columns.length / 8))} label={x.days} tall />
            </section>
          )}

          <section id="stats-now" className="st-panel">
            <h2 className="st-h">
              <i className={`st-dot${live.count > 0 ? ' is-on' : ''}`} aria-hidden="true" />
              {x.online}{locale === 'fr' ? '\u00a0: ' : ': '}<b className="num">{formatNumber(live.count)}</b> <small>{x.onlineHint}</small>
            </h2>
            {live.people.length === 0 ? (
              <p className="st-none">{x.onlineNone}</p>
            ) : (
              <ul className="st-live">
                {live.people.map((p, i) => (
                  <li key={i}>
                    {p.user_id ? (
                      <Link href={`${here}/gens/u${p.user_id}`}>
                        <bdi>{p.name}</bdi>
                      </Link>
                    ) : (
                      <b>{x.someone}</b>
                    )}
                    <span>
                      {p.page ? pageName(p.page, locale) : ''}
                      {p.page && p.item && names.get(`${p.page} ${p.item}`) ? (
                        <>
                          {' '}
                          <bdi>{names.get(`${p.page} ${p.item}`)}</bdi>
                        </>
                      ) : null}
                    </span>
                    <small>
                      {x.device[p.device] ?? p.device}
                      {p.country ? ` · ${placeName(`${p.country}${p.region ? `:${p.region}` : ''}`, locale, places)}` : ''} · {sourceName(p.source, locale)} · <span className="num">{hourOf(p.started_at)}</span>
                    </small>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {sum.visits > 0 && (
            <>
              <section id="stats-sources" className="st-panel">
                <h2 className="st-h">{x.sources}</h2>
                <Bars rows={list('source', (k) => sourceName(k, locale))} whole={sum.visitors} more={x.all} />
              </section>
              <section id="stats-pages" className="st-panel">
                <h2 className="st-h">
                  {x.pages} <small>{x.visitorsCol}</small>
                </h2>
                <Bars
                  rows={rowsOf(now, 'page').map((r) => ({ key: r.key, name: pageName(r.key, locale), n: r.visitors, note: duration(r.views > 0 ? r.seconds / r.views : 0, locale) }))}
                  whole={sum.visitors}
                  more={x.all}
                />
              </section>
              <section id="stats-items" className="st-panel">
                <h2 className="st-h">{x.items}</h2>
                {items.length === 0 ? <p className="st-none">{x.itemsNone}</p> : <Bars rows={shown.map((r) => ({ key: r.key, name: itemName(r.key), n: r.visitors }))} whole={sum.visitors} more={x.all} />}
              </section>
              <section id="stats-places" className="st-panel">
                <h2 className="st-h">
                  {x.places} <small>{x.placesHint}</small>
                </h2>
                {rowsOf(now, 'place').length === 0 ? <p className="st-none">{x.unknownPlace}</p> : <Bars rows={list('place', (k) => placeName(k, locale, places))} whole={sum.visitors} more={x.all} />}
              </section>
              <section id="stats-devices" className="st-panel">
                <h2 className="st-h">{x.devices}</h2>
                <Bars rows={list('device', (k) => x.device[k] ?? k)} whole={sum.visitors} more={x.all} />
                <Bars rows={list('os', (k) => x.os[k] ?? k)} whole={sum.visitors} top={3} more={x.all} />
              </section>
              <section id="stats-hours" className="st-panel st-panel--fill">
                <h2 className="st-h">{x.hours}</h2>
                <Columns cols={hours} every={3} label={x.hours} />
              </section>
              <section id="stats-landings" className="st-panel">
                <h2 className="st-h">{x.landings}</h2>
                <Bars rows={list('landing', (k) => pageName(k, locale))} whole={sum.visitors} more={x.all} />
              </section>
              <section id="stats-browsers" className="st-panel">
                <h2 className="st-h">{x.browsers}</h2>
                <Bars rows={list('browser', (k) => x.browser[k] ?? k)} whole={sum.visitors} more={x.all} />
              </section>
              <section id="stats-habits" className="st-panel">
                <h2 className="st-h">{x.habits}</h2>
                <dl className="st-facts">
                  {habits.map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd className="num">{value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            </>
          )}
        </div>
      </Fit>
    </>
  )
}
