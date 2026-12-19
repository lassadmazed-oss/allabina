import Link from 'next/link'
import { Chips, Empty, PageHead, Pill, Section, Table, btn } from '@/components/admin/kit'
import { closeMonthAction, removePointRuleAction, reopenMonthAction, savePointRuleAction } from '@/lib/actions/fariq-team'
import { requireStaff } from '@/lib/auth'
import {
  POINTS_MAX,
  POINTS_MIN,
  PRIZE_MAX,
  closableMonths,
  currentStars,
  freezeBoard,
  isFinishedMonth,
  isPeriod,
  monthKeyOf,
  monthName,
  monthStart,
  periodStart,
  ranking,
  shiftMonth,
  starsOf,
  summarize,
  tunisWhen,
  type BoardRow,
  type Period,
} from '@/lib/fariq-team'
import { getActivity, getClosedMonths, getPointRules, getTeamMembers } from '@/lib/fariq-team-queries'
import { fillText, formatNumber, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { espAdmin } from '@/lib/i18n/esp-admin'
import { fariqTeamDict } from '@/lib/i18n/fariq-team'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: fariqTeamDict(toLocale((await params).locale)).points.title }
}

/**
 * «النقاط والترتيب» (Saif، 12/12/2026: «give me the point system»، اختار «نقاط + البريم»): الترتيب متاع الفترة
 * (الشهر بالعادة) للفريق الكلّ — يحفّز — وتحتو القواعد: فعل ← نقاط. المدير (staff.manage) يبدّل، يزيد، ولّا ينحّي.
 *
 * «نجم الشهر» (19/12/2026، «ابنيها بالنصيحتين»): `?m=YYYY-MM` يوري ترتيب شهر وفى — المسجّل كان تسكّر، ولّا المحسوب
 * توّا كان مازال. المدير يسكّر بيدّو؛ نجوم الشهر اللي فات ياخذو شارة طول الشهر هذا.
 */
