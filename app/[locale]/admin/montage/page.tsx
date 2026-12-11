import Link from 'next/link'
import Icon from '@/components/Icon'
import MetaLinkCard from '@/components/MetaLinkCard'
import { Empty, Pill, btnGhost, btnGold, btnSmall } from '@/components/ui'
import { Notice, PageHead } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { dayLabel } from '@/components/site'
import { updateIqtirahiStatusAction } from '@/lib/actions/iqtirahi'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { formatDate, formatNumber } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { getMontageFeedback } from '@/lib/iqtirahi-queries'
import { getMetaConnection, metaReady } from '@/lib/meta'
import { getMontageProjects } from '@/lib/montage-queries'
import { videoDownloadLinks, videoLinks } from '@/lib/site-video'
import { fileImage } from '@/lib/file-image'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).montage.title }
}

/**
 * المونتاج والنشر (25/11/2026): «صور كل مشروع دونك تجي تبع المشروع هذاك … الصور الكل تتلمّ في بلاصة بتاع المونتاج
 * … وتجيب اسم المشروع متاعها». بطاقة لكلّ مشروع فيه تصاور ولّا فيديوات، باسمو ومرجعو، الأحدث في الأوّل، وقدّاش
 * يستنّى الفرز. لمسؤول النشر والمونتاج وحدو (media.publish).
 */
export default async function MontagePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const m = t.montage
  // speed (Agent 1, 11/12/2026): the three reads need no session — they start with it; nothing is used before
  // `requireStaff`. The signed video links stay after it
  const dataRead = started(Promise.all([getMontageProjects(), getMetaConnection(), getMontageFeedback()]))
  await requireStaff(locale, 'media.publish')
  const [projects, meta, feedbacks] = await dataRead
  const feedbackPaths = feedbacks.map((f) => f.video_path).filter((p): p is string => Boolean(p))
  const [feedbackPlay, feedbackDown] = feedbackPaths.length > 0 ? await Promise.all([videoLinks(feedbackPaths), videoDownloadLinks(feedbackPaths)]) : [new Map<string, string>(), new Map<string, string>()]
  const ready = metaReady()
  const q = t.iqtirahi

  // admin compact (manager 09/12/2026, «admin compact»): no lede; the Meta link (its state) first, the clients' feedback
  // folded behind one line with its count (open again after «published» / «archived», which come back with ?ok=saved),
  // the projects' cards scroll inside their own box. Look only: same queries, actions and ids.
  return (
    <>
      <PageHead title={m.title} />
      <Notice ok={sp.ok} err={sp.err} t={t} />

      {/* ── الربط مع فيسبوك وإنستغرام (25/11/2026، «i want a full link»): مرّة وحدة، ومن بعد كلّ فيديو بضغطة ── */}
      <MetaLinkCard locale={locale} t={t} meta={meta} ready={ready} className="mb-3" />

      {/* ── شهادات وتقييمات الحرفاء («اقتراحي») الجاهزة للمونتاج والسوشيال ميديا ── */}
      {feedbacks.length > 0 && (
        <details className="ak-fold mb-3" open={sp.ok === 'saved' || sp.err === 'invalid'}>
          <summary>
            {q.montageTitle}
            <span className="num text-muted"> ({formatNumber(feedbacks.length)})</span>
          </summary>
          <div id="montage-iqtirahi">
          <p className="mb-3 text-xs leading-6 text-muted">{q.montageLede}</p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {feedbacks.map((fb) => {
              const playUrl = fb.video_path ? feedbackPlay.get(fb.video_path) : undefined
              const downUrl = fb.video_path ? feedbackDown.get(fb.video_path) : undefined
              return (
                <li key={fb.id} className="grid gap-3 rounded-2xl border border-line bg-surface-2 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-ink">{fb.citizen_name || '—'}</p>
                      <p className="text-xs text-muted">{formatDate(fb.created_at)}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Pill tone="gold">
                        <Icon name="star" className="me-1 size-3.5" />
                        <span className="num">{fb.rating}/5</span>
                      </Pill>
                      <Pill tone={fb.allow_social ? 'green' : 'gray'}>{fb.allow_social ? q.socialAllowed : q.internalOnly}</Pill>
                    </div>
                  </div>
                  {fb.message && <p className="text-sm leading-6 text-ink-soft">{fb.message}</p>}
                  {playUrl && <video src={playUrl} controls playsInline preload="metadata" className="aspect-video w-full rounded-xl bg-brand" />}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {downUrl && (
                      <a href={downUrl} className={`${btnGold} ${btnSmall} gap-1.5`}>
                        <Icon name="external" className="size-3.5" />
                        {q.downloadVideo}
                      </a>
                    )}
                    {fb.status !== 'published' && (
                      <form action={updateIqtirahiStatusAction}>
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="id" value={fb.id} />
                        <input type="hidden" name="status" value="published" />
                        <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                          {q.markPublished}
                        </button>
                      </form>
                    )}
                    <form action={updateIqtirahiStatusAction}>
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="id" value={fb.id} />
                      <input type="hidden" name="status" value="archived" />
                      <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                        {q.markArchived}
                      </button>
                    </form>
                  </div>
                </li>
              )
            })}
          </ul>
          </div>
        </details>
      )}

      {projects.length === 0 ? (
        <Empty>{m.empty}</Empty>
      ) : (
        <Fit min={260} label={m.title}>
        <ul id="montage-projects" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => (
            <li key={p.id}>
              <Link href={`/${locale}/admin/montage/${p.id}`} className="group block overflow-hidden rounded-xl border border-line bg-surface transition hover:border-brand">
                {p.cover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img {...fileImage(`/api/files/site/${p.cover}`, 'card')} alt="" loading="lazy" decoding="async" className="aspect-[16/9] w-full bg-surface-2 object-cover" />
                ) : (
                  <span aria-hidden="true" className="flex aspect-[16/9] w-full items-center justify-center bg-brand-deep text-4xl">
                    🎬
                  </span>
                )}
                <div className="grid gap-2 p-4">
                  <p className="display text-lg leading-7 font-bold text-brand group-hover:underline">{p.name}</p>
                  <p className="text-xs text-muted">
                    <span className="num">{p.ref}</span>
                    {p.last && (
                      <>
                        {' · '}
                        {m.lastUpload}: {dayLabel(p.last.slice(0, 10), locale)}
                      </>
                    )}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {p.toSort > 0 && (
                      <Pill tone="gold">
                        {m.toSort}: <span className="num ms-1">{formatNumber(p.toSort)}</span>
                      </Pill>
                    )}
                    <Pill tone="gray">
                      <span className="num me-1">{formatNumber(p.photos)}</span> {m.photos}
                    </Pill>
                    {p.videos > 0 && (
                      <Pill tone="gray">
                        <span className="num me-1">{formatNumber(p.videos)}</span> {m.videos}
                      </Pill>
                    )}
                    {p.finals > 0 && (
                      <Pill tone="blue">
                        <span className="num me-1">{formatNumber(p.finals)}</span> {m.finals}
                      </Pill>
                    )}
                    {p.story && <Pill tone={p.story === 'published' ? 'green' : 'gray'}>{t.chantier.storyStatus[p.story]}</Pill>}
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
        </Fit>
      )}
    </>
  )
}
