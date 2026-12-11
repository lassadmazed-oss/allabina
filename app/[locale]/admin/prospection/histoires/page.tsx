import { Card, Chips, Empty, Grid, Notice, PageHead, Pill } from '@/components/admin/kit'
import { getOwnerNames } from '@/components/admin/areas/partners/data'
import { requireStaff } from '@/lib/auth'
import { fileImage } from '@/lib/file-image'
import { fillText, formatDate, formatNumber, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { prospectionBoardDict } from '@/lib/i18n/prospection-board'
import { STORY_TONE } from '@/lib/prospect-stories'
import { getStoryCards } from '@/lib/prospect-stories-queries'
import '@/styles/v4/prospection-board.css'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: prospectionBoardDict(toLocale((await params).locale)).story.title }
}

type View = 'pending' | 'approved' | 'mine'

/**
 * «قصص نجاح الفريق» (Saif 11/12/2026: «قصّة النجاح داخلية، والمدير يقبلها قبل النشر»). داخلية: للفريق اللي يشوف الشركاء.
 * - اللي يتابع الشركاء (المدير): «تستنّى موافقتك» أوّلاً، و«المقبولة».
 * - العون: «قصصي» (كلّ الحالات) و«المقبولة» (متاع الفريق الكلّ).
 */
export default async function StoriesPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ vue?: string; ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const session = await requireStaff(locale, 'suppliers.read')
  const t = getDict(locale)
  const d = prospectionBoardDict(locale)
  const s = d.story
  const base = `/${locale}/admin/prospection`
  const manager = session.permissions.has('suppliers.followup')
  const views: View[] = manager ? ['pending', 'approved', 'mine'] : ['mine', 'approved']
  const view: View = views.includes(sp.vue as View) ? (sp.vue as View) : views[0]

  const cards = await getStoryCards(view === 'mine' ? { agentId: session.userId } : { status: view })
  const names = await getOwnerNames(cards.map((c) => c.agent_id))
  const href = (v: View) => (v === views[0] ? `${base}/histoires` : `${base}/histoires?vue=${v}`)

  return (
    <>
      <PageHead back={{ href: base, label: d.agent.back }} kicker={d.agent.back} title={s.title} sub={s.intro}>
        <Chips label={s.title} items={views.map((v) => ({ href: href(v), label: s.tabs[v], on: v === view }))} />
      </PageHead>
      <Notice ok={sp.ok} err={sp.err} t={t} />

      {cards.length === 0 ? (
        <Empty ai="trophy" title={s.empty[view]} />
      ) : (
        <Grid label={s.title}>
          {cards.map((c) => (
            <Card
              key={c.id}
              href={`${base}/histoires/${c.id}`}
              photo={c.photo ? { ...fileImage(`/api/files/prospect-story/${c.photo}`, 'card'), alt: c.company?.company_name ?? '', ratio: '4 / 3' } : undefined}
              ai={c.photo ? undefined : 'trophy'}
              title={<bdi>{c.company?.company_name ?? '—'}</bdi>}
              sub={
                <span className="num">
                  {c.company ? ltr(c.company.ref) : ''}
                  {' · '}
                  <bdi>{names.get(c.agent_id) ?? '—'}</bdi>
                  {' · '}
                  {formatDate((c.sent_at ?? c.updated_at).slice(0, 10))}
                </span>
              }
            >
              <p className="apz-story-pill">
                <Pill tone={STORY_TONE[c.status]}>{s.statuses[c.status]}</Pill>
              </p>
              {c.body && (
                <p className="apz-story-body" dir="auto">
                  {c.body}
                </p>
              )}
              <p className="apz-meta num">
                {fillText(s.photos, { n: formatNumber(c.photos) })}
                {c.videos > 0 ? ` · ${fillText(s.videos, { n: formatNumber(c.videos) })}` : ''}
              </p>
            </Card>
          ))}
        </Grid>
      )}
    </>
  )
}
