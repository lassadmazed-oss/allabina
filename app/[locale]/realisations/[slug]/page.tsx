import Link from 'next/link'
import AvifPicture from '@/components/ds/realisations/AvifPicture'
import { notFound } from 'next/navigation'
import { Fragment } from 'react'
import '@/styles/ds/realisation.css'
import '@/styles/ds-b4.css'
import PublicHeader from '@/components/PublicHeader'
import Stars from '@/components/Stars'
import { ArrowI, ArrowSwap } from '@/components/ds/bits'
import { Ic3d, pick, v } from '@/components/ds/parts'
import Period from '@/components/ds/realisations/Period'
import RealisationRuntime, { type StoryPhoto } from '@/components/ds/realisations/RealisationRuntime'
import { dayMonth, fullDate, gapLabel, photosLabel, storyDays, tileClasses, tileSizes, typeIcon, weekday } from '@/components/ds/realisations/days'
import { sizedFile } from '@/lib/file-image'
import { formatDate, formatNumber } from '@/lib/format'
import { CODE_PATTERN } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { publicStory, publicStoryMedia } from '@/lib/public-cache'
import { SITE_URL, clipDescription, pageSeo } from '@/lib/seo'
import { getPhases } from '@/lib/site-queries'
import { videoLinks } from '@/lib/site-video'
import { averageRating } from '@/lib/story-media'

/**
 * الفيديو المرفوع يتعرض برابط موقّع قصير الأجل (ثلاث سوايع، lib/site-video.ts): الصفحة هاذي ما تتخبّاش، وإلّا
 * زائر يجي بعد غيبة يلقى روابط فاتت. القصّة وصورها من الحافظة (publicStory، publicStoryMedia)، والحساب في المتصفّح.
 */
export const dynamic = 'force-dynamic'

/** العنوان والصورة لمن يشارك الرابط على فيسبوك أو واتساب (بعنوان الموقع، موش عنوان الطلب) */
export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale: rawLocale, slug } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  const story = CODE_PATTERN.test(slug) ? await publicStory(slug) : null
  if (!story) return { ...pageSeo(locale, `/realisations/${slug}`, t), title: t.stories.title }
  const title = locale === 'fr' ? story.title_fr : story.title_ar
  const description = clipDescription((locale === 'fr' ? story.summary_fr : story.summary_ar) || t.seo.pages['/realisations'])
  return {
    ...pageSeo(locale, `/realisations/${slug}`, t),
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'article',
      url: `${SITE_URL}/${locale}/realisations/${story.slug}`,
      images: story.cover ? [{ url: `${SITE_URL}/api/files/site/${story.cover}` }] : [],
    },
  }
}

const ZOOM_PATH = 'M10.5 4.5a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM15 15l4.5 4.5M10.5 8v5M8 10.5h5'
const FB_PATH = 'M13.5 21v-7.2h2.4l.4-2.9h-2.8V9.1c0-.8.3-1.4 1.4-1.4h1.5V5.1c-.3 0-1.2-.1-2.2-.1-2.2 0-3.6 1.3-3.6 3.7v2.2H8.2v2.9h2.4V21z'
const WA_RING = 'M12 3.6a8.4 8.4 0 0 0-7.2 12.7L3.7 20.3l4.1-1.1A8.4 8.4 0 1 0 12 3.6z'
const WA_PHONE =
  'M9.3 7.9c.2 0 .4 0 .5.4l.7 1.6c.1.2 0 .4-.1.6l-.5.6c-.1.1-.1.3 0 .5.6 1 1.5 1.9 2.6 2.5.2.1.4.1.5 0l.6-.7c.2-.2.4-.2.6-.1l1.6.7c.2.1.4.3.3.5 0 .6-.3 1.4-1 1.7-.7.4-1.6.4-2.6 0-1.9-.7-3.6-2.3-4.5-4.2-.5-1-.5-2 0-2.7.3-.4.6-.6 1.3-.6z'
