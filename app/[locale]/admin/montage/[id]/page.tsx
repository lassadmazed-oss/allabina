import Link from 'next/link'
import { notFound } from 'next/navigation'
import FinalVideoInput from '@/components/FinalVideoInput'
import { MediaTile, dayLabel } from '@/components/site'
import { Notice, PageHead } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { Pill, btnGhost, btnGold, btnPrimary, btnSmall, inputCls } from '@/components/ui'
import { finishInstagramAction, publishFacebookAction, publishInstagramAction } from '@/lib/actions/meta'
import { discardMediaAction, removePostAction, savePostAction } from '@/lib/actions/montage'
import { setStoryMediaAction } from '@/lib/actions/sites'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatNumber } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getMetaConnection } from '@/lib/meta'
import { getDict, toLocale } from '@/lib/i18n'
import { NETWORKS, sectionOf } from '@/lib/montage'
import { getMediaPosts } from '@/lib/montage-queries'
import { getMedia, getSiteProject, getStory, isVideoFile, type Media } from '@/lib/site-queries'
import { videoDownloadLinks, videoLinks } from '@/lib/site-video'
import { VIDEO_MAX_BYTES } from '@/lib/story-media'
import KeepFold from '@/components/admin/kit/KeepFold'
import { started } from '@/lib/early-read'

// «انشر مباشرة» على إنستغرام يستنّى الفيديو يتحضّر (حتّى نصف دقيقة) داخل نفس العملية: المدّة العادية (300 ثانية)
// تكفي (السرعة 6، 03/12/2026) — والصفحة في نفس الخادم متاع بقيّة الإدارة، اللي يقعد سخون

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).montage.title }
}

/**
 * المونتاج والنشر لمشروع واحد (25/11/2026): «تصورها الكل يجيو في انترفاس واحدة للمونتاج». الخام الكلّ (فريق القصّة
 * وتقارير اليوم)، الجديد في الأوّل: يختار للقصّة، ينحّي الزايد، يهبّط. ثمّ الفيديو النهائي بعد المونتاج، وروابط
 * نشرو على فيسبوك وإنستغرام وتيك توك. لمسؤول النشر والمونتاج وحدو.
 * Admin compact (owner 08/12/2026, part B): no lede; «open the story» on the title's row and the story's state as one
 * line; the raw photos and videos to sort first, in a box that scrolls; the final videos, what is in the story and
 * what was set aside each folded behind one line with its count.
 */
