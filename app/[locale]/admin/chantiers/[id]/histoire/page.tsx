import { headers } from 'next/headers'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import Icon from '@/components/Icon'
import { MediaTile, dayLabel } from '@/components/site'
import { StoryTeamCard } from '@/components/StoryTeam'
import { Banner, Card, Empty, Field, Flash, PageHeader, Pill, btnDanger, btnGhost, btnGold, btnPrimary, btnSmall, inputCls } from '@/components/ui'
import { publishStoryAction, removeSiteMediaAction, saveStoryAction, setStoryMediaAction } from '@/lib/actions/sites'
import { requireStaff } from '@/lib/auth'
import { formatNumber } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getMedia, getPhases, getSiteProject, getSiteStaff, getStory, getStoryAccess, getStoryMembers, isVideoFile } from '@/lib/site-queries'
import { videoLinks } from '@/lib/site-video'
import { byPhase, storyReady } from '@/lib/sites'
import { fileImage } from '@/lib/file-image'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.storyTitle }
}

/**
 * قصّة النجاح — «كلّ بناء نعملوه قصّة نجاح». هنا تُحضَّر الصفحة العمومية:
 * عنوانٌ وتقديم باللغتين، والصور التي تُعرض (المختارة وحدها). النشر قرار من يصادق.
 * لا اسم حريف ولا عنوان ولا مبلغ يخرج للعموم: الصفحة العمومية تقرأ هذا الجدول وصوره المختارة.
 *
 * القصّة مهمّة وحدها (25/11/2026): يدخلها من كُلّف بها ولو لم يكن في فريق أشغال الحضيرة، ومن يحضّر القصص
 * في حضيرة يدخلها، ومن يكلّف. المونتاج والنشر (25/11/2026): اللي يصوّر يبعث للخام برك؛ مسؤول النشر والمونتاج
 * (media.publish) وحدو يختار، يكتب العنوان، وينشر.
 */
