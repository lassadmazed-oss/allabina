import Link from 'next/link'
import { Card, Chips, Empty, Grid, PageHead, Pill, Stat, Stats, Table } from '@/components/admin/kit'
import { requireStaff } from '@/lib/auth'
import { WORK_KINDS, currentStars, isPeriod, kindOf, periodStart, ranking, summarize, tunisWhen, type Period } from '@/lib/fariq-team'
import { getActivity, getClosedMonths, getPointRules, getTeamMembers } from '@/lib/fariq-team-queries'
import { formatNumber, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { espAdmin } from '@/lib/i18n/esp-admin'
import { fariqTeamDict } from '@/lib/i18n/fariq-team'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: fariqTeamDict(toLocale((await params).locale)).activity.title }
}

/**
 * «نشاط الفريق» (Saif، 12/12/2026: «what they worked … what they did in the platform»): بطاقة لكلّ واحد — كم فعل،
 * بأنهي نوع، آخر خدمة، والنقاط (lib/fariq-team.ts)؛ والضغط على بطاقة يوري شنوّة عمل خطوة بخطوة. من سجلّ التدقيق.
 * المدير (staff.read ولّا audit.read) يشوف الفريق الكلّ؛ الباقي يشوف روحو برك.
 * نجوم الشهر اللي فات (19/12/2026) ياخذو شارة «نجم الشهر» على بطاقتهم.
 */