const LINK_PATH = 'M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1'

const FbIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path fill="currentColor" d={FB_PATH} />
  </svg>
)
const WaIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" d={WA_RING} />
    <path fill="currentColor" d={WA_PHONE} />
  </svg>
)
const LinkIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" d={LINK_PATH} />
  </svg>
)
const ZoomIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" d={ZOOM_PATH} />
  </svg>
)

/**
 * قصّة نجاح منشورة = realisation.html متاع التصميم كيما هو (07/12/2026): الواجهة (العنوان، النوع والولاية والمرحلة،
 * الأرقام، الكروت اللي تتبدّل)، «نهار بنهار» بشريط الأيّام وشبكة كلّ نهار، والختمة (ابدا مشروعك + شارك). قصّة غير
 * منشورة = صفحة غير موجودة. ما يُعرض: عنوان القصّة، نوع البناء، مساحته، طوابقه وولايته — لا اسم المشروع الداخلي،
 * لا عنوانه، لا حريفه، لا مبلغ.
 *
 * زيادة على التصميم (كانت في الصفحة القديمة): المساحة والطوابق ورضا الحريف في الواجهة، الفيديو المرفوع (لقاء مع
 * الحريف ولّا مول المحلّ) في نهارو بشكون يحكي ونجومو، والفيديو الرابط (يوتيوب، فيسبوك…) في «بالفيديو» تحت.
 */
