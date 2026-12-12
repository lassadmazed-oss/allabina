import { Card, Empty, PageHead, Pill, Section, btn } from '@/components/admin/kit'
import { postTeamNewsAction, updateTeamNewsAction } from '@/lib/actions/fariq-team'
import { requireStaff } from '@/lib/auth'
import { NEWS_MAX, tunisWhen } from '@/lib/fariq-team'
import { getTeamMembers, getTeamNews, getWins } from '@/lib/fariq-team-queries'
import { ltr } from '@/lib/format'
import { toLocale } from '@/lib/i18n'
import { fariqTeamDict } from '@/lib/i18n/fariq-team'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: fariqTeamDict(toLocale((await params).locale)).news.title }
}

/**
 * «أخبار الفريق» (Saif، 12/12/2026: «updates … our internal stuff»): الإدارة (staff.manage) تكتب للفريق، تثبّت فوق ولّا
 * تنحّي؛ والفريق الكلّ يقرا. تحتها «إنجازات الفريق»: آخر 30 يوم من سجلّ التدقيق (شريك جديد، عرض تبعث، قصّة تنشرت…).
 */
export default async function TeamNewsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const d = fariqTeamDict(locale)
  const session = await requireStaff(locale)
  const canManage = session.permissions.has('staff.manage')
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString()
  const [news, wins, members] = await Promise.all([getTeamNews(), getWins(since), getTeamMembers()])
  const memberName = new Map(members.map((m) => [m.id, m.name]))
  const ok = sp.ok ? d.ok[sp.ok] : undefined
  const err = sp.err ? (d.err[sp.err] ?? d.err.failed) : undefined

  const op = (id: string, kind: 'pin' | 'unpin' | 'remove', label: string) => (
    <form action={updateTeamNewsAction}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="op" value={kind} />
      <button type="submit" className={btn('quiet', 'sm')}>
        {label}
      </button>
    </form>
  )

  return (
    <>
      <PageHead title={d.news.title} sub={d.news.sub} />
      {err ? (
        <p className="ak-notice ak-notice--bad" role="alert">
          {err}
        </p>
      ) : ok ? (
        <p className="ak-notice ak-notice--ok" role="status">
          {ok}
        </p>
      ) : null}

      {canManage && (
        <form id="news-write" action={postTeamNewsAction} className="mb-3 grid gap-2 rounded-2xl border border-line bg-surface p-3">
          <input type="hidden" name="locale" value={locale} />
          <label className="grid gap-1 text-sm">
            <span className="font-semibold">{d.news.write}</span>
            <textarea name="body" required maxLength={NEWS_MAX} rows={3} dir="auto" placeholder={d.news.placeholder} className="ui-input min-h-24" />
          </label>
          <div>
            <button type="submit" className={btn('gold', 'sm')}>
              {d.news.post}
            </button>
          </div>
        </form>
      )}

      <div className="grid items-start gap-3 @3xl:grid-cols-2">
        <Section title={d.news.title} id="news-list">
          {news.length === 0 ? (
            <Empty ai="megaphone" title={d.news.empty} />
          ) : (
            <ul className="grid gap-2">
              {news.map((n) => (
                <li key={n.id} id={`news-${n.id}`} className="scroll-mt-24">
                  <Card
                    tone={n.pinned ? 'gold' : undefined}
                    title={n.author ? <bdi>{n.author}</bdi> : undefined}
                    sub={<span className="num">{ltr(tunisWhen(n.created_at))}</span>}
                    action={n.pinned ? <Pill tone="gold">{d.news.pinned}</Pill> : undefined}
                  >
                    <p dir="auto" className="whitespace-pre-line text-sm leading-7 text-ink">
                      {n.body}
                    </p>
                    {canManage && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {n.pinned ? op(n.id, 'unpin', d.news.unpin) : op(n.id, 'pin', d.news.pin)}
                        {op(n.id, 'remove', d.news.remove)}
                      </div>
                    )}
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title={d.news.wins} id="news-wins">
          <p className="mb-2 text-sm text-muted">{d.news.winsSub}</p>
          {wins.length === 0 ? (
            <Empty ai="trophy" title={d.news.noWins} />
          ) : (
            <ul className="grid gap-2">
              {wins.map((w) => {
                const who = w.actor_id ? memberName.get(w.actor_id) : undefined
                return (
                  <li key={w.id} className="flex items-start gap-2 rounded-2xl border border-line bg-white px-3 py-2">
                    <span aria-hidden="true" className="mt-0.5 size-2 shrink-0 rounded-full bg-gold" />
                    <span className="min-w-0 flex-1 text-sm">
                      {who && <bdi className="font-semibold">{who} </bdi>}
                      <span>{d.winText[w.action] ?? w.action}</span>
                      {w.note ? <span className="block text-xs text-muted">{w.note.slice(0, 120)}</span> : null}
                    </span>
                    <span className="num shrink-0 text-xs text-muted">{ltr(tunisWhen(w.created_at))}</span>
                  </li>
                )
              })}
            </ul>
          )}
        </Section>
      </div>
    </>
  )
}
