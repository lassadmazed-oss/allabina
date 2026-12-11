import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { Btn, Empty, PageHead, Pill, Section } from '@/components/admin/kit'
import { CostCard, JarCard, primeMoney, primeRound } from '@/components/admin/prime/PrimeCards'
import QuarterNav from '@/components/admin/prime/QuarterNav'
import { requireStaff } from '@/lib/auth'
import { dayText } from '@/lib/fariq'
import { fillText, formatNumber } from '@/lib/format'
import { toLocale } from '@/lib/i18n'
import { primeDict } from '@/lib/i18n/prime'
import { MONEY_SOURCES, PRIME_COUNTERS, primeRoles, quarterBoard, quarterFromKey, quarterWindow } from '@/lib/prime'
import { getPrimeBoard, getPrimeQuarter } from '@/lib/prime-queries'
import { tunisToday } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: primeDict(toLocale((await params).locale)).qTitle }
}

/**
 * «البريم في الثلاثي» — القطعة 1 (11/12/2026، Saif: «ابدا بالقطعة 1 بالاقتراحات هذي»). من اللي صار فعلاً: الفواتير
 * الخالصة، دفعات الحرفاء، الزيارات، القصص المقبولة والرابورات المأكّدة، على «قواعد البريم» الماشية. تقديري: الكشف
 * والخلاص في القطعة 3. قبل نهار البداية (الإعدادات) الثلاثي «تجربة».
 */
