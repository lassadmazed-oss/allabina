import Link from 'next/link'
import { Btn, Chips, MoreItem, PageHead, Sheet, Stat, Stats } from '@/components/admin/kit'
import type { Session } from '@/lib/auth'
import { displayPhone } from '@/lib/citizens'
import { formatDate, formatNumber, ltr } from '@/lib/format'
import type { Locale } from '@/lib/i18n'
import { prospectionBoardDict } from '@/lib/i18n/prospection-board'
import {
  BOARD_COLUMNS,
  DAILY_VISITS,
  PER_COLUMN,
  RANGES,
  buildBoard,
  figuresOf,
  inGroup,
  isBoardGroup,
  isDue,
  isRange,
  rangeStart,
  teamLines,
  tunisTimeOf,
  type BoardColumn,
  type BoardGroup,
  type BoardRow,
  type Range,
} from '@/lib/prospection-board'
import { getBoardEventsNamed, getBoardRows, getBoardRowsNamed } from '@/lib/prospection-board-queries'
import { started } from '@/lib/early-read'
import { planOf } from '@/lib/prospect-missions'
import { getAgentMissions } from '@/lib/prospect-missions-queries'
import MissionList from './MissionList'
import { getGovernorates } from '@/lib/queries'
import { tunisToday } from '@/lib/sites'
import { scopeOf } from '@/lib/tache'
import { getOwnerNames } from '@/components/admin/areas/partners/data'
import '@/styles/v4/prospection-board.css'

export type BoardParams = { moi?: string; type?: string; col?: string; periode?: string }

/**
 * لوحة «Prospection» كيما مزاد (10/12/2026). العون التجاري (بلا «يتابع الشركاء») يشوف شركاتو برك ديما، و5 في «نزوروها»؛
 * المدير يشوف الكلّ («الكلّ / متاعي») وحصيلة كلّ عون. البطاقة تحلّ باب «عرض الشركات» (الديمو، الباك، الواتساب، النتيجة)
 * لصاحب المهمّة، ولّا ملفّ الشريك للمدير. قراية برك: ما فمّا حتّى فورم هنا.
 */
/** the board's reads that need no session (the log of the day and of the range, the governorates), started by the page
 * with its session check (speed, 11/12/2026) */
export function startProspectionBoard(sp: BoardParams) {
  const today = tunisToday()
  const range: Range = isRange(sp.periode) ? sp.periode : 'day'
  return {
    today,
    todayEvents: started(getBoardEventsNamed(today)),
    rangeEvents: started(range === 'day' ? Promise.resolve(null) : getBoardEventsNamed(rangeStart(range, today))),
    governorates: started(getGovernorates()),
  }
}

