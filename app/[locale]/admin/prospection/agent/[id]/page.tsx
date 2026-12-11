import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { Btn, Chips, MoreItem, Notice, PageHead, Pill, Stat, Stats } from '@/components/admin/kit'
import MissionList from '@/components/admin/prospection/MissionList'
import { getOwnerNames } from '@/components/admin/areas/partners/data'
import { requireStaff } from '@/lib/auth'
import { displayPhone } from '@/lib/citizens'
import { isUuid } from '@/lib/form'
import { fillText, formatDate, formatNumber, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { prospectionBoardDict } from '@/lib/i18n/prospection-board'
import {
  DAILY_VISITS,
  RANGES,
  agentLog,
  isRange,
  missedToday,
  rangeStart,
  teamLines,
  tunisDayOf,
  tunisTimeOf,
  type BoardRow,
  type Range,
} from '@/lib/prospection-board'
import { getAgentEntries, getBoardEvents, getBoardRows } from '@/lib/prospection-board-queries'
import { isProspectStatus } from '@/lib/prospects'
import { byWhen, hourOf, missionState } from '@/lib/prospect-missions'
import { getAgentMissions } from '@/lib/prospect-missions-queries'
import { STORY_TONE } from '@/lib/prospect-stories'
import { getStoryCards } from '@/lib/prospect-stories-queries'
import { tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'
import '@/styles/v4/prospection-board.css'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: prospectionBoardDict(toLocale((await params).locale)).agent.kicker }
}

/**
 * صفحة العون التجاري (Saif 11/12/2026: «كل ادمينستراتور كوميرسيال يعني عون تجاري … نكتب يخرج لنا اسمه شنو عمل وشنو ما
 * عملش»). المدير (اللي يتابع الشركاء) يحلّها من «حصيلة الفريق» ولّا من البحث؛ العون يحلّ متاعو برك.
 * - «شنو عمل»: كلّ سطر كتبو في المدّة (زيارة، مكالمة، مرحلة…) بالساعة، والحسابات اللي تحلّو من الرابط متاعو.
 * - «شنو ما عملش اليوم»: شركاتو اللي جا نهارها وما تعدّاش عليها اليوم، واللي فات نهارها (موعد فات بلا زيارة) فوق.
 * - «مهام من الإدارة» (11/12/2026): اللي بعثهالو المدير وحالتها، وزرّ «أعطيه مهمّة».
 */
