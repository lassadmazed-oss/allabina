import Link from 'next/link'
import { Btn, PageHead } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatNumber, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { PIPELINE_STAGES, TEAM_ACTION_STAGES, type PipelineStage } from '@/lib/pipeline'
import { getPipeline } from '@/lib/pipeline-queries'
import { getGovernorates } from '@/lib/queries'
import { workLabel } from '@/lib/work-kinds'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).nav.pipeline }
}

/** كم حريفاً يُعرض في كلّ مرحلة قبل «شوف الكلّ» */
const PER_STAGE = 12

/**
 * متابعة الحرفاء (المرحلة 3، 21/11/2026): كلّ حريف في مرحلته، من المطلب للتسليم — «ندخل للمطالب ونلقى
 * الديفي واللي جاوبوا على الديفيات». فوق: كم حريف في كلّ مرحلة. وكلّ مرحلة تقول شنوّة يلزم الفريق يعمل.
 * والمرحلة تُقرأ ممّا هو موجود (lib/pipeline.ts)، لا تُكتب باليد.
 */
export default async function PipelinePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ fermes?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const p = t.pipeline
  await requireStaff(locale, 'citizens.read')
  const [cards, governorates] = await Promise.all([getPipeline(), getGovernorates()])
  const base = `/${locale}/admin`
  const place = (c: (typeof cards)[number]) => [c.city, nameOf(locale, governorates.find((g) => g.code === c.governorate_code))].filter(Boolean).join('، ')
  const stages: PipelineStage[] = sp.fermes ? [...PIPELINE_STAGES, 'closed'] : [...PIPELINE_STAGES]
  const closed = cards.filter((c) => c.stage === 'closed').length

  const shown = stages.filter((s) => cards.some((c) => c.stage === s))

  return (
    <>
      {/* compact (owner 08/12/2026): no lede; the count per stage on top, only the stages that hold someone, the board scrolls in its own box */}
      <PageHead
        title={t.nav.pipeline}
        action={
          closed > 0 ? (
            <Btn href={sp.fermes ? `${base}/suivi` : `${base}/suivi?fermes=1#stage-closed`} kind="line" size="sm">
              {sp.fermes ? p.hideClosed : p.showClosed} (<span className="num">{formatNumber(closed)}</span>)
            </Btn>
          ) : undefined
        }
      />

      {/* النتيجة فوق: كم حريف في كلّ مرحلة — أربعة في السطر في التلفون، الثمانية في سطر في الشاشة العريضة */}
      <ol id="pipeline-summary" className="mb-3 grid grid-cols-4 gap-1.5 xl:grid-cols-8">
        {PIPELINE_STAGES.map((s, i) => {
          const n = cards.filter((c) => c.stage === s).length
          const act = TEAM_ACTION_STAGES.includes(s) && n > 0
          const tile = (
            <>
              <span className={`num display text-lg leading-6 font-extrabold ${act ? 'text-gold' : n > 0 ? 'text-brand' : 'text-faint'}`}>{formatNumber(n)}</span>
              <span className="flex items-start gap-1 text-[11px] leading-4 font-semibold text-muted">
                <span className="num">{i + 1}.</span>
                <span>{p.stages[s]}</span>
              </span>
            </>
          )
          const cls = `flex h-full flex-col rounded-xl border px-2 py-1.5 ${act ? 'border-gold-light bg-gold-soft' : 'border-line bg-surface'}`
          return (
            <li key={s}>
              {n > 0 ? (
                <a href={`#stage-${s}`} className={`${cls} transition hover:border-brand`}>
                  {tile}
                </a>
              ) : (
                <span className={cls}>{tile}</span>
              )}
            </li>
          )
        })}
      </ol>

      {shown.length === 0 ? (
        <p className="text-sm text-faint">{p.empty}</p>
      ) : (
        <Fit label={t.nav.pipeline}>
          <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-4">
            {shown.map((s) => {
              const list = cards.filter((c) => c.stage === s)
              const act = TEAM_ACTION_STAGES.includes(s)
              return (
                <section key={s} id={`stage-${s}`} className={`scroll-mt-2 rounded-2xl border bg-surface p-3 ${act ? 'border-gold-light' : 'border-line'}`}>
                  <h2 className="flex items-center justify-between gap-2 text-sm font-bold text-ink">
                    <span>{p.stages[s]}</span>
                    <span className={`num rounded-full px-2 text-xs leading-5 font-bold ${act ? 'bg-gold-soft text-gold' : 'bg-brand-soft text-brand'}`}>{formatNumber(list.length)}</span>
                  </h2>
                  <p className="mt-0.5 text-xs leading-5 text-muted">{p.todo[s]}</p>
                  <ul className="mt-2 grid gap-1.5">
                    {list.slice(0, PER_STAGE).map((c) => (
                      <li key={c.id}>
                        <Link href={`${base}/demandes/${c.id}${s === 'offer_sent' || s === 'accepted' || s === 'remarks' ? '#offre' : ''}`} className="block rounded-lg border border-line px-2.5 py-1.5 transition hover:border-brand">
                          <span className="flex items-center justify-between gap-2">
                            <span className="min-w-0 text-sm leading-5 font-semibold break-words text-ink">{c.citizen}</span>
                            <span className="num shrink-0 text-xs font-semibold text-brand">{ltr(c.ref)}</span>
                          </span>
                          <span className="block text-[11px] leading-4 break-words text-ink-soft">
                            {workLabel(c, t)}
                            {place(c) ? ` · ${place(c)}` : ''}
                            {' · '}
                            {c.offerRef && (s === 'offer_sent' || s === 'accepted' || s === 'remarks') ? (
                              <>
                                {t.clientOffer.title} <span className="num">{ltr(c.offerRef)}</span> · {formatDate(c.offerAt)}
                              </>
                            ) : (
                              formatDate(c.created_at)
                            )}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  {list.length > PER_STAGE && (
                    <p className="mt-1.5 text-xs text-muted">
                      <span className="num">{formatNumber(list.length - PER_STAGE)}</span> {p.more}
                    </p>
                  )}
                </section>
              )
            })}
          </div>
        </Fit>
      )}
    </>
  )
}