export default async function SiteStoryPage({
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
  const session = await requireStaff(locale, 'sites.work')
  if (!isUuid(id)) notFound()
  const access = await getStoryAccess(session, id)
  if (!access) notFound()

  const site = `/${locale}/admin/chantiers/${id}`
  const [project, story, media, phases, h, team, staff] = await Promise.all([
    getSiteProject(id),
    getStory(id),
    getMedia(id),
    getPhases(),
    headers(),
    getStoryMembers(id),
    access.manage ? getSiteStaff() : Promise.resolve([]),
  ])
  if (!project) notFound()
  // الفيديو المرفوع يتشاف برابط موقّع قصير الأجل
  const links = await videoLinks(media.filter(isVideoFile).map((m) => m.storage_path as string))

  const published = story?.status === 'published'
  // الاختيار والكتابة والنشر لمسؤول النشر وحدو؛ غيرو يشوف ويبعث للخام
  const closed = !access.publisher
  const chosen = media.filter((m) => m.in_story)
  const chosenPhotos = chosen.filter((m) => m.kind === 'photo')
  const ready = storyReady(story, chosenPhotos.length)
  const mediaOf = byPhase(media)
  const sections = [...phases.map((p) => ({ code: p.code, name: nameOf(locale, p) })), { code: '', name: t.chantier.noPhase }]

  const publicPath = story ? `/${locale}/realisations/${story.slug}` : ''
  const publicUrl = story ? `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host') ?? ''}${publicPath}` : ''
  const shareTitle = story ? (locale === 'fr' ? story.title_fr : story.title_ar) : ''

  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="project_id" value={id} />
    </>
  )
  const addTile = 'flex min-h-28 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-line bg-surface px-4 py-5 text-center transition hover:border-brand'

  return (
    <>
      <PageHeader
        title={t.chantier.storyTitle}
        lede={`${project.name} · ${project.ref}`}
        action={
          access.publisher ? (
            <Link id="story-montage" href={`/${locale}/admin/montage/${id}`} className={btnGhost}>
              {t.montage.openProject}
            </Link>
          ) : access.site ? (
            <Link href={site} className={btnGhost}>
              {t.chantier.backToSite}
            </Link>
          ) : undefined
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Pill tone={published ? 'green' : 'gray'}>{t.chantier.storyStatus[published ? 'published' : 'draft']}</Pill>
        <span className="text-sm text-muted">
          {t.chantier.inStory}: <span className="num font-bold text-ink">{formatNumber(chosen.length)}</span>
        </span>
        {published && (
          <Link href={publicPath} target="_blank" rel="opener" className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
            {t.chantier.publicLink}
          </Link>
        )}
      </div>
      {closed && (
        <div id="story-raw-note" className="mb-4">
          <Banner tone="info">{t.montage.rawNote}</Banner>
        </div>
      )}

      {/* ── مسار قصّة النجاح بخطوات واضحة لمسؤول النشر ── */}
      {!closed && (
        <nav id="story-steps" aria-label={t.chantier.storyTitle} className="mb-4 flex flex-wrap gap-2 text-xs font-bold">
          <a href="#story-media" className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3.5 text-ink transition hover:border-brand">
            <span className="num grid size-5 place-items-center rounded-full bg-brand text-[11px] font-extrabold text-gold-light">1</span>
            {t.admin3.sites.storyStepMedia}
          </a>
          <a href="#story-info" className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3.5 text-ink transition hover:border-brand">
            <span className="num grid size-5 place-items-center rounded-full bg-brand-soft text-[11px] font-extrabold text-brand">2</span>
            {t.admin3.sites.storyStepInfo}
          </a>
          <a href="#story-publish" className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-gold-light bg-gold-soft px-3.5 text-ink transition hover:border-brand">
            <span className="num grid size-5 place-items-center rounded-full bg-brand text-[11px] font-extrabold text-gold-light">3</span>
            {t.admin3.sites.storyStepPublish}
          </a>
        </nav>
      )}

      {/* ── زيد للقصّة: تصاور وفيديو لقاء — كلّ بوطون شاشتو ── */}
      <StoryTeamCard projectId={id} members={team} candidates={staff} canManage={access.manage} me={session.userId} locale={locale} t={t} />

      {access.prepare && (
        <div id="story-add" className="mb-5 grid gap-3 sm:grid-cols-2">
          <Link id="story-add-photos" href={`${site}/histoire/photos`} className={addTile}>
            <span aria-hidden="true" className="grid size-12 place-items-center rounded-2xl bg-brand text-gold-light">
              <Icon name="camera" className="size-6" />
            </span>
            <span className="display mt-1 text-lg font-bold text-brand">{t.chantier.storyAddPhotos}</span>
            <span className="text-xs text-muted">{t.chantier.storyAddPhotosHint}</span>
          </Link>
          <Link id="story-add-video" href={`${site}/histoire/video`} className={addTile}>
            <span aria-hidden="true" className="grid size-12 place-items-center rounded-2xl bg-gold-soft text-gold">
              <Icon name="play" className="size-6" />
            </span>
            <span className="display mt-1 text-lg font-bold text-brand">{t.chantier.storyAddVideo}</span>
            <span className="text-xs text-muted">{t.chantier.storyAddVideoHint}</span>
          </Link>
        </div>
      )}

      {/* ── العنوان والتقديم: مطويّ للمصوّر باش شاشتو تقعد خفيفة، ومفتوح لمسؤول النشر ── */}
      {closed ? (
        <details id="story-info" className="rounded-2xl border border-line bg-surface">
          <summary className="cursor-pointer px-4 py-3.5 text-sm font-bold text-ink">{t.admin3.sites.storyDetailsToggle}</summary>
          <div className="border-t border-line p-4">
            <form action={saveStoryAction} className="grid gap-4">
              {hidden}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t.chantier.storyTitleAr} hint={t.chantier.storyTitleHint}>
                  <input id="story-title-ar" name="title_ar" dir="rtl" required minLength={2} maxLength={120} defaultValue={story?.title_ar ?? ''} disabled={closed} className="ui-input" />
                </Field>
                <Field label={t.chantier.storyTitleFr}>
                  <input id="story-title-fr" name="title_fr" dir="ltr" required minLength={2} maxLength={120} defaultValue={story?.title_fr ?? ''} disabled={closed} className="ui-input" />
                </Field>
                <Field label={t.chantier.storySummaryAr} optional={t.common.optional}>
                  <textarea id="story-summary-ar" name="summary_ar" dir="rtl" rows={4} maxLength={1500} defaultValue={story?.summary_ar ?? ''} disabled={closed} className={`${inputCls} leading-7`} />
                </Field>
                <Field label={t.chantier.storySummaryFr} optional={t.common.optional}>
                  <textarea id="story-summary-fr" name="summary_fr" dir="ltr" rows={4} maxLength={1500} defaultValue={story?.summary_fr ?? ''} disabled={closed} className={`${inputCls} leading-7`} />
                </Field>
              </div>
            </form>
          </div>
        </details>
      ) : (
        <div id="story-info" className="scroll-mt-4">
          <Card title={t.chantier.storyTitle} hint={t.chantier.storyLede}>
            <form action={saveStoryAction} className="grid gap-4">
              {hidden}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t.chantier.storyTitleAr} hint={t.chantier.storyTitleHint}>
                  <input id="story-title-ar" name="title_ar" dir="rtl" required minLength={2} maxLength={120} defaultValue={story?.title_ar ?? ''} disabled={closed} className="ui-input" />
                </Field>
                <Field label={t.chantier.storyTitleFr}>
                  <input id="story-title-fr" name="title_fr" dir="ltr" required minLength={2} maxLength={120} defaultValue={story?.title_fr ?? ''} disabled={closed} className="ui-input" />
                </Field>
                <Field label={t.chantier.storySummaryAr} optional={t.common.optional}>
                  <textarea id="story-summary-ar" name="summary_ar" dir="rtl" rows={5} maxLength={1500} defaultValue={story?.summary_ar ?? ''} disabled={closed} className={`${inputCls} leading-7`} />
                </Field>
                <Field label={t.chantier.storySummaryFr} optional={t.common.optional}>
                  <textarea id="story-summary-fr" name="summary_fr" dir="ltr" rows={5} maxLength={1500} defaultValue={story?.summary_fr ?? ''} disabled={closed} className={`${inputCls} leading-7`} />
                </Field>
              </div>

              {chosenPhotos.length > 0 && (
                <fieldset>
                  <legend className="mb-2 block text-xs font-semibold text-ink-soft">{t.chantier.cover}</legend>
                  <div className="flex flex-wrap gap-2">
                    <label className="cursor-pointer">
                      <input type="radio" name="cover_media_id" value="" defaultChecked={!story?.cover_media_id} disabled={closed} className="peer sr-only" />
                      <span className="grid h-20 w-28 place-items-center rounded-lg border-2 border-line-strong bg-canvas px-2 text-center text-xs font-medium text-muted peer-checked:border-gold-light peer-checked:text-brand">
                        {t.chantier.coverAuto}
                      </span>
                    </label>
                    {chosenPhotos.map((m) => (
                      <label key={m.id} className="cursor-pointer">
                        <input type="radio" name="cover_media_id" value={m.id} defaultChecked={story?.cover_media_id === m.id} disabled={closed} className="peer sr-only" />
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img {...fileImage(`/api/files/site/${m.id}`, 'small')} alt={m.caption ?? ''} loading="lazy" className="h-20 w-28 rounded-lg border-2 border-transparent object-cover peer-checked:border-gold-light" />
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}

              <div>
                <button type="submit" className={btnPrimary}>
                  {t.common.save}
                </button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* ── النشر والمشاركة ── */}
      <div id="story-publish" className="mt-5 scroll-mt-4">
        <Card>
          {!ready && <p className="text-sm text-muted">{t.err.story_incomplete}</p>}
          {ready && !access.publisher && !published && <p className="text-sm text-muted">{t.chantier.publishByDirection}</p>}
          {story && access.publisher && (ready || published) && (
            <form action={publishStoryAction} className="flex flex-wrap items-center gap-3">
              {hidden}
              <input type="hidden" name="to" value={published ? 'draft' : 'published'} />
              <button type="submit" className={published ? btnDanger : `${btnGold} min-h-12 px-6 text-base`}>
                {published ? t.chantier.unpublish : t.chantier.publish}
              </button>
            </form>
          )}
          {published && (
            <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
              <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(publicUrl)}`} target="_blank" rel="noopener noreferrer" className={btnPrimary}>
                {t.chantier.shareFacebook}
              </a>
              <a href={`https://wa.me/?text=${encodeURIComponent(`${shareTitle} ${publicUrl}`)}`} target="_blank" rel="noopener noreferrer" className={btnGhost}>
                {t.chantier.shareWhatsapp}
              </a>
            </div>
          )}
          <p className="mt-4 text-xs leading-6 text-faint">{t.chantier.socialLater}</p>
        </Card>
      </div>

      {/* ── صور القصّة ── */}
      <div id="story-media" className="mt-5 scroll-mt-4">
        <Card title={t.chantier.pickTitle} hint={t.chantier.pickHint}>
        {!story ? (
          <Empty>{t.chantier.saveFirst}</Empty>
        ) : media.length === 0 ? (
          <Empty>{t.chantier.noPhotos}</Empty>
        ) : (
          <div className="grid gap-5">
            {sections.map((section) => {
              const list = mediaOf.get(section.code) ?? []
              if (list.length === 0) return null
              return (
                <section key={section.code || 'none'}>
                  <h3 className="mb-2 text-sm font-bold text-brand">{section.name}</h3>
                  <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
                    {list.map((m) => (
                      <li key={m.id} className={m.in_story ? 'rounded-xl ring-2 ring-gold' : ''}>
                        <MediaTile media={m} t={t} src={m.storage_path ? links.get(m.storage_path) : undefined}>
                          <span className="text-xs text-faint">{dayLabel(m.taken_on, locale)}</span>
                          {m.discarded_at && <Pill tone="gray">{t.montage.discarded}</Pill>}
                          <div className="flex flex-wrap gap-2">
                            {!closed && !m.discarded_at && (
                              <form action={setStoryMediaAction} className="min-w-0 flex-1">
                                {hidden}
                                <input type="hidden" name="media_id" value={m.id} />
                                <input type="hidden" name="on" value={m.in_story ? '0' : '1'} />
                                <button type="submit" className={`${m.in_story ? btnGhost : btnGold} ${btnSmall} w-full`}>
                                  {m.in_story ? t.chantier.removeFromStory : t.chantier.addToStory}
                                </button>
                              </form>
                            )}
                            {!m.in_story && (access.publisher || access.site !== null || m.uploaded_by === session.userId) && (
                              <form action={removeSiteMediaAction}>
                                {hidden}
                                <input type="hidden" name="media_id" value={m.id} />
                                <input type="hidden" name="back" value="histoire" />
                                <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                                  {t.common.remove}
                                </button>
                              </form>
                            )}
                          </div>
                        </MediaTile>
                      </li>
                    ))}
                  </ul>
                </section>
              )
            })}
          </div>
        )}
        </Card>
      </div>
    </>
  )
}