export default async function AgentPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ periode?: string; ok?: string; err?: string }>
}) {
  const { locale: raw, id } = await params
  const locale = toLocale(raw)
  const sp = await searchParams
  const session = await requireStaff(locale, 'suppliers.read')
  if (!isUuid(id)) notFound()
  if (!session.permissions.has('suppliers.followup') && session.userId !== id) redirect(`/${locale}/interdit`)

  const t = getDict(locale)
  const d = prospectionBoardDict(locale)
  const a = d.agent
  const base = `/${locale}/admin/prospection`
  const today = tunisToday()
  const range: Range = isRange(sp.periode) ? sp.periode : 'day'
  const since = rangeStart(range, today)

  const manager = session.permissions.has('suppliers.followup')
  const [{ data: person }, allRows, own, team, missions, stories] = await Promise.all([
    sb().from('users').select('id, full_name, kind').eq('id', id).maybeSingle(),
    getBoardRows(null),
    getAgentEntries(id, since),
    getBoardEvents(since),
    getAgentMissions(id, today, since),
    // قصص النجاح متاعو (11/12/2026)
    getStoryCards({ agentId: id }, 20),
  ])
  if (!person) notFound()
  const name = (person.full_name as string | null) || '—'

  const rows = allRows.filter((r) => r.owner_id === id)
  const cards = new Set(rows.map((r) => r.id))
  const byId = new Map<string, BoardRow>(allRows.map((r) => [r.id, r]))
  const owners = new Map(allRows.map((r) => [r.id, r.owner_id]))
  const figures = teamLines(team, owners).find((l) => l.userId === id) ?? { visits: 0, yes: 0, accounts: 0, refused: 0 }
  const log = agentLog(id, own, team, cards)
  // «اليوم» ديما على اليوم، مهما كانت المدّة: اللي كتبو اليوم يقصّ من القائمة
  const missed = missedToday(rows, range === 'day' ? own : own.filter((e) => tunisDayOf(e.created_at) === today), today)
  const visitedToday = range === 'day' ? figures.visits : new Set(own.filter((e) => e.kind === 'visit' && tunisDayOf(e.created_at) === today).map((e) => e.prospect_id)).size
  const left = Math.max(0, DAILY_VISITS - visitedToday)
  // المهام من الإدارة (11/12/2026): اللي نهارها في المدّة، واللي فاتت وما تعملتش مهما كان نهارها
  const nowHour = tunisTimeOf(new Date().toISOString())
  const missionList = missions.missions.filter((m) => m.due_on >= since || missionState(m, missions.touches, today, nowHour) === 'late').sort(byWhen)
  // «شنو ما عملش»: المهام اللي فاتت (نهارها فات، ولّا الرونديفو فات بساعة) فوق، من بعد شركاتو اللي جا نهارها
  const missedMissions = missions.missions.filter((m) => missionState(m, missions.touches, today, nowHour) === 'late').sort(byWhen)
  const missedCards = missed.filter((r) => !missedMissions.some((m) => m.prospect_id === r.id))
  const missedCount = missedMissions.length + missedCards.length
  const creators = missionList.length > 0 ? await getOwnerNames(missionList.map((m) => m.created_by ?? '')) : new Map<string, string>()

  const n = (v: number) => formatNumber(v)
  // French puts a narrow no-break space before «:»
  const colon = locale === 'fr' ? '\u202F: ' : ': '
  const href = (r: Range) => (r === 'day' ? `${base}/agent/${id}` : `${base}/agent/${id}?periode=${r}`)
  const stageName = (s: string | null) => (s && isProspectStatus(s) ? t.prospects.statuses[s] : s ?? '')
  const kindName = (k: string) => (t.prospects.contacts.kinds as Record<string, string>)[k] ?? k
  const outcomeName = (o: string | null) => (o ? ((t.prospects.contacts.outcomes as Record<string, string>)[o] ?? '') : '')
  const companyLink = (prospectId: string) => {
    const r = byId.get(prospectId)
    if (!r) return <span>—</span>
    return (
      <Link href={`${base}/${encodeURIComponent(r.ref)}`} prefetch={false}>
        <bdi>{r.company_name}</bdi>
      </Link>
    )
  }

  return (
    <>
      <PageHead
        back={{ href: manager ? `${base}?periode=${range}` : base, label: a.back }}
        kicker={a.kicker}
        title={<bdi>{name}</bdi>}
        action={
          manager ? (
            <Btn href={`${base}/mission?agent=${id}`} kind="gold" ai="megaphone" prefetch={false}>
              {d.mission.give}
            </Btn>
          ) : undefined
        }
        more={session.permissions.has('users.manage') ? <MoreItem href={`/${locale}/admin/utilisateurs/${id}`} ai="addressbook" label={a.account} /> : undefined}
        moreLabel={d.more}
        closeLabel={d.close}
      >
        <Chips label={d.team.title} items={RANGES.map((r) => ({ href: href(r), label: d.team.ranges[r], on: r === range }))} />
      </PageHead>

      <Stats label={name}>
        <Stat
          value={range === 'day' ? `${n(figures.visits)} / ${n(DAILY_VISITS)}` : n(figures.visits)}
          label={d.team.visits}
          hint={range === 'day' ? (left === 0 ? d.tiles.reached : fillText(a.short, { n: n(left) })) : d.team.ranges[range]}
          ai="factory"
          tone={range === 'day' && left > 0 ? 'gold' : undefined}
        />
        <Stat value={n(figures.yes)} label={d.team.yes} ai="handshake" />
        <Stat value={n(figures.accounts)} label={d.team.accounts} ai="shop" />
        <Stat value={n(missedCount)} label={a.missed} ai="stopwatch" tone={missedCount > 0 ? 'warn' : undefined} />
      </Stats>
      <Notice ok={sp.ok} err={sp.err} t={t} />

      {(manager || missionList.length > 0) && (
        <section className="apz-agent" aria-labelledby="apz-missions">
          <h2 id="apz-missions" className="apz-agent-h">
            {d.plan.titleOf} <span className="num">{n(missionList.length)}</span>
          </h2>
          {missionList.length === 0 ? (
            <p className="apz-empty">{d.plan.empty}</p>
          ) : (
            <MissionList
              data={missions}
              list={missionList}
              today={today}
              now={nowHour}
              locale={locale}
              d={d}
              names={creators}
              manage={manager}
              hrefOf={(m) =>
                manager ? `${base}/${encodeURIComponent(missions.companies.get(m.prospect_id)?.ref ?? '')}` : `/${locale}/tache/commercial?p=${m.prospect_id}`
              }
            />
          )}
        </section>
      )}

      {stories.length > 0 && (
        <section className="apz-agent" aria-labelledby="apz-stories">
          <h2 id="apz-stories" className="apz-agent-h">
            {d.story.section}{' '}
            <Pill tone="ok">{fillText(d.story.approvedCount, { n: n(stories.filter((st) => st.status === 'approved').length) })}</Pill>
          </h2>
          <ul className="apz-log">
            {stories.map((st) => (
              <li key={st.id}>
                <span className="apz-log-when num">{formatDate((st.sent_at ?? st.updated_at).slice(0, 10))}</span>
                <span className="apz-log-main">
                  <Link href={`${base}/histoires/${st.id}`} prefetch={false}>
                    <bdi>{st.company?.company_name ?? '—'}</bdi>
                  </Link>
                  {st.body && (
                    <span className="apz-log-note" dir="auto">
                      {st.body}
                    </span>
                  )}
                </span>
                <Pill tone={STORY_TONE[st.status]}>{d.story.statuses[st.status]}</Pill>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="apz-agent" aria-labelledby="apz-missed">
        <h2 id="apz-missed" className="apz-agent-h">
          {a.missed} <span className="num">{n(missedCount)}</span>
        </h2>
        <p className="apz-note">{a.missedHint}</p>
        {missedCount === 0 ? (
          <p className="apz-empty">{a.missedEmpty}</p>
        ) : (
          <ul className="apz-log">
            {missedMissions.map((m) => {
              const c = missions.companies.get(m.prospect_id)
              const hour = hourOf(m.due_time)
              return (
                <li key={`m-${m.id}`} className="is-late">
                  <span className="apz-log-when num">
                    <span>{hour ? ltr(hour) : d.plan.allDay}</span>
                    {m.due_on !== today && <span className="apz-log-day">{formatDate(m.due_on)}</span>}
                  </span>
                  <span className="apz-log-main">
                    {companyLink(m.prospect_id)}
                    <span className="apz-meta num">
                      {c ? ltr(c.ref) : ''}
                      {` · ${d.plan.titleOf}`}
                    </span>
                    {m.note && (
                      <span className="apz-log-note" dir="auto">
                        {m.note}
                      </span>
                    )}
                  </span>
                  <span className="apz-tag is-bad">{d.plan.late}</span>
                </li>
              )
            })}
            {missedCards.map((r) => (
              <li key={r.id}>
                <span className="apz-log-when num">{r.late ? formatDate(r.since) : a.today}</span>
                <span className="apz-log-main">
                  {companyLink(r.id)}
                  <span className="apz-meta num">
                    {ltr(r.ref)}
                    {r.phone ? ` · ${ltr(displayPhone(r.phone))}` : ''}
                    {` · ${stageName(r.status)}`}
                  </span>
                </span>
                {r.late && <span className="apz-tag is-bad">{a.late}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="apz-agent" aria-labelledby="apz-did">
        <h2 id="apz-did" className="apz-agent-h">
          {a.did} <span className="num">{n(log.length)}</span>
        </h2>
        {log.length === 0 ? (
          <p className="apz-empty">{a.didEmpty}</p>
        ) : (
          <ul className="apz-log">
            {log.map((e, i) => (
              <li key={`${e.prospect_id}-${e.created_at}-${i}`}>
                <span className="apz-log-when num">
                  <span>{ltr(tunisTimeOf(e.created_at))}</span>
                  {range !== 'day' && <span className="apz-log-day">{formatDate(tunisDayOf(e.created_at))}</span>}
                </span>
                <span className="apz-log-main">
                  {companyLink(e.prospect_id)}
                  <span className="apz-meta">
                    {e.byLink
                      ? a.byLink
                      : e.kind === 'stage'
                        ? `${kindName('stage')}${colon}${e.stage_from ? `${stageName(e.stage_from)} ${a.arrow} ` : ''}${stageName(e.stage_to)}`
                        : [kindName(e.kind), outcomeName(e.outcome)].filter(Boolean).join(' · ')}
                  </span>
                  {e.note && <span className="apz-log-note">{e.note}</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}