export default async function ProspectionBoard({ locale, session, sp, early }: { locale: Locale; session: Session; sp: BoardParams; early?: ReturnType<typeof startProspectionBoard> }) {
  const d = prospectionBoardDict(locale)
  const base = `/${locale}/admin/prospection`
  const reads = early ?? startProspectionBoard(sp)
  const today = reads.today
  const everyone = session.permissions.has('suppliers.followup')
  const onlyMine = !everyone || sp.moi === '1'
  const group: BoardGroup = isBoardGroup(sp.type) ? sp.type : 'all'
  const range: Range = isRange(sp.periode) ? sp.periode : 'day'
  const visitsDoor = scopeOf(session, 'commercial') !== null
  const col: BoardColumn = (BOARD_COLUMNS as readonly string[]).includes(sp.col ?? '') ? (sp.col as BoardColumn) : 'visit'

  // the owners' and authors' names come with the cards and the log (speed, 11/12/2026: one read less, after them);
  // only the manager sees names, as before
  const [{ rows: allRows, names: ownerNames }, todayRead, rangeRead, governorates, missions] = await Promise.all([
    everyone ? getBoardRowsNamed(onlyMine ? session.userId : null) : getBoardRows(session.userId).then((rows) => ({ rows, names: new Map<string, string>() })),
    reads.todayEvents,
    reads.rangeEvents,
    reads.governorates,
    // «برنامجي» (11/12/2026): المهام اللي بعثتهالو الإدارة — للّي يشوف شركاتو هو
    onlyMine ? getAgentMissions(session.userId, today) : Promise.resolve(null),
  ])
  const todayEvents = todayRead.events
  const rangeEvents = rangeRead?.events ?? null
  const rows = allRows.filter((r) => inGroup(r.trade, group))
  // العون التجاري: 5 في «نزوروها»؛ المدير حتّى وهو على «متاعي» يشوف الكلّ
  const board = buildBoard(rows, today, everyone ? PER_COLUMN : DAILY_VISITS)
  const cards = onlyMine ? new Set(allRows.map((r) => r.id)) : null
  const day = figuresOf(todayEvents, cards, onlyMine ? session.userId : undefined)

  const owners = new Map(allRows.map((r) => [r.id, r.owner_id]))
  const lines = everyone && !onlyMine ? teamLines(rangeEvents ?? todayEvents, owners) : []
  const mineLine = figuresOf(rangeEvents ?? todayEvents, cards, onlyMine ? session.userId : undefined)
  const names = everyone ? namesOf([...allRows.map((r) => r.owner_id ?? ''), ...lines.map((l) => l.userId)], ownerNames, (rangeRead ?? todayRead).names) : new Map<string, string>()
  const govName = new Map(governorates.map((g) => [g.code, locale === 'fr' ? g.name_fr : g.name_ar]))
  const nowHour = tunisTimeOf(new Date().toISOString())
  const planned = missions ? planOf(missions.missions, missions.touches, today, nowHour) : null
  const planList = planned ? [...planned.late, ...planned.today, ...planned.later] : []
  const planNames = missions && planList.length > 0 ? await getOwnerNames(planList.map((m) => m.created_by ?? '')) : new Map<string, string>()

  const n = (v: number) => formatNumber(v)
  const fill = (s: string, v: number) => s.replace('{n}', n(v))
  const href = (over: Partial<Record<keyof BoardParams, string | null>>) => {
    const q = new URLSearchParams()
    const next = { moi: everyone && onlyMine ? '1' : null, type: group === 'all' ? null : group, col: col === 'visit' ? null : col, periode: range === 'day' ? null : range, ...over }
    for (const [k, v] of Object.entries(next)) if (v) q.set(k, v)
    const s = q.toString()
    return s ? `${base}?${s}` : base
  }
  const cardHref = (r: BoardRow) => (visitsDoor && !everyone ? `/${locale}/tache/commercial?p=${r.id}` : `${base}/${encodeURIComponent(r.ref)}`)
  const left = Math.max(0, DAILY_VISITS - day.visits)

  const card = (r: BoardRow) => {
    const due = isDue(r, today)
    const where = r.governorate_code ? govName.get(r.governorate_code) : null
    return (
      <li key={r.id}>
        <Link href={cardHref(r)} className="apz-card" prefetch={false}>
          <span className="apz-name">
            <bdi>{r.company_name}</bdi>
          </span>
          <span className="apz-meta num">
            {ltr(r.ref)}
            {r.phone ? ` · ${ltr(displayPhone(r.phone))}` : ''}
            {where ? ` · ${where}` : ''}
          </span>
          {(due || !r.phone || r.status === 'review' || r.status === 'active' || r.status === 'postponed' || r.status === 'refused') && (
            <span className="apz-tags">
              {due && <span className="apz-tag is-warn">{d.tags.due}</span>}
              {!r.phone && <span className="apz-tag is-bad">{d.tags.noPhone}</span>}
              {r.status === 'review' && <span className="apz-tag is-warn">{d.tags.review}</span>}
              {r.status === 'active' && <span className="apz-tag is-ok">{d.tags.active}</span>}
              {r.status === 'postponed' && <span className="apz-tag">{d.tags.postponed}</span>}
              {r.status === 'refused' && <span className="apz-tag is-bad">{d.tags.refused}</span>}
            </span>
          )}
          <span className="apz-foot">
            {everyone ? <span>{r.owner_id ? names.get(r.owner_id) || '—' : d.unassigned}</span> : <span />}
            <span className="num">{formatDate(r.stage_changed_at ?? r.created_at)}</span>
          </span>
        </Link>
      </li>
    )
  }

  const sheetId = 'apz-team'
  const teamTitle = onlyMine ? d.team.mine : d.team.title

  return (
    <>
      <PageHead
        kicker={d.eyebrow}
        title={d.title}
        sub={d.sub}
        action={
          <span className="apz-actions">
            <Btn sheet={sheetId} kind="line" ai="roadmap">
              {teamTitle}
            </Btn>
            <Btn href={`${base}/presentation`} kind="line" ai="megaphone">
              {d.demo}
            </Btn>
            {visitsDoor && (
              <Btn href={`/${locale}/tache/commercial#t3-name`} kind="gold" ai="factory">
                {d.newCompany}
              </Btn>
            )}
          </span>
        }
        more={
          <>
            {everyone && <MoreItem href={`/${locale}/admin/fournisseurs`} ai="handshake" label={d.partners} hint={d.partnersHint} />}
            {everyone && <MoreItem href={`${base}/mission`} ai="megaphone" label={d.mission.title} hint={d.mission.notice} />}
            {/* قصص نجاح الفريق (11/12/2026): داخلية، للّي يشوف الشركاء */}
            <MoreItem href={`${base}/histoires`} ai="trophy" label={d.story.title} hint={d.story.moreHint} />
            <MoreItem href={`${base}/rapport`} ai="calculator" label={d.report} hint={d.reportHint} />
          </>
        }
        moreLabel={d.more}
        closeLabel={d.close}
      />

      <Stats label={d.title}>
        <Stat
          value={onlyMine ? `${n(day.visits)} / ${n(DAILY_VISITS)}` : n(day.visits)}
          label={d.tiles.visits}
          hint={onlyMine ? (left === 0 ? d.tiles.reached : fill(d.tiles.left, left)) : d.tiles.team}
          ai="factory"
          tone={onlyMine && left > 0 ? 'gold' : undefined}
        />
        <Stat value={n(day.yes)} label={d.tiles.yes} ai="handshake" />
        <Stat value={n(day.accounts)} label={d.tiles.accounts} ai="shop" />
        <Stat value={n(board.due)} label={d.tiles.due} hint={board.due > 0 ? d.tiles.dueHint : undefined} ai="stopwatch" tone={board.due > 0 ? 'warn' : undefined} />
      </Stats>

      {missions && planList.length > 0 && (
        <section className="apz-agent apz-plan" aria-labelledby="apz-plan">
          <h2 id="apz-plan" className="apz-agent-h">
            {d.plan.title} <span className="num">{n(planList.length)}</span>
          </h2>
          <MissionList
            data={missions}
            list={planList}
            today={today}
            now={nowHour}
            locale={locale}
            d={d}
            names={planNames}
            hrefOf={(m) => (visitsDoor ? `/${locale}/tache/commercial?p=${m.prospect_id}` : `${base}/${encodeURIComponent(missions.companies.get(m.prospect_id)?.ref ?? '')}`)}
          />
        </section>
      )}

      <div className="apz-filters">
        {everyone && (
          <Chips
            label={d.title}
            items={[
              { href: href({ moi: null }), label: d.who.all, on: !onlyMine },
              { href: href({ moi: '1' }), label: d.who.mine, on: onlyMine },
            ]}
          />
        )}
        <Chips
          label={d.eyebrow}
          items={(['all', 'suppliers', 'architects'] as const).map((g) => ({ href: href({ type: g === 'all' ? null : g }), label: d.groups[g], on: g === group }))}
        />
      </div>

      {/* on a phone one column at a time (the chips), on a computer the four side by side */}
      <nav className="apz-coltabs" aria-label={d.title}>
        {BOARD_COLUMNS.map((c) => (
          <Link key={c} href={href({ col: c === 'visit' ? null : c })} scroll={false} aria-current={c === col ? 'true' : undefined} className="apz-coltab">
            {d.columns[c]} <span className="num">{n(board.totals[c])}</span>
          </Link>
        ))}
      </nav>

      <div id="apz-board" className="apz-board">
        {BOARD_COLUMNS.map((c) => {
          const shown = board.columns[c]
          const hidden = board.totals[c] - shown.length
          return (
            <section key={c} className={`apz-col${c === col ? ' is-on' : ''}`} aria-label={d.columns[c]} data-col={c}>
              <h2 className="apz-colhead">
                <span>{d.columns[c]}</span>
                <span className="num">{n(board.totals[c])}</span>
              </h2>
              {shown.length === 0 ? (
                <p className="apz-empty">{d.empty[c]}</p>
              ) : (
                <ul className="apz-cards">{shown.map(card)}</ul>
              )}
              {hidden > 0 && <p className="apz-hidden">{c === 'visit' && !everyone ? d.fiveOnly : fill(d.moreHidden, hidden)}</p>}
            </section>
          )
        })}
      </div>

      {!visitsDoor && !everyone && <p className="apz-note">{d.noTask}</p>}

      {board.closed.length > 0 && (
        <details className="apz-closed">
          <summary>{fill(d.closed, board.closed.length)}</summary>
          <ul className="apz-cards apz-closed-cards">{board.closed.map(card)}</ul>
        </details>
      )}

      <Sheet id={sheetId} title={teamTitle} closeLabel={d.close} size="wide" defaultOpen={!!sp.periode}>
        <Chips
          label={teamTitle}
          items={RANGES.map((r) => ({ href: href({ periode: r }), label: d.team.ranges[r], on: r === range }))}
        />
        <dl className="apz-figures">
          {(
            [
              ['visits', mineLine.visits],
              ['yes', mineLine.yes],
              ['accounts', mineLine.accounts],
              ['refused', mineLine.refused],
            ] as const
          ).map(([k, v]) => (
            <div key={k}>
              <dt>{d.team[k]}</dt>
              <dd className="num">{n(v)}</dd>
            </div>
          ))}
        </dl>
        {onlyMine && (
          <p className="apz-note">
            <Link href={`${base}/agent/${session.userId}?periode=${range}`} prefetch={false}>
              {d.agent.mine}
            </Link>
          </p>
        )}
        {everyone && !onlyMine && (
          lines.length === 0 ? (
            <p className="apz-empty">{d.team.empty}</p>
          ) : (
            <div className="apz-team">
              <table>
                <thead>
                  <tr>
                    <th scope="col">{d.team.member}</th>
                    <th scope="col">{d.team.visits}</th>
                    <th scope="col">{d.team.yes}</th>
                    <th scope="col">{d.team.accounts}</th>
                    <th scope="col">{d.team.refused}</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l) => (
                    <tr key={l.userId}>
                      <th scope="row">
                        {/* Saif 11/12/2026: «نكتب … اسمه شنو عمل وشنو ما عملش» — the name opens his page */}
                        <Link href={`${base}/agent/${l.userId}?periode=${range}`} prefetch={false}>
                          <bdi>{names.get(l.userId) || '—'}</bdi>
                        </Link>
                      </th>
                      <td className="num">{n(l.visits)}</td>
                      <td className="num">{n(l.yes)}</td>
                      <td className="num">{n(l.accounts)}</td>
                      <td className="num">{n(l.refused)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </Sheet>
    </>
  )
}

/** the names of these people, from the names that came with the cards and the log (getOwnerNames gave the same) */
function namesOf(ids: readonly string[], ...known: ReadonlyMap<string, string>[]): Map<string, string> {
  const out = new Map<string, string>()
  for (const id of new Set(ids.filter(Boolean))) {
    for (const map of known) {
      const name = map.get(id)
      if (name !== undefined) {
        out.set(id, name)
        break
      }
    }
  }
  return out
}
