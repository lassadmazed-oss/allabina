import Link from 'next/link'
import Icon from '@/components/Icon'
import { Card, PageHeader } from '@/components/ui'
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

  return (
    <>
      <PageHeader title={t.nav.pipeline} lede={p.lede} />

      {/* النتيجة فوق: كم حريف في كلّ مرحلة */}
      <ol id="pipeline-summary" className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
        {PIPELINE_STAGES.map((s, i) => {
          const n = cards.filter((c) => c.stage === s).length
          const act = TEAM_ACTION_STAGES.includes(s) && n > 0
          return (
            <li key={s}>
              <a href={`#stage-${s}`} className={`flex h-full flex-col rounded-xl border px-3 py-2.5 transition hover:border-brand ${act ? 'border-gold-light bg-gold-soft' : 'border-line bg-surface'}`}>
                <span className="flex items-center gap-1.5 text-xs font-semibold text-muted">
                  <span className="num grid size-5 place-items-center rounded-full bg-brand-soft text-[11px] font-bold text-brand">{i + 1}</span>
                  {p.stages[s]}
                </span>
                <span className={`num display mt-1 text-2xl font-extrabold ${act ? 'text-gold' : 'text-brand'}`}>{formatNumber(n)}</span>
              </a>
            </li>
          )
        })}
      </ol>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {stages.map((s) => {
          const list = cards.filter((c) => c.stage === s)
          return (
            <section key={s} id={`stage-${s}`} className="scroll-mt-4">
              <Card
                title={`${p.stages[s]}`}
                hint={p.todo[s]}
                className={TEAM_ACTION_STAGES.includes(s) && list.length > 0 ? 'border-gold-light/70' : undefined}
              >
                {list.length === 0 ? (
                  <p className="text-sm text-faint">{p.empty}</p>
                ) : (
                  <ul className="grid gap-2">
                    {list.slice(0, PER_STAGE).map((c) => (
                      <li key={c.id}>
                        <Link href={`${base}/demandes/${c.id}${s === 'offer_sent' || s === 'accepted' || s === 'remarks' ? '#offre' : ''}`} className="block rounded-lg border border-line px-3 py-2 transition hover:border-brand">
                          <span className="flex items-center justify-between gap-2">
                            <span className="min-w-0 text-sm font-semibold break-words text-ink">{c.citizen}</span>
                            <span className="num shrink-0 text-xs font-semibold text-brand">{ltr(c.ref)}</span>
                          </span>
                          <span className="mt-0.5 block text-xs break-words text-ink-soft">
                            {workLabel(c, t)}
                            {place(c) ? ` · ${place(c)}` : ''}
                          </span>
                          <span className="mt-0.5 block text-[11px] text-faint">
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
                )}
                {list.length > PER_STAGE && (
                  <p className="mt-2 text-xs text-muted">
                    <span className="num">{formatNumber(list.length - PER_STAGE)}</span> {p.more}
                  </p>
                )}
              </Card>
            </section>
          )
        })}
      </div>

      {closed > 0 && (
        <p className="mt-5 text-sm">
          <Link href={sp.fermes ? `${base}/suivi` : `${base}/suivi?fermes=1#stage-closed`} className="inline-flex items-center gap-1.5 font-semibold text-brand underline underline-offset-4">
            <Icon name="file" className="size-4" />
            {sp.fermes ? p.hideClosed : p.showClosed} (<span className="num">{formatNumber(closed)}</span>)
          </Link>
        </p>
      )}
    </>
  )
}
