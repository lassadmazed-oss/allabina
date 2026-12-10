import Link from 'next/link'
import { btn, Count, Empty, Ic3d, Search } from '@/components/admin/kit'
import { fillText, formatDate, formatNumber } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import type { TodayTask } from '@/lib/today-queue'
import { LATE_DAYS, TEAM_AI, daysSince, lineText, lineVerb, sinceLabel, splitNow } from './lines'

/**
 * «توّا» (order F, owner 07/12/2026: "10 or 100 times easier"; rule F6.1), the admin home:
 * - Search on top (name or ref): the fastest way into a file.
 * - A big number, then one line per thing to do (for approval first, the oldest on top). A line = who or what + what to do
 *   + since when + one verb; the whole line is one tap. Only the first line is gold.
 * - Saturday's pay is a line (money people); what waits on someone else is folded under «عند غيرك».
 * - Gone from the first screen: hello, date, role sentence, team chips, the 3 counters, the pay and partner cards (their
 *   lines are in the list; the amounts live on «كشف»). The old numbers stay folded at the bottom; the task mode is a link.
 */
export function NowBody({
  tasks,
  today,
  t,
  locale,
  searchIn,
  pay,
  numbers,
}: {
  tasks: readonly TodayTask[]
  /** YYYY-MM-DD, Tunis */
  today: string
  t: Dict
  locale: Locale
  /** the list the search opens; null = no search for this account */
  searchIn: string | null
  /** Saturday's pay line (streamed), or null */
  pay?: React.ReactNode
  /** the old numbers (streamed), folded at the bottom, or null */
  numbers?: React.ReactNode
}) {
  const v = t.v4admin
  const n = v.now
  const { now, wait } = splitNow(tasks)
  return (
    <>
      <h1 className="sr-only">{v.nav.today}</h1>
      {searchIn ? <Search action={searchIn} q="" placeholder={n.search} label={n.searchLabel} /> : null}

      <section id="today-list" className="ak-now" aria-labelledby="today-count">
        {now.length === 0 ? (
          <Empty ai="medal" title={<span id="today-count">{n.none}</span>} />
        ) : (
          <>
            <p id="today-count" className="ak-now-count">
              <b className="num">{formatNumber(now.length)}</b>
              <span>{now.length === 1 ? n.waitingOne : n.waiting}</span>
            </p>
            <ul className="ak-now-list">
              {now.map((x, i) => (
                <NowLine key={x.key} x={x} first={i === 0} today={today} t={t} />
              ))}
            </ul>
          </>
        )}
        {pay}
        {wait.length > 0 ? (
          <details className="ak-fold ak-now-wait">
            <summary>
              {n.others} <Count n={wait.length} tone="ink" />
            </summary>
            <ul className="ak-now-list">
              {wait.map((x) => (
                <NowLine key={x.key} x={x} first={false} today={today} t={t} />
              ))}
            </ul>
          </details>
        ) : null}
      </section>

      <div className="ak-now-foot">
        {numbers ? (
          <details id="today-numbers" className="ak-fold">
            <summary>{t.admin3.today.numbers}</summary>
            <div>{numbers}</div>
          </details>
        ) : null}
        <Link href={`/${locale}/tache`} className="ak-now-quiet" prefetch={false}>
          {t.tache.openTaskMode}
        </Link>
      </div>
    </>
  )
}

/** one line: the whole line opens the screen; the verb is the only button, gold on the first line */
export function NowLine({ x, first, today, t }: { x: TodayTask; first: boolean; today: string; t: Dict }) {
  const { main, sub } = lineText(x, t.v4admin.now)
  const days = daysSince(x.since, today)
  const since = sinceLabel(days, t.v4admin.now)
  return (
    <li>
      <Link href={x.href} prefetch={false} className="ak-now-line" data-first={first ? '' : undefined} data-task={x.key} data-bucket={x.bucket} data-team={x.team}>
        <span className="ak-now-ic">
          <Ic3d name={TEAM_AI[x.team]} size={30} />
        </span>
        <span className="ak-now-tx">
          <b>
            <span>{main}</span>
            <Count n={x.n} />
          </b>
          {sub || since ? (
            <small>
              {sub}
              {sub && since ? ' · ' : null}
              {since ? <em data-late={days !== null && days >= LATE_DAYS ? '' : undefined}>{since}</em> : null}
            </small>
          ) : null}
        </span>
        <span className={btn(first ? 'gold' : 'line', 'sm')}>{lineVerb(x, t.v4admin.now)}</span>
      </Link>
    </li>
  )
}

/** Saturday's pay, all sites together, as one more line (the amounts are on «كشف»); nothing when no one worked */
export function PayLineView({ pay, t, href }: { pay: { saturday: string; workers: number; sites: number }; t: Dict; href: string }) {
  const w = t.v4admin.today
  if (pay.workers === 0) return null
  return (
    <ul className="ak-now-list">
      <li>
        <Link href={href} prefetch={false} className="ak-now-line" data-task="pay">
          <span className="ak-now-ic">
            <Ic3d name="wallet" size={30} />
          </span>
          <span className="ak-now-tx">
            <b>
              <span>{w.pay.replace('{date}', formatDate(pay.saturday))}</span>
            </b>
            <small>{fillText(w.payWho, { w: formatNumber(pay.workers), s: formatNumber(pay.sites) })}</small>
          </span>
          <span className={btn('line', 'sm')}>{t.v4admin.now.see}</span>
        </Link>
      </li>
    </ul>
  )
}