export default async function PrimeQuarterPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ q?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const d = primeDict(locale)
  const session = await requireStaff(locale, 'staff.read')
  const canManage = session.permissions.has('staff.manage')
  const today = tunisToday()
  const quarter = quarterFromKey(sp.q, today)
  const { rules, settings } = await getPrimeBoard()

  const team = `/${locale}/admin/equipe`
  const path = `${team}/primes/trimestre`
  const dt = (m: number) => primeMoney(m, locale)
  const dtRound = (m: number) => primeRound(m, locale)
  const roles = primeRoles(rules)
  const roleName = (ar: string | null) => (ar ? (locale === 'fr' && roles.find((r) => r.ar === ar)?.fr) || ar : null)
  const win = quarterWindow(quarter, settings.starts_on, today)

  const head = (
    <>
      <PageHead
        back={{ href: `${team}/primes`, label: d.title }}
        title={d.qTitle}
        sub={d.qSub}
        action={
          <Btn href={`${team}/primes/simulateur`} kind="line" ai="calculator">
            {d.simulator}
          </Btn>
        }
      />
      <QuarterNav quarter={quarter} today={today} path={path} locale={locale} d={d} running={win?.running ? fillText(d.runningTo, { d: dayText(today) }) : null} />
    </>
  )
  if (!win) {
    return (
      <>
        {head}
        <Empty ai="stopwatch" title={d.notStarted} />
      </>
    )
  }

  const data = await getPrimeQuarter(win.from, win.to)
  const board = quarterBoard(rules, settings, { people: data.people, totals: data.totals })
  const rows = [...board.rows].sort((a, b) => b.grand - a.grand || a.person.name.localeCompare(b.person.name))
  const noRole = rows.filter((r) => !r.person.role)
  const hasManual = rules.some((r) => r.active && r.source === 'activity' && r.counter === 'manual')
  const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + f(r), 0)
  const collected = MONEY_SOURCES.reduce((s, k) => s + data.totals[k], 0)
  const sep = locale === 'fr' ? ', ' : '، '

  const moneyCell = (m: Partial<Record<(typeof MONEY_SOURCES)[number], number>>) => {
    const parts = MONEY_SOURCES.filter((k) => (m[k] ?? 0) > 0)
    if (!parts.length) return <span className="text-muted">—</span>
    return parts.map((k) => (
      <span key={k} className="block whitespace-nowrap">
        <span className="text-xs text-muted">{d.sourceShort[k]}</span> <span className="num">{dtRound(m[k] ?? 0)}</span>
      </span>
    ))
  }
  const activityCell = (c: Partial<Record<(typeof PRIME_COUNTERS)[number], number>>) => {
    const parts = PRIME_COUNTERS.filter((k) => (c[k] ?? 0) > 0)
    if (!parts.length) return <span className="text-muted">—</span>
    return parts.map((k) => (
      <span key={k} className="block whitespace-nowrap">
        {fillText(d.units[k], { n: formatNumber(c[k] ?? 0) })}
      </span>
    ))
  }

  return (
    <>
      {head}
      {win.trial ? (
        <p className="ak-notice mb-3">{fillText(d.trialBanner, { date: dayText(settings.starts_on) })}</p>
      ) : win.from > quarter.from ? (
        <p className="ak-notice mb-3">{fillText(d.partialBanner, { date: dayText(win.from) })}</p>
      ) : null}

      <Section id="collected" title={d.collected}>
        <ul className="grid gap-2 @xl:grid-cols-2 @3xl:grid-cols-4">
          {MONEY_SOURCES.map((k) => (
            <li key={k} className="rounded-xl border border-line bg-surface px-3 py-2">
              <span className="block text-xs text-muted">{d.sourceShort[k]}</span>
              <span className="text-lg font-bold text-ink">{dt(data.totals[k])}</span>
            </li>
          ))}
          <li className="rounded-xl border border-gold bg-gold-soft px-3 py-2">
            <span className="block text-xs text-ink-soft">{d.qTotal}</span>
            <span className="text-lg font-extrabold text-ink">{dt(collected)}</span>
            <AmountWords amount={collected / 1000} locale={locale} />
          </li>
        </ul>
      </Section>

      <Section id="people" title={fillText(d.quarterName[quarter.q], { y: quarter.year })}>
        {rows.length === 0 ? (
          <p className="text-sm text-muted">{d.noTeam}</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full min-w-[46rem] text-sm">
              <thead>
                <tr>
                  <th className="ui-th">{d.qCols.person}</th>
                  <th className="ui-th">{d.qCols.money}</th>
                  <th className="ui-th">{d.qCols.activity}</th>
                  <th className="ui-th text-end">{d.qCols.bonus}</th>
                  <th className="ui-th text-end">{d.qCols.jar}</th>
                  <th className="ui-th text-end">{d.qCols.total}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.person.id} id={`person-${r.person.id}`}>
                    <td className="ui-td">
                      <Link href={`${team}/${r.person.id}`} className="font-semibold text-ink underline-offset-4 hover:underline">
                        <bdi>{r.person.name}</bdi>
                      </Link>
                      <span className="block text-xs text-muted">
                        {r.person.role ? <bdi>{roleName(r.person.role)}</bdi> : <span className="text-warn">{d.noRole}</span>}
                        {' · '}
                        {fillText(d.daysOf, { n: formatNumber(r.person.days) })}
                      </span>
                    </td>
                    <td className="ui-td">{moneyCell(r.person.money)}</td>
                    <td className="ui-td">{activityCell(r.person.counts)}</td>
                    <td className="ui-td num text-end">{dt(r.total)}</td>
                    <td className="ui-td num text-end">{board.jar.released ? dt(r.jarShare) : <span className="text-muted">—</span>}</td>
                    <td className="ui-td text-end">
                      <span className="num font-bold text-ink">{dt(r.grand)}</span>
                      <AmountWords amount={r.grand / 1000} locale={locale} />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th className="ui-th" colSpan={3}>
                    {d.qTotal}
                  </th>
                  <th className="ui-th num text-end">{dt(sum((r) => r.total))}</th>
                  <th className="ui-th num text-end">{dt(sum((r) => r.jarShare))}</th>
                  <th className="ui-th num text-end">{dt(sum((r) => r.grand))}</th>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        {noRole.length ? (
          <div className="ak-notice mt-3 text-sm">
            <p>{fillText(d.noRoleWarn, { n: formatNumber(noRole.length) })}</p>
            <p className="mt-1 font-semibold">
              {noRole.map((r, i) => (
                <span key={r.person.id}>
                  {i ? sep : ''}
                  <bdi>{r.person.name}</bdi>
                </span>
              ))}
            </p>
            {canManage ? (
              <p className="mt-2">
                <Btn href={`${team}/fonctions`} kind="line" size="sm">
                  {d.fixPositions}
                </Btn>
              </p>
            ) : null}
          </div>
        ) : null}
        {data.withoutFile.length ? (
          <div className="ak-notice mt-3 text-sm">
            <p>{d.withoutFileWarn}</p>
            <p className="mt-1 font-semibold">
              {data.withoutFile.map((u, i) => (
                <span key={u.id}>
                  {i ? sep : ''}
                  <bdi>{u.name}</bdi>
                </span>
              ))}
            </p>
          </div>
        ) : null}
      </Section>

      <div className="grid gap-4 @3xl:grid-cols-2">
        <JarCard
          total={board.jar.total}
          collected={board.jar.collected}
          goal={board.jar.goal}
          locale={locale}
          d={d}
          message={
            board.jar.heads === 0
              ? d.jarNobody
              : board.jar.released
                ? fillText(settings.jar_split === 'days' ? d.jarReleasedDays : d.jarReleased, {
                    n: formatNumber(board.jar.heads),
                    each: dt(Math.round(board.jar.total / board.jar.heads)),
                  })
                : fillText(d.jarDeferred, { remaining: dtRound(board.jar.goal - board.jar.collected) })
          }
        />
        <CostCard cost={board.cost} settings={settings} locale={locale} d={d} />
      </div>

      <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
        <Pill tone="info">{d.mineEstimate}</Pill>
        {d.estimateNote}
        {hasManual ? ` ${d.manualLater}` : ''}
      </p>
    </>
  )
}
