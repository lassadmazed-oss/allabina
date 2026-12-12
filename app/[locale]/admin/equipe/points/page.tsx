import Link from 'next/link'
import { Chips, Empty, PageHead, Section, Table, btn } from '@/components/admin/kit'
import { removePointRuleAction, savePointRuleAction } from '@/lib/actions/fariq-team'
import { requireStaff } from '@/lib/auth'
import { POINTS_MAX, POINTS_MIN, isPeriod, periodStart, ranking, summarize, type Period } from '@/lib/fariq-team'
import { getActivity, getPointRules, getTeamMembers } from '@/lib/fariq-team-queries'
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
 */
export default async function TeamPointsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ p?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const d = fariqTeamDict(locale)
  const session = await requireStaff(locale)
  const canManage = session.permissions.has('staff.manage')
  const period: Period = isPeriod(sp.p) && sp.p !== 'today' ? sp.p : 'month'
  const [members, rules] = await Promise.all([getTeamMembers(), getPointRules()])
  const rows = await getActivity(
    periodStart(period),
    members.map((m) => m.id)
  )
  const ranked = ranking(members, summarize(rows, rules)).filter((m) => m.summary.total > 0)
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
        <Chips label={d.points.board} items={(['week', 'month', 'quarter'] as const).map((p) => ({ href: `${path}?p=${p}`, label: d.periods[p], on: p === period }))} />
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

      <Section title={d.points.board} id="points-board">
        <Table
          cols={[
            { key: 'rank', label: d.activity.rank, phone: 'meta', width: '4.5rem' },
            { key: 'name', label: t.journal.who, phone: 'title' },
            { key: 'points', label: d.points.value, phone: 'sub', width: '7rem' },
            { key: 'actions', label: d.activity.actions, phone: 'meta', width: '6rem' },
          ]}
          rows={ranked.map((m) => ({
            key: m.id,
            href: `/${locale}/admin/equipe/activite?p=${period}&who=${m.id}`,
            tone: m.rank === 1 && m.summary.points > 0 ? ('gold' as const) : undefined,
            cells: {
              rank: <span className="num font-bold">{formatNumber(m.rank)}</span>,
              name: (
                <>
                  <bdi className="font-semibold">{m.name}</bdi>
                  {m.id === session.userId && <span className="ms-2 text-xs text-muted">({d.points.you})</span>}
                </>
              ),
              points: <b className="num text-brand">{formatNumber(m.summary.points)}</b>,
              actions: <span className="num">{formatNumber(m.summary.total)}</span>,
            },
          }))}
          empty={<Empty ai="trophy" title={d.points.noOne} />}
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
