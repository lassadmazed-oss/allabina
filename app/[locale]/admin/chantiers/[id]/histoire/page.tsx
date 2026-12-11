import { headers } from 'next/headers'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { StepBar, Tag } from '@/components/EspAdminParts'
import Icon from '@/components/Icon'
import { MediaTile, dayLabel } from '@/components/site'
import { StoryTeamCard } from '@/components/StoryTeam'
import { Banner, Card, Empty, Field, Pill, btnDanger, btnGhost, btnGold, btnPrimary, btnSmall, inputCls } from '@/components/ui'
import { Notice, PageHead } from '@/components/admin/kit'
import { publishStoryAction, removeSiteMediaAction, saveStoryAction, setStoryMediaAction } from '@/lib/actions/sites'
import { requireStaff } from '@/lib/auth'
import { storyQuality, storySteps } from '@/lib/esp-admin'
import { formatNumber } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { espAdmin } from '@/lib/i18n/esp-admin'
import { fill } from '@/lib/lbina-text'
import { getMedia, getPhases, getSiteProject, getSiteStaff, getStory, getStoryAccess, getStoryMembers, isVideoFile } from '@/lib/site-queries'
import { videoLinks } from '@/lib/site-video'
import { byPhase, storyReady } from '@/lib/sites'
import { fileImage } from '@/lib/file-image'
import { photoLink, photoMeta } from '@/lib/photo-view'
import Fit from '@/components/admin/kit/Fit'
import '@/styles/v4/admin-fit.css'
import KeepFold from '@/components/admin/kit/KeepFold'
import { started } from '@/lib/early-read'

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
 *
 * «استوديو التصميم» A6 (07/12/2026): شريط 3 خطوات (التصاور والفيديو ← المعطيات والعنوان ← النشر)؛ فوق، لمسؤول النشر،
 * بطاقة القصّة كيما الماكيت (التصاور المختارة + «زيد صورة / فيديو»، مراقبة الجودة، والزرّ الذهبي «انشر»)؛ وللمصوّر شاشة
 * خفيفة: يرفع بضغطة، والإعدادات المقفولة مطويّة. شرط النشر ما تبدّلش (storyReady = اللازم في مراقبة الجودة).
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
  // السرعة (11/12/2026، «الإدارة رزينة»): قرايات الحضيرة تبدا مع الجلسة، موش بعد «يشوفها؟». الأبواب هي هي وبنفس
  // الترتيب (الجلسة، المعرّف، الباب)؛ القراية اللي تبدات قبل الباب ما تبان كان بعدو (lib/early-read.ts).
  const valid = isUuid(id)
  const dataRead = started(valid ? Promise.all([getSiteProject(id), getStory(id), getMedia(id), getPhases(), getStoryMembers(id)]) : Promise.resolve(null))
  const session = await requireStaff(locale, 'sites.work')
  if (!valid) notFound()
  // الفيديو المرفوع يتشاف برابط موقّع قصير الأجل (يبدا كي توصل الصور، وموش قبل الجلسة)
  const linksRead = started(dataRead.then((d) => videoLinks((d?.[2] ?? []).filter(isVideoFile).map((m) => m.storage_path as string))))
  // فريق القصّة يتكوّن (access.manage = باب الحضيرة + sites.team، lib/sites.ts storyAccessOf): قائمة الخدّامة تبدا مع
  // الباب لمن عندو sites.team، وتتستعمل كان access.manage كيما قبل
  const staffRead = started(session.permissions.has('sites.team') ? getSiteStaff() : Promise.resolve([]))
  const access = await getStoryAccess(session, id)
  if (!access) notFound()

  const site = `/${locale}/admin/chantiers/${id}`
  const [[project, story, media, phases, team], h, staff, links] = await Promise.all([
    dataRead.then((d) => d!),
    headers(),
    access.manage ? staffRead : Promise.resolve([]),
    linksRead,
  ])
  if (!project) notFound()

  const e = espAdmin(locale)
  const st = e.story
  const published = story?.status === 'published'
  // الاختيار والكتابة والنشر لمسؤول النشر وحدو؛ غيرو يشوف ويبعث للخام
  const closed = !access.publisher
  const chosen = media.filter((m) => m.in_story)
  const chosenPhotos = chosen.filter((m) => m.kind === 'photo')
  const ready = storyReady(story, chosenPhotos.length)
  const mediaOf = byPhase(media)
  const sections = [...phases.map((p) => ({ code: p.code, name: nameOf(locale, p) })), { code: '', name: t.chantier.noPhase }]

  // A6: مراقبة الجودة — اللازم هو شرط النشر نفسو، والمستحسن يحسّن القصّة
  const quality = storyQuality(story, chosen)
  const steps = storySteps(quality, published, media.length > 0)
  const mine = media.filter((m) => m.uploaded_by === session.userId).length
  const cover = chosenPhotos.find((m) => m.id === story?.cover_media_id) ?? chosenPhotos[0] ?? null
  const thumbs = cover ? [cover, ...chosenPhotos.filter((m) => m.id !== cover.id)].slice(0, 3) : []

  const publicPath = story ? `/${locale}/realisations/${story.slug}` : ''
  const publicUrl = story ? `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host') ?? ''}${publicPath}` : ''
  const shareTitle = story ? (locale === 'fr' ? story.title_fr : story.title_ar) : ''

  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="project_id" value={id} />
    </>
  )
  const addTile = 'flex items-center gap-3 rounded-[18px] border-2 border-dashed border-line bg-surface px-3 py-1.5 transition hover:border-ink'

  // مراقبة الجودة: كلّ شرط بعلامتو — اللازم الناقص أحمر، المستحسن الناقص رمادي
  const qualityList = (
    <ul id="story-quality" aria-label={st.quality} className="grid gap-1.5 @2xl:grid-cols-2">
      {quality.map((c) => (
        <li key={c.key} data-check={c.key} data-ok={c.ok ? '1' : '0'} className="flex items-start gap-2 text-sm leading-6">
          <span aria-hidden="true" className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${c.ok ? 'bg-ok-soft text-ok' : c.required ? 'bg-bad-soft text-bad' : 'bg-surface-2 text-muted'}`}>
            {c.ok ? '✓' : c.required ? '!' : '·'}
          </span>
          <span className={`min-w-0 flex-1 ${c.ok ? 'text-ink' : c.required ? 'font-semibold text-bad' : 'text-muted'}`}>{st.checks[c.key]}</span>
          <Tag tone={c.required ? (c.ok ? 'ok' : 'bad') : 'gray'}>{c.required ? st.required : st.advised}</Tag>
        </li>
      ))}
    </ul>
  )
  const badge = published ? <Tag tone="ok">✓ {st.published}</Tag> : ready ? <Tag tone="gold">{st.ready}</Tag> : <Tag tone="warn">{st.notReady}</Tag>

  // the publish card: open on top once the info is filled, else one row among the folds (admin compact, 09/12)
  const infoOpen = !closed && steps.info !== 'done'
  const publishBody = (
    <>
      <div className="grid items-start gap-3 @4xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="grid grid-cols-3 gap-2 @2xl:grid-cols-4">
          {thumbs.map((m) => (
            <a key={m.id} {...photoLink(m.id, { caption: m.caption, meta: photoMeta(m.uploader, dayLabel(m.taken_on, locale)) })} className="block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img {...fileImage(`/api/files/site/${m.id}`, 'small')} alt={m.caption ?? ''} loading="lazy" className="h-20 w-full rounded-[14px] object-cover" />
            </a>
          ))}
          {access.prepare && (
            <Link id="story-now-add" href={`${site}/histoire/photos`} className="grid h-20 place-items-center rounded-[14px] border-2 border-dashed border-line-strong px-2 text-center font-display text-xs font-semibold text-muted transition hover:border-ink hover:text-ink">
              {st.addTile}
            </Link>
          )}
          {thumbs.length === 0 && <p className="col-span-2 self-center text-sm text-muted">{st.noneChosen}</p>}
        </div>

        <div>
          <h2 className="font-display text-sm font-semibold text-ink">{st.quality}</h2>
          <p className="mb-2 text-xs leading-5 text-muted">{st.qualityHint}</p>
          {qualityList}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
        {badge}
        {story && (ready || published) ? (
          <form action={publishStoryAction} className="flex flex-wrap items-center gap-3">
            {hidden}
            <input type="hidden" name="to" value={published ? 'draft' : 'published'} />
            <button id="story-publish-go" type="submit" className={published ? btnDanger : `${btnGold} min-h-12 px-6 text-base`}>
              {published ? t.chantier.unpublish : t.chantier.publish}
            </button>
          </form>
        ) : (
          <p className="text-sm text-muted">{t.err.story_incomplete}</p>
        )}
      </div>
      {published && (
        <div className="flex flex-wrap gap-2 border-t border-line pt-3">
          <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(publicUrl)}`} target="_blank" rel="noopener noreferrer" className={btnPrimary}>
            {t.chantier.shareFacebook}
          </a>
          <a href={`https://wa.me/?text=${encodeURIComponent(`${shareTitle} ${publicUrl}`)}`} target="_blank" rel="noopener noreferrer" className={btnGhost}>
            {t.chantier.shareWhatsapp}
          </a>
        </div>
      )}
      <p className="text-xs leading-5 text-faint">{t.chantier.socialLater}</p>
    </>
  )

  return (
    <>
      <PageHead
        title={t.chantier.storyTitle}
        sub={`${project.name} · ${project.ref}`}
        action={
          access.publisher ? (
            <Link id="story-montage" href={`/${locale}/admin/montage/${id}`} className={btnGhost}>
              {t.montage.openProject}
            </Link>
          ) : undefined
        }
      />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <KeepFold />

      {/* ── A6: ثلاث خطوات — التصاور والفيديو ← المعطيات والعنوان ← النشر ── */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <StepBar
          className="min-w-0"
          id="story-steps"
          label={st.stepsLabel}
          stateLabel={e.pitch.stepState}
          steps={[
            { key: 'media', label: `${st.steps.media} ${fill(st.mediaCount, { n: formatNumber(chosen.length) })}`, state: steps.media, href: closed ? undefined : '#story-media' },
            { key: 'info', label: st.steps.info, state: steps.info, href: closed ? undefined : '#story-info' },
            { key: 'publish', label: st.steps.publish, state: steps.publish, href: closed ? undefined : '#story-publish' },
          ]}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Pill tone={published ? 'green' : 'gray'}>{t.chantier.storyStatus[published ? 'published' : 'draft']}</Pill>
          <span className="text-sm text-muted">
            {t.chantier.inStory}: <span className="num font-bold text-ink">{formatNumber(chosen.length)}</span>
          </span>
          {published && (
            <Link href={publicPath} target="_blank" rel="opener" className="text-sm font-semibold text-ink underline underline-offset-4">
              {t.chantier.publicLink}
            </Link>
          )}
        </div>
      </div>

      {closed ? (
        <>
          <div id="story-raw-note" className="mb-4">
            <Banner tone="info">{t.montage.rawNote}</Banner>
          </div>
          {/* ── المصوّر: شاشة خفيفة — يصوّر ويرفع بضغطة ── */}
          {access.prepare && (
            <header id="story-shoot" className="mb-3">
              <h2 className="display text-lg font-bold text-ink">{st.photographerTitle}</h2>
              <p className="text-sm leading-6 text-muted">{st.photographerHint}</p>
              {mine > 0 && <p className="mt-1 text-sm font-semibold text-ok">✓ {fill(st.mine, { n: formatNumber(mine) })}</p>}
            </header>
          )}
        </>
      ) : infoOpen ? null : (
        /* ── مسؤول النشر: بطاقة القصّة كيما الماكيت — التصاور، مراقبة الجودة، والزرّ الذهبي ── */
        <section id="story-publish" className="mb-3 grid scroll-mt-4 gap-3 rounded-[22px] border border-line bg-surface p-3 shadow-xs sm:p-4">
          {publishBody}
        </section>
      )}

      {/* ── 1 · التصاور والفيديو: كلّ بوطون شاشتو ── */}
      {access.prepare && (
        <div id="story-add" className="mb-3 grid gap-2 sm:grid-cols-2">
          <Link id="story-add-photos" href={`${site}/histoire/photos`} className={addTile}>
            <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl bg-ink text-gold-light">
              <Icon name="camera" className="size-5" />
            </span>
            <span className="min-w-0 @4xl:flex @4xl:items-baseline @4xl:gap-2">
              <span className="display block text-base font-bold text-ink">{t.chantier.storyAddPhotos}</span>
              <span className="block text-xs text-muted">{t.chantier.storyAddPhotosHint}</span>
            </span>
          </Link>
          <Link id="story-add-video" href={`${site}/histoire/video`} className={addTile}>
            <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl bg-gold-light text-ink">
              <Icon name="play" className="size-5" />
            </span>
            <span className="min-w-0 @4xl:flex @4xl:items-baseline @4xl:gap-2">
              <span className="display block text-base font-bold text-ink">{t.chantier.storyAddVideo}</span>
              <span className="block text-xs text-muted">{t.chantier.storyAddVideoHint}</span>
            </span>
          </Link>
        </div>
      )}

      <div className="ak-folds mb-3 grid-flow-dense items-start @4xl:grid-cols-2 @5xl:grid-cols-3">
        {infoOpen && (
          <details id="story-publish" className="ak-fold scroll-mt-4 open:col-span-full">
            <summary>
              {st.quality} (<span className="num" dir="ltr">{formatNumber(quality.filter((c) => c.ok).length)}/{formatNumber(quality.length)}</span>)
            </summary>
            <div className="grid gap-3">{publishBody}</div>
          </details>
        )}
        <StoryTeamCard projectId={id} members={team} candidates={staff} canManage={access.manage} me={session.userId} locale={locale} t={t} />

        {/* ── 2 · المعطيات والعنوان: مطويّة ومقفولة للمصوّر (مع الجودة وحالة النشر)، ومفتوحة لمسؤول النشر ── */}
        {closed ? (
          <details id="story-info" className="rounded-[18px] border border-line bg-surface open:col-span-full">
            <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-4 py-3 font-display text-sm font-semibold text-ink">
              <Icon name="lock" className="size-4 text-muted" />
              {st.lockedFold}
            </summary>
            <div className="grid gap-5 border-t border-line p-4">
              <form action={saveStoryAction} className="grid gap-4">
                {hidden}
                <div className="grid gap-3 sm:grid-cols-2">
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
              <div>
                <h3 className="mb-2 font-display text-sm font-semibold text-ink">{st.quality}</h3>
                {qualityList}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {badge}
                <span className="text-sm text-muted">{ready ? (published ? '' : t.chantier.publishByDirection) : t.err.story_incomplete}</span>
              </div>
            </div>
          </details>
        ) : (
          <details id="story-info" className="ak-fold scroll-mt-4 open:col-span-full" open={infoOpen}>
            <summary>{st.steps.info}</summary>
            <div>
              <p className="mb-2 text-xs leading-5 text-muted">{t.chantier.storyLede}</p>
              <form action={saveStoryAction} className="grid gap-2.5">
                {hidden}
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t.chantier.storyTitleAr} hint={t.chantier.storyTitleHint}>
                    <input id="story-title-ar" name="title_ar" dir="rtl" required minLength={2} maxLength={120} defaultValue={story?.title_ar ?? ''} disabled={closed} className="ui-input" />
                  </Field>
                  <Field label={t.chantier.storyTitleFr}>
                    <input id="story-title-fr" name="title_fr" dir="ltr" required minLength={2} maxLength={120} defaultValue={story?.title_fr ?? ''} disabled={closed} className="ui-input" />
                  </Field>
                  <Field label={t.chantier.storySummaryAr} optional={t.common.optional}>
                    <textarea id="story-summary-ar" name="summary_ar" dir="rtl" rows={2} maxLength={1500} defaultValue={story?.summary_ar ?? ''} disabled={closed} className={`${inputCls} leading-7`} />
                  </Field>
                  <Field label={t.chantier.storySummaryFr} optional={t.common.optional}>
                    <textarea id="story-summary-fr" name="summary_fr" dir="ltr" rows={2} maxLength={1500} defaultValue={story?.summary_fr ?? ''} disabled={closed} className={`${inputCls} leading-7`} />
                  </Field>
                </div>

                {chosenPhotos.length > 0 && (
                  <fieldset>
                    <legend className="mb-2 block text-xs font-semibold text-ink-soft">{t.chantier.cover}</legend>
                    <div className="flex flex-wrap gap-2">
                      <label className="cursor-pointer">
                        <input type="radio" name="cover_media_id" value="" defaultChecked={!story?.cover_media_id} disabled={closed} className="peer sr-only" />
                        <span className="grid h-20 w-28 place-items-center rounded-lg border-2 border-line-strong bg-canvas px-2 text-center text-xs font-medium text-muted peer-checked:border-gold-light peer-checked:text-ink">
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
            </div>
          </details>
        )}

        {/* ── صور القصّة: الاختيار لمسؤول النشر، والمصوّر يشوف وينحّي اللي رفعو ── */}
        <details id="story-media" className="ak-fold scroll-mt-4 open:col-span-full" open={!infoOpen && media.length > 0}>
          <summary>
            {t.chantier.pickTitle} (<span className="num" dir="ltr">{formatNumber(chosen.length)}/{formatNumber(media.length)}</span>)
          </summary>
          <div>
            <p className="mb-2 text-xs leading-5 text-muted">{t.chantier.pickHint}</p>
            {!story ? (
              <Empty>{t.chantier.saveFirst}</Empty>
            ) : media.length === 0 ? (
              <Empty>{t.chantier.noPhotos}</Empty>
            ) : (
              <Fit min={240} label={t.chantier.pickTitle}>
                <div className="grid gap-4">
                  {sections.map((section) => {
                    const list = mediaOf.get(section.code) ?? []
                    if (list.length === 0) return null
                    return (
                      <section key={section.code || 'none'}>
                        <h3 className="mb-2 text-sm font-bold text-ink">{section.name}</h3>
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
              </Fit>
            )}
          </div>
        </details>
      </div>
    </>
  )
}