export default async function TeamPointsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ p?: string; m?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const d = fariqTeamDict(locale)
  const session = await requireStaff(locale)
  const canManage = session.permissions.has('staff.manage')
  const period: Period = isPeriod(sp.p) && sp.p !== 'today' ? sp.p : 'month'
  const month = isFinishedMonth(sp.m) ? sp.m : null
  const [members, rules, closed] = await Promise.all([getTeamMembers(), getPointRules(), getClosedMonths()])
  const frozen = month ? closed.find((c) => c.ym === month) : undefined
  let board: BoardRow[]
  let badge: Set<string>
  if (frozen) {
    board = frozen.board
    badge = new Set(frozen.stars)
  } else {
    const rows = await getActivity(
      month ? monthStart(month) : periodStart(period),
      members.map((m) => m.id),
      month ? monthStart(shiftMonth(month, 1)) : undefined
    )
    board = freezeBoard(ranking(members, summarize(rows, rules)))
    badge = month ? new Set<string>() : currentStars(closed)
  }
  const lastMonth = shiftMonth(monthKeyOf(), -1)
  const closable = closableMonths(closed.map((c) => c.ym))
  const latestClosed = closed[0]?.ym
  const labels = { ...(t.journal.actions as Record<string, string>), ...espAdmin(locale).journal } as Record<string, string>
  const labelOf = (a: string) => labels[a] ?? a
  const ruled = new Set(rules.map((r) => r.action))
  const choices = Object.keys(labels)
    .filter((a) => /^[a-z_]+\.[a-z_.]+$/.test(a) && !ruled.has(a))
    .sort((a, b) => labelOf(a).localeCompare(labelOf(b), locale))
  const path = `/${locale}/admin/equipe/points`
  const ok = sp.ok ? d.ok[sp.ok] : undefined
  const err = sp.err ? (d.err[sp.err] ?? d.err.failed) : undefined

  return (
    <>
      <PageHead title={d.points.title} sub={d.points.sub}>
        <Chips
          label={d.points.board}
          items={[
            ...(['week', 'month', 'quarter'] as const).map((p) => ({ href: `${path}?p=${p}`, label: d.periods[p], on: !month && p === period })),
            ...[...new Set([lastMonth, ...(month ? [month] : [])])].map((ym) => ({ href: `${path}?m=${ym}`, label: monthName(ym, locale), on: ym === month })),
          ]}
        />
      </PageHead>
      {err ? (
        <p className="ak-notice ak-notice--bad" role="alert">
          {err}
        </p>
      ) : ok ? (
        <p className="ak-notice ak-notice--ok" role="status">
          {ok}
        </p>
      ) : null}

      <Section title={month ? fillText(d.stars.boardOf, { month: monthName(month, locale) }) : d.points.board} id="points-board">
        {month && (
          <p className={`mb-2 text-sm ${frozen ? 'font-semibold text-ink' : 'text-muted'}`}>
            {frozen ? (
              <>
                {d.stars.frozen} <span className="text-muted">{fillText(d.stars.closedOn, { date: ltr(tunisWhen(frozen.closed_at)) })}</span>
              </>
            ) : (
              d.stars.open
            )}
          </p>
        )}
        <Table
          cols={[
            { key: 'rank', label: d.activity.rank, phone: 'meta', width: '4.5rem' },
            { key: 'name', label: t.journal.who, phone: 'title' },
            { key: 'points', label: d.points.value, phone: 'sub', width: '7rem' },
            { key: 'actions', label: d.activity.actions, phone: 'meta', width: '6rem' },
          ]}
          rows={board.map((m) => ({
            key: m.id,
            // ترتيب شهر: «نشاطي» ما يعرفش الأشهر، فالرابط للفترات برك
            href: month ? undefined : `/${locale}/admin/equipe/activite?p=${period}&who=${m.id}`,
            tone: m.rank === 1 && m.points > 0 ? ('gold' as const) : undefined,
            cells: {
              rank: <span className="num font-bold">{formatNumber(m.rank)}</span>,
              name: (
                <>
                  <bdi className="font-semibold">{m.name}</bdi>
                  {badge.has(m.id) && (
                    <span className="ms-2">
                      <Pill tone="gold">{d.stars.badge}</Pill>
                    </span>
                  )}
                  {m.id === session.userId && <span className="ms-2 text-xs text-muted">({d.points.you})</span>}
                </>
              ),
              points: <b className="num text-brand">{formatNumber(m.points)}</b>,
              actions: <span className="num">{formatNumber(m.total)}</span>,
            },
          }))}
          empty={<Empty ai="trophy" title={d.points.noOne} />}
        />
      </Section>

      <Section title={d.stars.title} id="points-stars">
        <p className="mb-2 text-sm text-muted">{d.stars.sub}</p>
        {canManage &&
          (closable.length ? (
            <form id="month-close" action={closeMonthAction} className="mb-3 flex flex-wrap items-end gap-2 rounded-2xl border border-line bg-surface p-3">
              <input type="hidden" name="locale" value={locale} />
              <label className="grid gap-1 text-sm">
                <span className="font-semibold">{d.stars.month}</span>
                <select name="ym" required className="ui-input" defaultValue={month && closable.includes(month) ? month : closable[0]}>
                  {closable.map((ym) => (
                    <option key={ym} value={ym}>
                      {monthName(ym, locale)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid min-w-[14rem] flex-1 gap-1 text-sm">
                <span className="font-semibold">{d.stars.prize}</span>
                <input name="prize" type="text" maxLength={PRIZE_MAX} placeholder={d.stars.prizePlaceholder} className="ui-input" />
              </label>
              <button type="submit" className={btn('gold', 'sm')}>
                {d.stars.close}
              </button>
              <p className="w-full text-xs text-muted">
                {d.stars.closeHint} {d.stars.prizeHint}
              </p>
            </form>
          ) : (
            <p className="mb-3 text-sm text-muted">{d.stars.nothingToClose}</p>
          ))}
        <h3 className="mb-2 font-display text-base font-bold text-ink">{d.stars.history}</h3>
        <Table
          cols={[
            { key: 'month', label: d.stars.month, phone: 'meta', width: '9rem' },
            { key: 'stars', label: d.stars.badge, phone: 'title' },
            { key: 'points', label: d.points.value, phone: 'sub', width: '6rem' },
            { key: 'prize', label: d.stars.prize, phone: 'meta' },
            ...(canManage ? [{ key: 'op', label: '', phone: 'meta' as const, width: '12rem' }] : []),
          ]}
          rows={closed.map((c) => {
            const stars = starsOf(c.board).filter((r) => c.stars.includes(r.id))
            return {
              key: c.ym,
              href: `${path}?m=${c.ym}`,
              tone: stars.length ? ('gold' as const) : undefined,
              cells: {
                month: (
                  <>
                    <span className="font-semibold">{monthName(c.ym, locale)}</span>{' '}
                    <span className="text-xs text-muted">{fillText(d.stars.people, { n: c.board.length })}</span>
                  </>
                ),
                stars: stars.length ? (
                  <bdi className="font-semibold">{new Intl.ListFormat(locale, { type: 'conjunction' }).format(stars.map((r) => r.name))}</bdi>
                ) : (
                  <span className="text-muted">{d.stars.noStar}</span>
                ),
                points: stars.length ? <b className="num text-brand">{formatNumber(stars[0].points)}</b> : <span className="text-muted">—</span>,
                prize: c.prize ? <bdi>{c.prize}</bdi> : <span className="text-muted">—</span>,
                ...(canManage
                  ? {
                      op:
                        c.ym === latestClosed ? (
                          <form action={reopenMonthAction} title={d.stars.reopenHint}>
                            <input type="hidden" name="locale" value={locale} />
                            <input type="hidden" name="ym" value={c.ym} />
                            <button type="submit" className={btn('quiet', 'sm')}>
                              {d.stars.reopen}
                            </button>
                          </form>
                        ) : null,
                    }
                  : {}),
              },
            }
          })}
          empty={<Empty ai="medal" title={d.stars.none} />}
        />
      </Section>

      <Section title={d.points.rules} id="points-rules">
        <p className="mb-2 text-sm text-muted">{d.points.rulesSub}</p>
        <Table
          cols={[
            { key: 'action', label: d.points.action, phone: 'title' },
            { key: 'points', label: d.points.value, phone: 'sub', width: canManage ? '16rem' : '6rem' },
          ]}
          rows={rules.map((r) => ({
            key: r.action,
            cells: {
              action: (
                <>
                  <span className="font-semibold">{labelOf(r.action)}</span> <span className="num text-xs text-muted">{ltr(r.action)}</span>
                </>
              ),
              points: canManage ? (
                <span className="flex flex-wrap items-center gap-2">
                  <form action={savePointRuleAction} className="flex items-center gap-2">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="action" value={r.action} />
                    <input
                      name="points"
                      type="number"
                      inputMode="numeric"
                      min={POINTS_MIN}
                      max={POINTS_MAX}
                      step={1}
                      defaultValue={r.points}
                      aria-label={`${d.points.value} — ${labelOf(r.action)}`}
                      className="ui-input w-20 text-center"
                    />
                    <button type="submit" className={btn('line', 'sm')}>
                      {d.points.save}
                    </button>
                  </form>
                  <form action={removePointRuleAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="action" value={r.action} />
                    <button type="submit" className={btn('quiet', 'sm')}>
                      {d.points.remove}
                    </button>
                  </form>
                </span>
              ) : (
                <b className="num text-brand">{r.points > 0 ? `+${formatNumber(r.points)}` : ltr(String(r.points))}</b>
              ),
            },
          }))}
          empty={<Empty ai="medal" title={d.points.none} />}
        />
        {canManage && (
          <form id="points-add" action={savePointRuleAction} className="mt-3 flex flex-wrap items-end gap-2 rounded-2xl border border-line bg-surface p-3">
            <input type="hidden" name="locale" value={locale} />
            <label className="grid min-w-[14rem] flex-1 gap-1 text-sm">
              <span className="font-semibold">{d.points.pick}</span>
              <select name="action" required className="ui-input" defaultValue="">
                <option value="" disabled>
                  {d.points.pick}
                </option>
                {choices.map((a) => (
                  <option key={a} value={a}>
                    {labelOf(a)}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              <span className="font-semibold">{d.points.value}</span>
              <input name="points" type="number" inputMode="numeric" min={POINTS_MIN} max={POINTS_MAX} step={1} required defaultValue={1} className="ui-input w-24 text-center" />
            </label>
            <button type="submit" className={btn('gold', 'sm')}>
              {d.points.add}
            </button>
            <p className="w-full text-xs text-muted">{fillText(d.points.hint, { min: ltr(String(POINTS_MIN)), max: formatNumber(POINTS_MAX) })}</p>
          </form>
        )}
        <p className="mt-3 text-sm">
          <Link href={`/${locale}/admin/equipe/activite?p=${period}`} className="font-semibold text-brand underline underline-offset-4">
            {session.permissions.has('staff.read') || session.permissions.has('audit.read') ? d.nav.activity : d.nav.myActivity}
          </Link>
        </p>
      </Section>
    </>
  )
}