export default async function StoryPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale: rawLocale, slug } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  const L = pick(locale)
  const fr = locale === 'fr'
  if (!CODE_PATTERN.test(slug)) notFound()
  const story = await publicStory(slug)
  if (!story) notFound()

  const [media, phases] = await Promise.all([publicStoryMedia(story.project_id), getPhases()])
  const title = fr ? story.title_fr : story.title_ar
  const summary = fr ? story.summary_fr : story.summary_ar
  const photos = media.filter((m) => m.kind === 'photo')
  // الفيديو المرفوع (لقاء مع الحريف ولّا مول المحلّ، 24/11/2026) يتعرض في نهارو، برابط موقّع قصير الأجل؛
  // والفيديو الرابط (يوتيوب، فيسبوك…) يبقى في «بالفيديو» تحت كيما قبل
  const fileVideos = media.filter((m) => m.kind === 'video' && m.storage_path)
  const videos = media.filter((m) => m.kind === 'video' && !m.storage_path)
  const links = await videoLinks(fileVideos.map((v) => v.storage_path as string))
  const talks = fileVideos.filter((v) => v.storage_path && links.has(v.storage_path))
  // رضا الحريف: معدّل النجوم في فيديوهات الحريف المختارة
  const satisfaction = averageRating(fileVideos.filter((v) => v.speaker === 'client').map((v) => v.rating))

  const phaseAt = new Map(phases.map((p, i) => [p.code, i]))
  const phaseOf = (code: string | null) => {
    const i = code ? phaseAt.get(code) : undefined
    return i === undefined ? null : { n: i + 1, name: nameOf(locale, phases[i]) }
  }
  const reached = photos.reduce((best, p) => Math.max(best, p.phase_code ? (phaseAt.get(p.phase_code) ?? -1) : -1), -1)
  const phase = reached >= 0 ? { n: reached + 1, name: nameOf(locale, phases[reached]) } : null
  const shownPhases = [...new Set(photos.map((p) => p.phase_code).filter((c): c is string => Boolean(c)))]
    .map((c) => phaseOf(c))
    .filter((p): p is { n: number; name: string } => p !== null)
    .sort((a, b) => a.n - b.n)

  // الأيّام: أيّام الصور، وزيد نهار الفيديو كان ما فيهش صور
  const photoDays = storyDays(photos)
  const talkDays = [...new Set(talks.map((vd) => vd.taken_on.slice(0, 10)))].filter((iso) => !photoDays.some((d) => d.iso === iso))
  const days = [...photoDays, ...talkDays.map((iso) => ({ iso, dm: dayMonth(iso), first: -1, count: 0 }))].sort((a, b) => a.iso.localeCompare(b.iso))
  const most = Math.max(1, ...days.map((d) => d.count))
  const busiest = days.length > 2 ? days.findIndex((d) => d.count === most) : -1
  const dayId = (iso: string) => {
    const short = `d-${iso.slice(8, 10)}${iso.slice(5, 7)}`
    return days.filter((d) => d.iso.slice(5) === iso.slice(5)).length > 1 ? `${short}${iso.slice(0, 4)}` : short
  }

  const N = photos.length
  const coverAt = Math.max(
    0,
    photos.findIndex((p) => p.id === story.cover),
  )
  // الكروت فوق: الصورة المختارة، ومن بعد زوز موزّعين على المدّة
  const deck = [coverAt, ...[Math.floor((N * 3) / 4), Math.floor(N / 4), N - 1, 0]]
    .filter((i, k, all) => i >= 0 && i < N && all.indexOf(i) === k)
    .slice(0, Math.min(3, N))
  const fan = [...deck].sort((a, b) => a - b)

  const area = story.project.built_area_m2
  const floors = story.project.floors
  const type = nameOf(locale, story.project.project_types)
  const url = `${SITE_URL}/${locale}/realisations/${story.slug}`
  const fb = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`
  const wa = `https://wa.me/?text=${encodeURIComponent(`${title} · ${fr ? 'Al Labina' : 'اللّبنة'}\n${url}`)}`
  const words = title.trim().split(/\s+/)
  const gold = words.length > 1 ? words.pop() : null

  const cap = (i: number) => {
    const p = photos[i]
    const ph = phaseOf(p.phase_code)
    return [`${weekday(p.taken_on, locale)} ${fullDate(p.taken_on)}`, ph ? `${L('المرحلة', 'Étape')} ${ph.n}: ${ph.name}` : '', p.caption ?? ''].filter(Boolean).join(' · ')
  }
  const runtime = photos.map(
    (p, i): StoryPhoto => [p.id, dayMonth(p.taken_on), cap(i), fr ? `Photo ${i + 1} sur ${N}, ${dayMonth(p.taken_on)}` : `صورة ${i + 1} من ${N}، ${dayMonth(p.taken_on)}`],
  )

  // الواجهة: النوع، الولاية، المرحلة كيما التصميم، والمساحة والطوابق ورضا الحريف زيادة كي يكونو
  const facts: { icon: string; label: string; value: React.ReactNode }[] = []
  if (type) facts.push({ icon: typeIcon(story.project.project_types?.name_ar), label: t.stories.type, value: type })
  if (story.project.governorates) facts.push({ icon: 'pin', label: t.stories.where, value: nameOf(locale, story.project.governorates) })
  if (phase) facts.push({ icon: 'blueprint', label: `${L('المرحلة', 'Étape')} ${phase.n}`, value: phase.name })
  if (area !== null && area > 0)
    facts.push({
      icon: 'floor',
      label: t.stories.area,
      value: (
        <>
          <bdi>{formatNumber(area, Number.isInteger(area) ? 0 : 2)}</bdi> {t.projects.squareMeters}
        </>
      ),
    })
  if (floors !== null) facts.push({ icon: 'extension', label: t.stories.floors, value: <bdi>{formatNumber(floors)}</bdi> })
  if (satisfaction !== null)
    facts.push({
      icon: 'medal',
      label: t.stories.satisfaction,
      value: (
        <span className="rz-stars">
          <span aria-hidden="true">
            <Stars rating={Math.round(satisfaction)} />
          </span>
          <bdi dir="ltr">{formatNumber(satisfaction, Number.isInteger(satisfaction) ? 0 : 1)}/5</bdi>
        </span>
      ),
    })

  return (
    <div className="ds ds-c-realisation ds-c-gallery">
      <PublicHeader locale={locale} t={t} path={`/realisations/${story.slug}`} overlay solid />

      <main id="main" className="rz">
        <section className="rz-hero" aria-labelledby="rz-title" data-animate>
          <div className="rz-sun" aria-hidden="true" />
          <div className="container">
            <nav className="rz-bc" aria-label={L('وين إنت', 'Vous êtes ici')} data-up>
              <Link href={`/${locale}/realisations`}>{t.stories.title}</Link>
              <ArrowI />
              <span aria-current="page">{title}</span>
            </nav>
            <div className="rz-hero-in">
              <div className="rz-txt">
                <p className="rz-chip" data-up style={v({ '--d': '.04s' })}>
                  <span className="rz-chip-ic">
                    <Ic3d name="crane" size={24} eager />
                  </span>
                  {L('قصّة حضيرة', 'Histoire d’un chantier')}
                </p>
                <h1 id="rz-title" data-up style={v({ '--d': '.1s' })} data-rz-title>
                  {words.join(' ')}
                  {gold && (
                    <>
                      {' '}
                      <span className="rz-gold">{gold}</span>
                    </>
                  )}
                </h1>
                {summary && (
                  <p className="rz-lead" data-up style={v({ '--d': '.16s' })}>
                    {summary}
                  </p>
                )}
                {facts.length > 0 && (
                  <ul className="rz-facts">
                    {facts.map((f, i) => (
                      <li data-up style={v({ '--d': `${(0.3 + i * 0.07).toFixed(2)}s` })} key={f.label}>
                        <span className="rz-disc">
                          <Ic3d name={f.icon} size={34} eager />
                        </span>
                        <span>
                          <small>{f.label}</small>
                          <b>{f.value}</b>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {N > 0 && (
                  <dl className="rz-nums" data-up style={v({ '--d': '.5s' })}>
                    <div>
                      <dt>{fr ? (N > 1 ? 'photos' : 'photo') : 'صورة'}</dt>
                      <dd>
                        <b data-count={N}>{N}</b>
                      </dd>
                    </div>
                    <div>
                      <dt>{L('أيّام تصوير', 'jours de photos')}</dt>
                      <dd>
                        <b data-count={photoDays.length}>{photoDays.length}</b>
                      </dd>
                    </div>
                    <div>
                      <dt>{L('الفترة', 'période')}</dt>
                      <dd>
                        <Period days={photoDays} full={false} />
                      </dd>
                    </div>
                  </dl>
                )}
                <div className="rz-acts" data-up style={v({ '--d': '.58s' })}>
                  {N > 0 && (
                    <button className="gv-more rz-all" type="button" data-gallery="story" data-index="0">
                      <span className="gv-more-fan" aria-hidden="true">
                        {fan.map((i) => (
                          // eslint-disable-next-line @next/next/no-img-element -- النسخة الصغيرة 160
                          <img key={i} src={sizedFile(`/api/files/site/${photos[i].id}`, 160)} alt="" width={56} height={52} decoding="async" loading="eager" />
                        ))}
                      </span>
                      {L('شوف الصور الكلّ', 'Voir toutes les photos')}
                      <b>{N}</b>
                    </button>
                  )}
                  <div className="rz-share" aria-label={t.stories.share} role="group">
                    <span>{L('شارك', 'Partager')}</span>
                    <a className="rz-sh rz-sh--fb" href={fb} target="_blank" rel="noopener noreferrer" data-share="fb" aria-label={t.chantier.shareFacebook}>
                      <FbIcon />
                    </a>
                    <a className="rz-sh rz-sh--wa" href={wa} target="_blank" rel="noopener noreferrer" data-share="wa" aria-label={t.chantier.shareWhatsapp}>
                      <WaIcon />
                    </a>
                    <button className="rz-sh rz-sh--ln" type="button" data-copy={url} aria-label={L('انسخ الرابط', 'Copier le lien')}>
                      <LinkIcon />
                    </button>
                  </div>
                </div>
              </div>
              {N > 0 && (
                <div className="rz-deck-wrap" data-up style={v({ '--d': '.2s' })}>
                  <div className="rz-deck" data-deck>
                    {deck.map((i, pos) => (
                      <button className="rz-card" type="button" data-gallery="story" data-index={i} data-pos={pos} aria-label={fr ? `Agrandir la photo ${i + 1} sur ${N}` : `كبّر الصورة ${i + 1} من ${N}`} key={i}>
                        <AvifPicture set={`${sizedFile(`/api/files/site/${photos[i].id}`, 320)} 320w, ${sizedFile(`/api/files/site/${photos[i].id}`, 640)} 640w, ${sizedFile(`/api/files/site/${photos[i].id}`, 960)} 960w`} sizes="(max-width: 760px) 62vw, 380px">
                          {/* eslint-disable-next-line @next/next/no-img-element -- صورة الحضيرة بنسخها */}
                          <img
                            src={sizedFile(`/api/files/site/${photos[i].id}`, 640)}
                            srcSet={`${sizedFile(`/api/files/site/${photos[i].id}`, 320)} 320w, ${sizedFile(`/api/files/site/${photos[i].id}`, 640)} 640w, ${sizedFile(`/api/files/site/${photos[i].id}`, 960)} 960w`}
                            sizes="(max-width: 760px) 62vw, 380px"
                            alt=""
                            width={600}
                            height={800}
                            decoding="async"
                            fetchPriority={pos === 0 ? 'high' : undefined}
                            loading="eager"
                          />
                        </AvifPicture>
                      </button>
                    ))}
                  </div>
                  <p className="rz-deck-tag" aria-hidden="true">
                    <span>
                      <ZoomIcon />
                    </span>
                    {L('اضغط باش تكبّر', 'Touchez pour agrandir')}
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>

        {days.length > 0 && (
          <section className="rz-road" id="days" aria-labelledby="rz-road-t" data-animate>
            <div className="container">
              <header className="rz-sec-head" data-animate>
                <h2 id="rz-road-t" data-up>
                  {L('نهار ', 'Jour après ')}
                  <span className="rz-mark">{L('بنهار', 'jour')}</span>
                </h2>
                <p data-up style={v({ '--d': '.08s' })}>
                  {shownPhases.map((p) => (
                    <span className="rz-phase" key={p.n}>
                      <b>{p.n}</b>
                      {p.name}
                    </span>
                  ))}
                  <Period days={days} />
                  <span className="rz-dot" aria-hidden="true" />
                  {L('اضغط على أيّ صورة باش تكبّرها', 'Touchez une photo pour l’agrandir')}
                </p>
              </header>
              <nav className="rz-rail" aria-label={L('الأيّام', 'Les jours')} data-rail data-many={days.length > 6 ? '' : undefined}>
                <ol>
                  {days.map((d, k) => (
                    <li key={d.iso}>
                      <a href={`#${dayId(d.iso)}`} data-day={k} style={v({ '--h': (d.count / most).toFixed(3), '--k': k })}>
                        <span className="rz-bar" aria-hidden="true">
                          <i />
                        </span>
                        <b>
                          <bdi dir="ltr">{d.dm}</bdi>
                        </b>
                        <em>{d.count ? photosLabel(d.count, locale) : L('فيديو', 'vidéo')}</em>
                      </a>
                    </li>
                  ))}
                </ol>
                <i className="rz-rail-line" aria-hidden="true">
                  <i />
                </i>
              </nav>
              <div className="rz-days">
                {days.map((d, k) => {
                  const wd = weekday(d.iso, locale)
                  const tag = k === 0 ? L('أوّل نهار', 'Premier jour') : k === days.length - 1 ? L('آخر نهار لتوّا', 'Dernier jour à ce jour') : k === busiest ? L('أكثر نهار فيه تصاور', 'Le jour le plus photographié') : null
                  const own = talks.filter((vd) => vd.taken_on.slice(0, 10) === d.iso)
                  return (
                    <Fragment key={d.iso}>
                      {k > 0 && (
                        <p className="rz-gap" aria-hidden="true">
                          <span>{gapLabel(days[k - 1].iso, d.iso, locale)}</span>
                        </p>
                      )}
                      <article className="rz-day" id={dayId(d.iso)} data-day-block={k} aria-labelledby={`dh-${k}`} data-animate>
                        <header className="rz-day-h">
                          <p className="rz-date" aria-hidden="true">
                            <b>{d.iso.slice(8, 10)}</b>
                            <span>/{d.iso.slice(5, 7)}</span>
                          </p>
                          <div className="rz-day-t">
                            <h3 id={`dh-${k}`}>
                              {wd} <bdi dir="ltr">{d.dm}</bdi>
                            </h3>
                            <p>
                              <span>{d.count ? photosLabel(d.count, locale) : L('فيديو', 'Vidéo')}</span>
                              {tag && <span className="rz-tag">{tag}</span>}
                            </p>
                          </div>
                          {d.count > 0 && (
                            <button className="rz-day-go" type="button" data-gallery="story" data-index={d.first}>
                              {L('شوف النهار', 'Voir la journée')}
                              <ArrowSwap />
                            </button>
                          )}
                        </header>
                        {own.length > 0 && (
                          <ul className="rz-talks">
                            {own.map((vd) => (
                              <li key={vd.id}>
                                <figure className="rz-talk">
                                  <video src={links.get(vd.storage_path as string)} controls playsInline preload="metadata" />
                                  <figcaption>
                                    {vd.speaker && <span className="rz-tag">{t.chantier.speakers[vd.speaker]}</span>}
                                    {vd.rating != null && (
                                      <span className="rz-stars" aria-label={`${t.chantier.satisfaction} ${vd.rating}/5`}>
                                        <Stars rating={vd.rating} />
                                      </span>
                                    )}
                                    {vd.caption && <span className="rz-talk-cap">{vd.caption}</span>}
                                  </figcaption>
                                </figure>
                              </li>
                            ))}
                          </ul>
                        )}
                        {d.count > 0 && (
                          <ul className="rz-grid">
                            {photos.slice(d.first, d.first + d.count).map((p, j, list) => {
                              const i = d.first + j
                              const cls = tileClasses(list.length)[j]
                              const label = fr ? `Agrandir la photo ${i + 1} sur ${N}, ${wd} ${d.dm}` : `كبّر الصورة ${i + 1} من ${N}، ${wd} ${d.dm}`
                              return (
                                <li style={v({ '--k': j })} key={p.id}>
                                  <button className={cls} type="button" data-gallery="story" data-index={i} aria-label={p.caption ? `${label} · ${p.caption}` : label}>
                                    <AvifPicture set={sizedFile(`/api/files/site/${p.id}`, 640)}>
                                      {/* eslint-disable-next-line @next/next/no-img-element -- صورة الحضيرة بنسختها 640 */}
                                      <img src={sizedFile(`/api/files/site/${p.id}`, 640)} sizes={tileSizes(cls)} alt="" width={480} height={640} loading="lazy" decoding="async" />
                                    </AvifPicture>
                                    <span className="rz-ph-n" aria-hidden="true">
                                      {String(i + 1).padStart(2, '0')}
                                    </span>
                                    <span className="rz-ph-z" aria-hidden="true">
                                      <ZoomIcon />
                                    </span>
                                  </button>
                                </li>
                              )
                            })}
                          </ul>
                        )}
                      </article>
                    </Fragment>
                  )
                })}
              </div>
            </div>
          </section>
        )}

        {videos.length > 0 && (
          <section className="rz-road rz-vids" aria-labelledby="rz-vids-t" data-animate>
            <div className="container">
              <header className="rz-sec-head">
                <h2 id="rz-vids-t" data-up>
                  {t.stories.videos}
                </h2>
              </header>
              <ul className="rz-vid-list">
                {videos.map((vd) => (
                  <li key={vd.id}>
                    <a className="rz-vid" href={vd.video_url ?? '#'} target="_blank" rel="noopener noreferrer nofollow">
                      <span className="rz-vid-play" aria-hidden="true">
                        <svg viewBox="0 0 24 24">
                          <path fill="currentColor" d="M8 5.5v13l11-6.5z" />
                        </svg>
                      </span>
                      <span>
                        <b>{vd.caption ?? t.chantier.watchVideo}</b>
                        <small>{formatDate(vd.taken_on)}</small>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        <section className="rz-end" aria-labelledby="rz-end-t">
          <div className="container rz-end-in" data-animate>
            <article className="rz-cta" data-up>
              <span className="rz-cta-ic" aria-hidden="true">
                <Ic3d name="house" size={56} />
              </span>
              <div className="rz-cta-txt">
                <h2 id="rz-end-t">
                  {L('القصّة الجاية، علاش ما تكونش ', 'Et si la prochaine histoire était ')}
                  <span>{L('متاعك', 'la vôtre')}</span>
                  {L('؟', ' ?')}
                </h2>
                <p>
                  {L(
                    'قلّنا شنوّة تحبّ تعمل، نحسبوهالك قبل ما نبداو، وتتبّع حضيرتك بالتصاور كيف هاذي، نهار بنهار.',
                    'Dites-nous ce que vous voulez faire : on le chiffre avant de commencer, et vous suivez votre chantier en photos comme celui-ci, jour après jour.',
                  )}
                </p>
              </div>
              <div className="rz-cta-acts">
                <Link className="rz-btn-dark magnetic" href={`/${locale}/commencer`}>
                  <span>{L('ابدا مشروعك', 'Lancez votre projet')}</span>
                  <ArrowSwap />
                </Link>
                {/* «احسب الكلفة»: الباب الوحيد للحساب (/simulateur?kind=construction)، كيما «اتّصل بنا» */}
                <Link className="rz-btn-line" href={`/${locale}/simulateur?kind=construction`}>
                  {L('احسب الكلفة', 'Calculer le coût')}
                </Link>
              </div>
            </article>
            <aside className="rz-pass" data-up style={v({ '--d': '.1s' })} aria-labelledby="rz-pass-t">
              <h3 id="rz-pass-t">{L('تعرف شكون يلزمو يشوفها؟', 'Vous connaissez quelqu’un qui doit la voir ?')}</h3>
              <p>{L('ابعثلو القصّة في ثانية.', 'Envoyez-lui l’histoire en une seconde.')}</p>
              <div className="rz-pass-btns">
                <a className="rz-pass-b rz-pass-b--fb" href={fb} target="_blank" rel="noopener noreferrer" data-share="fb">
                  <FbIcon />
                  {L('فيسبوك', 'Facebook')}
                </a>
                <a className="rz-pass-b rz-pass-b--wa" href={wa} target="_blank" rel="noopener noreferrer" data-share="wa">
                  <WaIcon />
                  {L('واتساب', 'WhatsApp')}
                </a>
                <button className="rz-pass-b" type="button" data-copy={url}>
                  <LinkIcon />
                  <span data-copy-t>{L('انسخ الرابط', 'Copier le lien')}</span>
                </button>
              </div>
            </aside>
          </div>
        </section>
      </main>
      <RealisationRuntime title={title} photos={runtime} copied={fr ? ['Lien copié', 'Copie impossible', 'Copier le lien'] : ['الرابط تنسخ', 'ما تنسخش', 'انسخ الرابط']} />
    </div>
  )
}
