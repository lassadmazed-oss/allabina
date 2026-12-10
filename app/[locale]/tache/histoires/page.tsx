import CopyText from '@/components/tache/CopyText'
import { Fold, NoSite, SitePicker, TacheFlash, TaskEmpty, TaskHead } from '@/components/tache/Parts'
import { Pill, btnGhost, btnGold, btnPrimary, btnSmall } from '@/components/ui'
import { tacheFeedbackAction, tacheStoryMediaAction, tacheStoryPublishAction, tacheStorySaveAction, tacheStorySendAction } from '@/lib/actions/taches'
import PhotoViewer from '@/components/PhotoViewer'
import { fileImage } from '@/lib/file-image'
import { photoLink, photoMeta } from '@/lib/photo-view'
import { formatDate, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { equipeDict } from '@/lib/i18n/esp-equipe'
import { SITE_URL } from '@/lib/seo'
import { getPhases } from '@/lib/site-queries'
import { storyReady } from '@/lib/sites'
import { pickSite, requireTask, taskSites } from '@/lib/tache-access'
import { feedbackInbox, freshMedia, storyInbox } from '@/lib/tache-queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: equipeDict(toLocale((await params).locale)).tasks.histoires.label }
}

/**
 * T2 «قصص النجاح والمونتاج»: الوارد من الورشات (T1) ومن «اقتراحي» (شهادات الحرفاء) في شاشة وحدة. صاحب المهمّة يختار
 * التصاور، الغلاف والعنوان، ويحضّر نسخة السوشيال ميديا؛ النشر لمسؤول النشر ولّا المدير — غيرهم «ابعث للمدير».
 */