export default async function TeamActivityPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ p?: string; who?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const d = fariqTeamDict(locale)
  const session = await requireStaff(locale)
  const seesAll = session.permissions.has('staff.read') || session.permissions.has('audit.read')
  const period: Period = isPeriod(sp.p) ? sp.p : 'week'
  const since = periodStart(period)
  const [members, rules, closed] = await Promise.all([getTeamMembers(), getPointRules(), getClosedMonths()])
  const stars = currentStars(closed)
  const visible = seesAll ? members : members.filter((m) => m.id === session.userId)
  const picked = seesAll ? (sp.who && isUuid(sp.who) ? visible.find((m) => m.id === sp.who) : undefined) : visible[0]
  const rows = await getActivity(
    since,
    visible.map((m) => m.id)
  )
  const sums = summarize(rows, rules)
  const ranked = ranking(visible, sums)
  const pointsOf = new Map(rules.map((r) => [r.action, r.points]))
  const labels = { ...(t.journal.actions as Record<string, string>), ...espAdmin(locale).journal } as Record<string, string>
  const path = `/${locale}/admin/equipe/activite`
  const link = (p: Period, who?: string) => `${path}?p=${p}${who ? `&who=${who}` : ''}`
  const roleText = (m: (typeof members)[number]) => m.roles.map((r) => (locale === 'fr' ? r.fr : r.ar)).join(' · ')
  const teamTotal = ranked.reduce((s, m) => s + m.summary.total, 0)
  const teamPoints = ranked.reduce((s, m) => s + m.summary.points, 0)
  const activeCount = ranked.filter((m) => m.summary.total > 0).length

  return (
    <>
      <PageHead title={seesAll ? d.activity.title : d.activity.titleSelf} sub={seesAll ? d.activity.sub : d.activity.subSelf}>
        <Chips
          label={d.activity.title}
          items={(['today', 'week', 'month', 'quarter'] as const).map((p) => ({ href: link(p, picked && seesAll ? picked.id : undefined), label: d.periods[p], on: p === period }))}
        />
      </PageHead>

      {visible.length === 0 ? (
        <Empty ai="team" title={d.activity.empty} />
      ) : picked ? (
        <div id="team-person" className="grid gap-3">
          {seesAll && (
            <p>
              <Link href={link(period)} className="text-sm font-semibold text-brand underline underline-offset-4">
                {d.activity.back}
              </Link>
            </p>
          )}
          {(() => {
            const me = ranked.find((m) => m.id === picked.id)!
            const mine = rows.filter((r) => r.actor_id === picked.id)
            return (
              <>
                <Stats label={picked.name}>
                  <Stat value={<span className="num">{formatNumber(me.summary.points)}</span>} label={d.activity.points} ai="medal" />
                  <Stat value={<span className="num">{formatNumber(me.summary.total)}</span>} label={d.activity.actions} ai="roadmap" />
                  {seesAll && <Stat value={<span className="num">{formatNumber(me.rank)}</span>} label={d.activity.rank} ai="trophy" />}
                </Stats>
                <Card title={<bdi>{picked.name}</bdi>} sub={roleText(picked) || undefined} tone={stars.has(picked.id) ? 'gold' : undefined}>
                  {stars.has(picked.id) && (
                    <p className="mb-2">
                      <Pill tone="gold">{d.stars.badge}</Pill>
                    </p>
                  )}
                  <p className="mb-2 text-xs text-muted">
                    {d.activity.last}: <span className="num">{me.summary.last ? ltr(tunisWhen(me.summary.last)) : '—'}</span>
                  </p>
                  <ul className="flex flex-wrap gap-1.5">
                    {WORK_KINDS.filter((k) => me.summary.byKind[k]).map((k) => (
                      <li key={k}>
                        <Pill tone="gold">
                          {d.kinds[k]} <span className="num">{formatNumber(me.summary.byKind[k] ?? 0)}</span>
                        </Pill>
                      </li>
                    ))}
                  </ul>
                </Card>
                <section id="team-timeline" aria-label={d.activity.timeline}>
                  <h2 className="mb-2 font-display text-base font-bold text-ink">{d.activity.timeline}</h2>
                  <Table
                    cols={[
                      { key: 'when', label: d.activity.when, phone: 'meta', width: '8rem' },
                      { key: 'what', label: t.journal.action, phone: 'title' },
                      { key: 'kind', label: d.activity.kind, phone: 'sub' },
                      { key: 'pts', label: d.activity.points, phone: 'meta', width: '5rem' },
                    ]}
                    rows={mine.slice(0, 200).map((r) => {
                      const pts = pointsOf.get(r.action) ?? 0
                      return {
                        key: r.id,
                        cells: {
                          when: <span className="num">{ltr(tunisWhen(r.created_at))}</span>,
                          what: (
                            <>
                              <span className="font-semibold">{labels[r.action] ?? ltr(r.action)}</span>
                              {r.note ? <span className="block text-xs text-muted">{r.note.slice(0, 140)}</span> : null}
                            </>
                          ),
                          kind: d.kinds[kindOf(r.action)],
                          pts: pts ? <span className="num font-bold text-brand">{pts > 0 ? `+${pts}` : ltr(String(pts))}</span> : <span className="text-muted">—</span>,
                        },
                      }
                    })}
                    empty={<Empty ai="roadmap" title={d.activity.timelineEmpty} />}
                  />
                  {mine.length > 200 && <p className="mt-2 text-xs text-muted">{d.activity.more}</p>}
                </section>
                <p className="flex flex-wrap gap-3 text-sm">
                  <Link href={`/${locale}/admin/equipe/points`} className="font-semibold text-brand underline underline-offset-4">
                    {d.activity.pointsLink}
                  </Link>
                  {picked.id === session.userId && (
                    <Link href={`/${locale}/admin/compte/prime`} className="font-semibold text-brand underline underline-offset-4">
                      {d.activity.prime}
                    </Link>
                  )}
                </p>
              </>
            )
          })()}
        </div>
      ) : (
        <div id="team-activity" className="grid gap-3">
          <Stats label={d.activity.title}>
            <Stat value={<span className="num">{formatNumber(teamTotal)}</span>} label={d.activity.totalTeam} ai="roadmap" />
            <Stat value={<span className="num">{formatNumber(teamPoints)}</span>} label={d.activity.pointsTeam} ai="medal" />
            <Stat value={<span className="num">{`${formatNumber(activeCount)}/${formatNumber(ranked.length)}`}</span>} label={d.activity.active} ai="team" />
          </Stats>
          <Grid kind="tiles" label={d.activity.title}>
            {ranked.map((m) => {
              const top = WORK_KINDS.filter((k) => m.summary.byKind[k])
                .sort((a, b) => (m.summary.byKind[b] ?? 0) - (m.summary.byKind[a] ?? 0))
                .slice(0, 3)
              return (
                <Card key={m.id} id={`member-${m.id}`} href={link(period, m.id)} title={<bdi>{m.name}</bdi>} sub={roleText(m) || undefined} tone={m.rank === 1 && m.summary.points > 0 ? 'gold' : undefined}>
                  <p className="flex items-baseline gap-3">
                    <span>
                      <b className="num text-2xl text-ink">{formatNumber(m.summary.points)}</b> <span className="text-sm text-muted">{d.activity.points}</span>
                    </span>
                    <span className="text-sm text-muted">
                      <span className="num">{formatNumber(m.summary.total)}</span> {d.activity.actions}
                    </span>
                    {m.summary.points > 0 && <span className="num ms-auto text-sm font-bold text-brand">#{formatNumber(m.rank)}</span>}
                  </p>
                  {stars.has(m.id) && (
                    <p className="mt-1">
                      <Pill tone="gold">{d.stars.badge}</Pill>
                    </p>
                  )}
                  {m.summary.total > 0 ? (
                    <>
                      <ul className="mt-2 flex flex-wrap gap-1.5">
                        {top.map((k) => (
                          <li key={k}>
                            <Pill tone="dim">
                              {d.kinds[k]} <span className="num">{formatNumber(m.summary.byKind[k] ?? 0)}</span>
                            </Pill>
                          </li>
                        ))}
                      </ul>
                      <p className="mt-2 text-xs text-muted">
                        {d.activity.last}: <span className="num">{m.summary.last ? ltr(tunisWhen(m.summary.last)) : '—'}</span>
                      </p>
                    </>
                  ) : (
                    <p className="mt-2 text-xs text-muted">{d.activity.never}</p>
                  )}
                </Card>
              )
            })}
          </Grid>
          <p className="flex flex-wrap gap-3 text-sm">
            <Link href={`/${locale}/admin/equipe/points`} className="font-semibold text-brand underline underline-offset-4">
              {d.activity.pointsLink}
            </Link>
            {session.permissions.has('audit.read') && (
              <Link href={`/${locale}/admin/journal`} className="font-semibold text-brand underline underline-offset-4">
                {d.activity.journal}
              </Link>
            )}
          </p>
        </div>
      )}
    </>
  )
}
