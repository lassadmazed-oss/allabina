import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { Btn, Chips, PageHead, Stat, Stats } from '@/components/admin/kit'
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
 * قراية برك: ما فمّا حتّى فورم هنا.
 */
export default async function AgentPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ periode?: string }>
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

  const [{ data: person }, allRows, own, team] = await Promise.all([
    sb().from('users').select('id, full_name, kind').eq('id', id).maybeSingle(),
    getBoardRows(null),
    getAgentEntries(id, since),
    getBoardEvents(since),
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
        back={{ href: session.permissions.has('suppliers.followup') ? `${base}?periode=${range}` : base, label: a.back }}
        kicker={a.kicker}
        title={<bdi>{name}</bdi>}
        action={
          session.permissions.has('users.manage') ? (
            <Btn href={`/${locale}/admin/utilisateurs/${id}`} kind="line" prefetch={false}>
              {a.account}
            </Btn>
          ) : undefined
        }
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
        <Stat value={n(missed.length)} label={a.missed} ai="stopwatch" tone={missed.length > 0 ? 'warn' : undefined} />
      </Stats>

      <section className="apz-agent" aria-labelledby="apz-missed">
        <h2 id="apz-missed" className="apz-agent-h">
          {a.missed} <span className="num">{n(missed.length)}</span>
        </h2>
        <p className="apz-note">{a.missedHint}</p>
        {missed.length === 0 ? (
          <p className="apz-empty">{a.missedEmpty}</p>
        ) : (
          <ul className="apz-log">
            {missed.map((r) => (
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