export default async function TacheStoriesPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ chantier?: string; ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const w = equipeDict(locale)
  const x = w.t2
  const { session, scope } = await requireTask(locale, 'histoires')
  const [sites, arrived] = await Promise.all([taskSites(scope), freshMedia(scope)])
  // بلا اختيار: الورشة اللي وصل منها آخر شيء
  const site = pickSite(sites, sp.chantier ?? arrived.latest ?? undefined)
  const [inbox, feedback, phases] = await Promise.all([site ? storyInbox(site.id) : Promise.resolve(null), feedbackInbox(scope), getPhases()])
  const canPublish = session.kind === 'staff' && (session.permissions.has('media.publish') || session.permissions.has('users.manage'))
  const here = (id: string) => `/${locale}/tache/histoires?chantier=${id}`
  const phaseName = (code: string | null) => nameOf(locale, phases.find((p) => p.code === code)) || ''

  const media = inbox?.media ?? []
  const story = inbox?.story ?? null
  const storyPhotos = media.filter((m) => m.kind === 'photo' && m.in_story)
  const ready = storyReady(story, storyPhotos.length)
  const fresh = arrived.count
  const newFeedback = feedback.filter((f) => f.status === 'new').length
  const publicUrl = story ? `${SITE_URL}/${locale}/realisations/${story.slug}` : ''
  const title = story ? (locale === 'fr' ? story.title_fr : story.title_ar) : ''
  const summary = story ? ((locale === 'fr' ? story.summary_fr : story.summary_ar) ?? '') : ''
  const social = story ? [title, summary, '', `${x.readMore} ${publicUrl}`, '', x.hashtags].filter((l, i) => l !== '' || i > 0).join('\n').trim() : ''

  return (
    <>
      <TaskHead code="T2" title={w.tasks.histoires.label} lede={w.tasks.histoires.desc} />
      <TacheFlash ok={sp.ok} err={sp.err} w={w} t={t} />

      {/* on a phone only when something arrived (the folds below count what the site holds) */}
      <p
        id="tache-arrived"
        className={`mb-3 inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-full border border-gold-light bg-gold-soft px-3 py-1 font-display text-[11px] font-medium text-ink sm:mb-4 sm:gap-x-2 sm:px-4 sm:py-2 sm:text-sm ${fresh === 0 && newFeedback === 0 ? 'max-sm:hidden' : ''}`}
      >
        {x.arrived}:
        <span>
          <span className="num font-bold">{fresh}</span> {x.arrivedSite}
        </span>
        ·
        <span>
          <span className="num font-bold">{newFeedback}</span> {x.arrivedClients}
        </span>
      </p>

      <SitePicker sites={sites} current={site?.id ?? null} href={here} w={w} />

      {/* compact (09/12/2026): what arrived and the testimonials folded on a phone under their count, open on a computer */}
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="grid content-start gap-3 sm:gap-4">
          {!site ? (
            <NoSite w={w} />
          ) : (
            <Fold id="tache-story-media-fold" title={sites.length > 1 ? x.siteMedia : `${x.siteMedia} — ${site.name}`} count={media.length} hint={sites.length > 1 ? undefined : ltr(site.ref)}>
              {media.length === 0 ? (
                <TaskEmpty small icon="upload" title={x.siteMediaNone} />
              ) : (
                <ul id="tache-story-media" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:max-h-[24rem] lg:overflow-y-auto">
                  {media.map((m) => (
                    <li key={m.id} id={`m-${m.id}`} className={`overflow-hidden rounded-[16px] border-[1.5px] bg-surface ${m.in_story ? 'border-gold-light' : 'border-line'}`}>
                      {m.kind === 'photo' ? (
                        <a {...photoLink(m.id, { caption: m.caption, meta: photoMeta(formatDate(m.taken_on)) })} className="block">
                          <img {...fileImage(`/api/files/site/${m.id}`, 'small')} alt={m.caption ?? ''} loading="lazy" decoding="async" className="aspect-square w-full bg-surface-2 object-cover" />
                        </a>
                      ) : m.play ? (
                        <video src={m.play} controls preload="none" playsInline className="aspect-square w-full bg-black object-contain" />
                      ) : (
                        <span className="grid aspect-square w-full place-items-center bg-ink text-xs text-white">▶</span>
                      )}
                      <div className="grid gap-1.5 p-2">
                        <div className="flex flex-wrap items-center gap-1">
                          <Pill tone={m.in_story ? 'gold' : 'gray'}>{m.in_story ? x.inStory : x.raw}</Pill>
                          {m.phase_code && <span className="truncate text-[11px] text-muted">{phaseName(m.phase_code)}</span>}
                        </div>
                        <span className="text-[11px] text-muted">{formatDate(m.taken_on)}</span>
                        <form action={tacheStoryMediaAction}>
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="project_id" value={site.id} />
                          <input type="hidden" name="media_id" value={m.id} />
                          <input type="hidden" name="on" value={m.in_story ? '0' : '1'} />
                          <button type="submit" className={`${m.in_story ? btnGhost : btnPrimary} ${btnSmall} w-full`}>
                            {m.in_story ? x.removeFromStory : x.addToStory}
                          </button>
                        </form>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Fold>
          )}

          <Fold id="tache-feedback-fold" title={x.clients} count={feedback.length}>
            {feedback.length === 0 ? (
              <TaskEmpty small icon="megaphone" title={x.clientsNone} />
            ) : (
              <ul id="tache-feedback" className="grid gap-3 lg:max-h-[18rem] lg:overflow-y-auto">
                {feedback.map((f) => (
                  <li key={f.id} id={`f-${f.id}`} className="grid gap-2 rounded-[16px] border border-line bg-surface p-3 sm:grid-cols-[10rem_1fr]">
                    {f.play ? <video src={f.play} controls preload="none" playsInline className="aspect-video w-full rounded-[12px] bg-black object-contain" /> : <span className="hidden sm:block" />}
                    <div className="grid content-start gap-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-sm font-medium text-ink">{f.citizen || '—'}</span>
                        {f.rating ? (
                          <span className="text-sm text-gold" aria-label={`${f.rating}/5`}>
                            {'★'.repeat(f.rating)}
                          </span>
                        ) : null}
                        <Pill tone={f.status === 'new' ? 'amber' : f.status === 'montage' ? 'blue' : 'green'}>{f.status === 'new' ? x.statusNew : f.status === 'montage' ? x.statusMontage : x.statusPublished}</Pill>
                        <span className="text-[11px] text-muted">{formatDate(f.created_at)}</span>
                      </div>
                      {f.message && <p className="text-sm leading-6 text-ink-soft">{f.message}</p>}
                      {!f.allow_social && <p className="text-xs text-bad">{x.noSocial}</p>}
                      {f.status === 'new' && (
                        <div className="flex flex-wrap gap-2">
                          {(['montage', 'archived'] as const).map((status) => (
                            <form key={status} action={tacheFeedbackAction}>
                              <input type="hidden" name="locale" value={locale} />
                              <input type="hidden" name="project_id" value={site?.id ?? ''} />
                              <input type="hidden" name="id" value={f.id} />
                              <input type="hidden" name="status" value={status} />
                              <button type="submit" className={`${status === 'montage' ? btnPrimary : btnGhost} ${btnSmall}`}>
                                {status === 'montage' ? x.toMontage : x.archive}
                              </button>
                            </form>
                          ))}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Fold>
        </div>

        {site && (
          <div className="grid content-start gap-3 sm:gap-4">
            <section id="qissa" className="card rounded-[22px] border border-line bg-surface p-4 shadow-xs sm:p-5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 sm:mb-3">
                <h2 className="display text-[1.05rem] font-semibold text-ink">{x.story}</h2>
                <Pill tone={story?.status === 'published' ? 'green' : story?.submitted_at ? 'blue' : 'gray'}>
                  {story?.status === 'published' ? x.published : story?.submitted_at ? x.submitted : x.draft}
                </Pill>
              </div>
              <form id="story-form" action={tacheStorySaveAction} className="grid gap-3">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="project_id" value={site.id} />
                {/* the two languages side by side: one screen (compact, 09/12/2026) */}
                <div className="grid grid-cols-2 items-end gap-3">
                  <label className="grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
                    {x.titleAr}
                    <input id="story-title-ar" name="title_ar" dir="rtl" required minLength={2} maxLength={120} defaultValue={story?.title_ar ?? ''} className="ui-input" />
                  </label>
                  <label className="grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
                    {x.titleFr}
                    <input id="story-title-fr" name="title_fr" dir="ltr" required minLength={2} maxLength={120} defaultValue={story?.title_fr ?? ''} className="ui-input" />
                  </label>
                </div>
                <div className="grid grid-cols-2 items-end gap-3">
                  <label className="grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
                    {x.summaryAr}
                    <textarea name="summary_ar" dir="rtl" rows={2} maxLength={1500} defaultValue={story?.summary_ar ?? ''} className="ui-input" />
                  </label>
                  <label className="grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
                    {x.summaryFr}
                    <textarea name="summary_fr" dir="ltr" rows={2} maxLength={1500} defaultValue={story?.summary_fr ?? ''} className="ui-input" />
                  </label>
                </div>
                <fieldset className="grid gap-1.5">
                  {/* no photo yet: the cover's name and what to do on one line */}
                  <legend className={storyPhotos.length === 0 ? 'sr-only' : 'mb-1.5 font-display text-[0.8125rem] font-medium text-ink'}>{x.cover}</legend>
                  {storyPhotos.length === 0 ? (
                    <p className="text-xs text-muted">
                      <span aria-hidden="true" className="font-display text-[0.8125rem] font-medium text-ink">
                        {x.cover}:
                      </span>{' '}
                      {x.coverNone}
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {storyPhotos.map((m) => (
                        <label key={m.id} className="cursor-pointer">
                          <input type="radio" name="cover_media_id" value={m.id} defaultChecked={story?.cover_media_id === m.id} className="peer sr-only" />
                          <img {...fileImage(`/api/files/site/${m.id}`, 'thumb')} alt={m.caption ?? ''} loading="lazy" className="h-16 w-20 rounded-[10px] border-[2.5px] border-transparent object-cover peer-checked:border-gold-light" />
                        </label>
                      ))}
                    </div>
                  )}
                </fieldset>
              </form>

              {/* save and publish (or send) side by side: the save button belongs to the form above */}
              <div className={`mt-3 grid gap-2 ${story && story.status !== 'published' ? 'grid-cols-[auto_1fr]' : ''}`}>
                <button id="story-save" type="submit" form="story-form" className={`${btnPrimary} max-sm:px-4 max-sm:text-[13px]`}>
                  {x.saveStory}
                </button>
                {story &&
                  story.status !== 'published' &&
                  (canPublish ? (
                    <form action={tacheStoryPublishAction}>
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="project_id" value={site.id} />
                      <button id="story-publish" type="submit" disabled={!ready} className={`${btnGold} h-full w-full py-1.5 leading-tight text-balance max-sm:px-3 max-sm:text-[13px] disabled:cursor-not-allowed disabled:opacity-50`}>
                        {x.publish}
                      </button>
                    </form>
                  ) : (
                    <form action={tacheStorySendAction}>
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="project_id" value={site.id} />
                      <button id="story-send" type="submit" disabled={!ready} className={`${btnGold} h-full w-full py-1.5 leading-tight text-balance max-sm:px-3 max-sm:text-[13px] disabled:cursor-not-allowed disabled:opacity-50`}>
                        {x.sendBoss}
                      </button>
                    </form>
                  ))}
              </div>
              {story?.status === 'published' && (
                <a id="story-public" href={`/${locale}/realisations/${story.slug}`} target="_blank" rel="opener" className="mt-3 block text-sm font-semibold text-brand underline underline-offset-4">
                  {x.openPublic}
                </a>
              )}
            </section>

            {story && (
              <Fold id="tache-social-fold" title={x.social} hint={x.socialHint} keep>
                <CopyText id="story-social" text={social} label={x.copy} done={x.copied} />
              </Fold>
            )}
          </div>
        )}
      </div>
      <PhotoViewer />
    </>
  )
}
