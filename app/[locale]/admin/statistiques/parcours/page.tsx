import Fit from '@/components/admin/kit/Fit'
import { share } from '@/components/admin/stats/Bars'
import StatsHead, { periodHref } from '@/components/admin/stats/StatsHead'
import { requireStaff } from '@/lib/auth'
import { fillText, formatNumber } from '@/lib/format'
import { toLocale } from '@/lib/i18n'
import { statsTexts } from '@/lib/i18n/v4/statistiques'
import { tunisToday } from '@/lib/sites'
import { bizCount, funnelOf, rowOf, simSteps, statsPeriod } from '@/lib/stats'
import { loadStats } from '@/lib/stats-data'
import { simStepName } from '@/lib/stats-labels'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: statsTexts(toLocale((await params).locale)).tabs.path }
}

/** «الطريق للمطلب» (23/12/2026): من الزيارة للمطلب، ووين يوقفو الناس في المحاكي */
export default async function StatisticsPathPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ p?: string; from?: string; to?: string }> }) {
  const locale = toLocale((await params).locale)
  const period = statsPeriod(await searchParams, tunisToday())
  await requireStaff(locale, 'stats.read')
  const x = statsTexts(locale)
  const base = `/${locale}/admin/statistiques`
  const now = await loadStats(period.from, period.to)

  const funnel = funnelOf(now)
  const peak = Math.max(1, ...funnel.map((s) => s.n))
  const steps = simSteps(now)
  const reach = Math.max(1, ...steps.map((s) => s.reached))
  const worst = steps.reduce<(typeof steps)[number] | null>((w, s) => (s.stopped > (w?.stopped ?? 0) ? s : w), null)
  const event = (k: string) => rowOf(now, 'event', k)?.visitors ?? 0
  const acts: [keyof typeof x.act, number][] = [
    ['calc_home', event('calc_home')],
    ['call', event('call')],
    ['whatsapp', event('whatsapp')],
    ['email', event('email')],
    ['consultation', bizCount(now, 'consultation')],
    ['lead', bizCount(now, 'lead')],
    ['card', bizCount(now, 'card')],
  ]

  return (
    <>
      <StatsHead locale={locale} tab="path" period={period} since={now.since} excel={periodHref(`${base}/export`, period)} />
      <Fit className="st-box" label={x.tabs.path}>
        <div className="st-grid">
          <section id="stats-funnel" className="st-panel st-panel--wide">
            <h2 className="st-h">
              {x.funnel} <small>{x.funnelHint}</small>
            </h2>
            <ol className="st-funnel">
              {funnel.map((s, i) => (
                <li key={s.key}>
                  <span className="st-funnel-at num" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span className="st-bar-name">{x.steps[s.key]}</span>
                  <b className="num">{formatNumber(s.n)}</b>
                  <span className="st-bar-pct num">{i === 0 ? '' : s.share === null ? '—' : share(s.n, funnel[0].n)}</span>
                  <span className="st-track" aria-hidden="true">
                    <span style={{ inlineSize: `${s.n > 0 ? Math.max(1.5, (s.n / peak) * 100) : 0}%` }} />
                  </span>
                </li>
              ))}
            </ol>
          </section>
          <section id="stats-acts" className="st-panel">
            <h2 className="st-h">{x.acts}</h2>
            <dl className="st-facts">
              {acts.map(([k, n]) => (
                <div key={k}>
                  <dt>{x.act[k]}</dt>
                  <dd className="num">{formatNumber(n)}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section id="stats-sim" className="st-panel st-panel--full">
            <h2 className="st-h">
              {x.sim} <small>{x.simHint}</small>
            </h2>
            {steps.length === 0 ? (
              <p className="st-none">{x.simNone}</p>
            ) : (
              <>
                {worst && <p className="st-say">{fillText(x.simWorst, { n: worst.at, t: simStepName(worst.step, locale), x: formatNumber(worst.stopped) })}</p>}
                <ol className="st-sim">
                  {steps.map((s) => (
                    <li key={s.step} className={s === worst ? 'is-worst' : undefined}>
                      <span className="st-funnel-at num" aria-hidden="true">
                        {s.at}
                      </span>
                      <span className="st-bar-name">{simStepName(s.step, locale)}</span>
                      <span className="st-sim-n">
                        {x.reached} <b className="num">{formatNumber(s.reached)}</b>
                      </span>
                      <span className="st-sim-n">
                        {x.stopped} <b className="num">{formatNumber(s.stopped)}</b>
                      </span>
                      <span className="st-track" aria-hidden="true">
                        <span style={{ inlineSize: `${Math.max(1.5, (s.reached / reach) * 100)}%` }}>
                          <i style={{ inlineSize: `${s.reached > 0 ? Math.min(100, (s.stopped / s.reached) * 100) : 0}%` }} />
                        </span>
                      </span>
                    </li>
                  ))}
                </ol>
                <p className="st-legend">
                  <span>
                    <i className="st-key" aria-hidden="true" /> {x.reached}
                  </span>
                  <span>
                    <i className="st-key is-stop" aria-hidden="true" /> {x.stopped}
                  </span>
                </p>
              </>
            )}
          </section>
        </div>
      </Fit>
    </>
  )
}