export default async function MontageProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const m = t.montage
  // السرعة (11/12/2026، «الإدارة رزينة»): كانت 4 موجات. الحضيرة والقصّة والصور وربط Meta يبداو مع الجلسة؛ روابط
  // الفيديوهات والمنشورات كي توصل الصور (مع بعضهم، موش وحدة ورا وحدة). نفس الأبواب بنفس الترتيب (الجلسة، المعرّف،
  // الحضيرة)؛ القراية اللي تبدات قبل الباب ما تبان كان بعدو.
  const valid = isUuid(id)
  const projectRead = started(valid ? getSiteProject(id) : Promise.resolve(null))
  const storyRead = started(valid ? getStory(id) : Promise.resolve(null))
  const mediaRead = started(valid ? getMedia(id) : Promise.resolve(null))
  // المنشورات على الفيديوهات «النهائية» برك (نفس الفرز اللي تحت)
  const postsRead = started(mediaRead.then((media) => getMediaPosts((media ?? []).filter((x) => sectionOf(x) === 'final').map((f) => f.id))))
  const metaRead = started(getMetaConnection())
  await requireStaff(locale, 'media.publish')
  if (!valid) notFound()
  // الروابط الموقّعة ما تتعملش قبل الجلسة: تبدا هنا، كيف توصل الصور
  const linksRead = started(
    mediaRead.then((media) => {
      const files = (media ?? []).filter(isVideoFile).map((v) => v.storage_path as string)
      return Promise.all([videoLinks(files), videoDownloadLinks(files)])
    }),
  )

  const [project, story, mediaRows] = await Promise.all([projectRead, storyRead, mediaRead])
  if (!project) notFound()
  const media = mediaRows ?? []
  // الجديد في الأوّل
  const newest = [...media].sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
  const [[play, download], posts, meta] = await Promise.all([linksRead, postsRead, metaRead])
  const finals = newest.filter((x) => sectionOf(x) === 'final')
  const raw = newest.filter((x) => sectionOf(x) === 'raw')
  const chosen = newest.filter((x) => sectionOf(x) === 'story')
  const discarded = newest.filter((x) => sectionOf(x) === 'discarded')

  const page = `/${locale}/admin/montage/${id}`
  const storyPage = `/${locale}/admin/chantiers/${id}/histoire`
  const published = story?.status === 'published'
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="project_id" value={id} />
    </>
  )
  const errors = { generic: t.err.generic, not_found: t.err.not_found, forbidden: t.err.forbidden, video_type: t.err.video_type, video_too_big: t.err.video_too_big, file_missing: t.err.file_missing }

  /** من وين جات، شكون بعثها، ووقتاش — وزرّ التهبيط */
  const about = (x: Media) => (
    <>
      <span className="text-xs text-muted">
        {x.is_final ? m.finalTitle : x.report_id ? m.fromReport : m.fromStory}
        {x.uploader && ` · ${m.by}: ${x.uploader}`}
      </span>
      <span className="text-xs text-faint">{dayLabel(x.taken_on, locale)}</span>
      {(x.kind === 'photo' || x.storage_path) && (
        <a
          href={x.kind === 'photo' ? `/api/files/site/${x.id}` : (download.get(x.storage_path as string) ?? '#')}
          download
          className="text-xs font-semibold text-brand underline-offset-4 hover:underline"
        >
          {m.download}
        </a>
      )}
    </>
  )
  const storyToggle = (x: Media) => (
    <form action={setStoryMediaAction} className="min-w-0 flex-1">
      {hidden}
      <input type="hidden" name="back" value="montage" />
      <input type="hidden" name="media_id" value={x.id} />
      <input type="hidden" name="on" value={x.in_story ? '0' : '1'} />
      <button type="submit" className={`${x.in_story ? btnGhost : btnGold} ${btnSmall} w-full`}>
        {x.in_story ? t.chantier.removeFromStory : t.chantier.addToStory}
      </button>
    </form>
  )
  const discardButton = (x: Media, to: 'discard' | 'restore') => (
    <form action={discardMediaAction}>
      {hidden}
      <input type="hidden" name="media_id" value={x.id} />
      <input type="hidden" name="to" value={to} />
      <button type="submit" className={`${btnGhost} ${btnSmall}`}>
        {to === 'discard' ? m.discard : m.restore}
      </button>
    </form>
  )
  const grid = (list: Media[], actions: (x: Media) => React.ReactNode) => (
    <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
      {list.map((x) => (
        <li key={x.id} className={x.in_story ? 'rounded-xl ring-2 ring-gold' : ''}>
          <MediaTile media={x} t={t} src={x.storage_path ? play.get(x.storage_path) : undefined}>
            {about(x)}
            <div className="flex flex-wrap gap-2">{actions(x)}</div>
          </MediaTile>
        </li>
      ))}
    </ul>
  )

  return (
    <>
      <PageHead
        title={project.name}
        sub={project.ref}
        back={{ href: `/${locale}/admin/montage`, label: m.title }}
      >
        {/* under the title, not beside it: its label is long, and on a phone the head row never wraps */}
        <Link id="montage-story" href={storyPage} className={`${btnPrimary} ${btnSmall} w-fit`}>
          {m.storyOpen}
        </Link>
      </PageHead>
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <KeepFold />

      {/* ── قصّة النجاح على موقعنا: سطر واحد ── */}
      <p className="mb-2.5 flex flex-wrap items-center gap-2 text-sm">
        <Pill tone={published ? 'green' : 'gray'}>{t.chantier.storyStatus[published ? 'published' : 'draft']}</Pill>
        <span className="text-muted">
          {t.chantier.inStory}: <span className="num font-bold text-ink">{formatNumber(chosen.length + finals.filter((f) => f.in_story).length)}</span>
        </span>
        {published && story && (
          <Link href={`/${locale}/realisations/${story.slug}`} target="_blank" rel="opener" className="font-semibold text-brand underline-offset-4 hover:underline">
            {t.chantier.publicLink}
          </Link>
        )}
      </p>

      {/* ── الخام: الجديد في الأوّل — هو الخدمة، في صندوق يتمرّر ── */}
      <h2 className="mb-1.5 text-sm font-bold text-ink">
        {m.rawTitle} <span className="num font-normal text-muted">· {formatNumber(raw.length)}</span>
      </h2>
      {raw.length === 0 ? (
        <p className="mb-2.5 text-sm text-muted">{m.rawEmpty}</p>
      ) : (
        <Fit className="mb-2.5" label={m.rawTitle} min={280}>
          {grid(raw, (x) => (
            <>
              {storyToggle(x)}
              {discardButton(x, 'discard')}
            </>
          ))}
        </Fit>
      )}

      <div className="ak-folds">
      {/* ── الفيديو النهائي بعد المونتاج، ووين تنشر — مطويّ بعددو ── */}
      <details className="ak-fold">
        <summary>
          {m.finalTitle} <span className="num text-muted">· {formatNumber(finals.length)}</span>
        </summary>
        <div>
        <p className="mb-3 text-xs text-muted">
          {m.finalLimit} <span className="num font-semibold">{formatNumber(Math.round(VIDEO_MAX_BYTES / (1024 * 1024)))}</span> MB
        </p>
        <FinalVideoInput
          locale={locale}
          projectId={id}
          donePath={`${page}?ok=final_video_added#final-videos`}
          errors={errors}
          labels={{ pick: m.finalPick, caption: m.finalCaption, send: m.finalSend, uploading: m.uploading, saving: m.saving, tooBig: m.tooBig }}
        />
        {/* المنشورات (30/11/2026): كلّ فيديو نهائي يجي زادة بمنشور حاضر، يتصادق عليه غادي */}
        <p className="mt-3 text-xs leading-6 text-muted">
          {t.social.fromMontage}{' '}
          <Link href={`/${locale}/admin/publications`} className="font-semibold text-brand underline">
            {t.social.openPublications}
          </Link>
        </p>
        <div id="final-videos" className="mt-3 grid gap-3 border-t border-line pt-3">
          {finals.length === 0 ? (
            <p className="text-sm text-muted">{m.finalEmpty}</p>
          ) : (
            finals.map((f) => {
              const done = new Map((posts.get(f.id) ?? []).map((p) => [p.network, p]))
              return (
                <article key={f.id} className={`grid gap-4 rounded-xl border p-3 md:grid-cols-[minmax(0,18rem)_1fr] ${f.in_story ? 'border-gold-light' : 'border-line'}`}>
                  <MediaTile media={f} t={t} src={f.storage_path ? play.get(f.storage_path) : undefined}>
                    {about(f)}
                    <div className="flex flex-wrap gap-2">{storyToggle(f)}</div>
                  </MediaTile>
                  <div>
                    <p className="text-sm font-bold text-brand">{m.postTitle}</p>
                    <p className="mt-1 mb-3 text-xs leading-6 text-muted">{m.postHint}</p>
                    <ul className="grid gap-3">
                      {NETWORKS.map((n) => {
                        const post = done.get(n)
                        // مباشرة من المنصّة: فيسبوك كي تكون الصفحة مربوطة، وإنستغرام كي يكون مربوط بالصفحة (تيك توك باليد)
                        const direct = n === 'facebook' ? meta !== null : n === 'instagram' ? Boolean(meta?.igUserId) : false
                        const hiddenMedia = (
                          <>
                            {hidden}
                            <input type="hidden" name="media_id" value={f.id} />
                          </>
                        )
                        return (
                          <li key={n} id={`post-${f.id}-${n}`} className="rounded-lg border border-line px-3 py-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-ink">{m.networks[n]}</span>
                              {post?.status === 'done' && (
                                <Pill tone="green">
                                  {m.posted}
                                  {post.via_api && ` · ${m.viaApp}`}
                                </Pill>
                              )}
                            </div>
                            {post?.status === 'pending' ? (
                              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                                <span className="text-muted">{m.igProcessing}</span>
                                <form action={finishInstagramAction}>
                                  {hiddenMedia}
                                  <button type="submit" className={`${btnGold} ${btnSmall}`}>
                                    {m.igFinish}
                                  </button>
                                </form>
                              </div>
                            ) : post ? (
                              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                                {post.url && (
                                  <a href={post.url} target="_blank" rel="noopener noreferrer nofollow" dir="ltr" className="max-w-full truncate font-semibold text-brand underline-offset-4 hover:underline">
                                    {post.url}
                                  </a>
                                )}
                                <span className="text-faint">
                                  <span className="num">{formatDate(post.posted_at)}</span>
                                  {post.posted_by && ` · ${post.posted_by}`}
                                </span>
                                <form action={removePostAction}>
                                  {hidden}
                                  <input type="hidden" name="media_id" value={f.id} />
                                  <input type="hidden" name="network" value={n} />
                                  <button type="submit" className="cursor-pointer font-semibold text-bad underline-offset-4 hover:underline">
                                    {m.postRemove}
                                  </button>
                                </form>
                              </div>
                            ) : (
                              <div className="mt-2 grid gap-2">
                                {direct && (
                                  <form action={n === 'facebook' ? publishFacebookAction : publishInstagramAction}>
                                    {hiddenMedia}
                                    <button id={`publish-${f.id}-${n}`} type="submit" className={`${btnPrimary} ${btnSmall}`}>
                                      {m.publishNow}
                                    </button>
                                  </form>
                                )}
                                <form action={savePostAction} className="flex flex-wrap gap-2">
                                  {hidden}
                                  <input type="hidden" name="media_id" value={f.id} />
                                  <input type="hidden" name="network" value={n} />
                                  <input name="url" type="url" required dir="ltr" placeholder="https://" aria-label={`${m.postUrl} · ${m.networks[n]}`} className={`${inputCls} min-w-0 flex-1`} />
                                  <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                                    {m.postSave}
                                  </button>
                                </form>
                              </div>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                </article>
              )
            })
          )}
        </div>
        {!meta && <p className="mt-3 text-xs leading-6 text-faint">{t.chantier.socialLater}</p>}
        </div>
      </details>

      {/* ── في القصّة — مطويّ بعددو ── */}
      <details className="ak-fold">
        <summary>
          {m.storyTitle} <span className="num text-muted">· {formatNumber(chosen.length)}</span>
        </summary>
        <div>
        {chosen.length === 0 ? (
          <p className="text-sm text-muted">{m.storyEmpty}</p>
        ) : (
          grid(chosen, (x) => (
            <>
              {storyToggle(x)}
              {discardButton(x, 'discard')}
            </>
          ))
        )}
        </div>
      </details>

      {/* ── المنحّاة: متخبّية، ترجع بضغطة ── */}
      {discarded.length > 0 && (
        <details id="montage-discarded" className="ak-fold">
          <summary>
            {m.discardedTitle} <span className="num text-muted">· {formatNumber(discarded.length)}</span>
          </summary>
          <div>{grid(discarded, (x) => discardButton(x, 'restore'))}</div>
        </details>
      )}
      </div>
    </>
  )
}
