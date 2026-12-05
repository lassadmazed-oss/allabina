import { headers } from 'next/headers'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import PublicHeader from '@/components/PublicHeader'
import { btnGhost, btnGold, btnPrimary } from '@/components/ui'
import { getSession } from '@/lib/auth'
import { formatDate, formatNumber } from '@/lib/format'
import { CODE_PATTERN } from '@/lib/form'
import { clipDescription, pageSeo } from '@/lib/seo'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { SpeakerLine } from '@/components/site'
import { getPhases } from '@/lib/site-queries'
import { videoLinks } from '@/lib/site-video'
import { byPhase } from '@/lib/sites'
import { averageRating } from '@/lib/story-media'
import Stars from '@/components/Stars'
import Icon from '@/components/Icon'
import { fileImage, gridSizes } from '@/lib/file-image'
import { publicStory, publicStoryMedia } from '@/lib/public-cache'

const origin = async (): Promise<string> => {
  const h = await headers()
  return `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host') ?? ''}`
}

/** العنوان والصورة لمن يشارك الرابط على فيسبوك أو واتساب */
export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale: rawLocale, slug } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  const story = CODE_PATTERN.test(slug) ? await publicStory(slug) : null
  if (!story) return { ...pageSeo(locale, `/realisations/${slug}`, t), title: t.stories.title }
  const title = locale === 'fr' ? story.title_fr : story.title_ar
  const description = clipDescription((locale === 'fr' ? story.summary_fr : story.summary_ar) || t.seo.pages['/realisations'])
  const base = await origin()
  return {
    ...pageSeo(locale, `/realisations/${slug}`, t),
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'article',
      url: `${base}/${locale}/realisations/${story.slug}`,
      images: story.cover ? [{ url: `${base}/api/files/site/${story.cover}` }] : [],
    },
  }
}

/**
 * قصّة نجاح منشورة: الدار من أوّل نهار، مرحلةً بمرحلة، بالصور التي اختارتها الإدارة.
 * قصّة غير منشورة = صفحة غير موجودة. ما يُعرض: عنوان القصّة، نوع البناء، مساحته،
 * طوابقه وولايته — لا اسم المشروع الداخلي، لا عنوانه، لا حريفه، لا مبلغ.
 */
export default async function StoryPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale: rawLocale, slug } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  if (!CODE_PATTERN.test(slug)) notFound()
  const story = await publicStory(slug)
  if (!story) notFound()

  const [session, media, phases, base] = await Promise.all([getSession(), publicStoryMedia(story.project_id), getPhases(), origin()])
  const title = locale === 'fr' ? story.title_fr : story.title_ar
  const summary = locale === 'fr' ? story.summary_fr : story.summary_ar
  const photos = media.filter((m) => m.kind === 'photo')
  // الفيديو المرفوع (لقاء مع الحريف ولّا مول المحلّ، 24/11/2026) يتعرض في مرحلتو، برابط موقّع قصير الأجل؛
  // والفيديو الرابط (يوتيوب، فيسبوك…) يبقى في «بالفيديو» تحت كيما قبل
  const fileVideos = media.filter((m) => m.kind === 'video' && m.storage_path)
  const videos = media.filter((m) => m.kind === 'video' && !m.storage_path)
  const links = await videoLinks(fileVideos.map((v) => v.storage_path as string))
  const photosOf = byPhase(photos)
  const videosOf = byPhase(fileVideos.filter((v) => v.storage_path && links.has(v.storage_path)))
  const sections = [...phases.map((p) => ({ code: p.code, name: nameOf(locale, p) })), { code: '', name: '' }].filter(
    (s) => (photosOf.get(s.code) ?? []).length + (videosOf.get(s.code) ?? []).length > 0
  )
  // رضا الحريف: معدّل النجوم في فيديوهات الحريف المختارة
  const satisfaction = averageRating(fileVideos.filter((v) => v.speaker === 'client').map((v) => v.rating))
  const area = story.project.built_area_m2
  const url = `${base}/${locale}/realisations/${story.slug}`

  const floors = story.project.floors
  // المساحة والطوابق تُكتب متى وُجدت: قصّة سورٍ لا «طابق واحد» فيها
  const facts: [string, React.ReactNode][] = [[t.stories.type, nameOf(locale, story.project.project_types)]]
  if (area !== null && area > 0) {
    facts.push([
      t.stories.area,
      <>
        <span className="num">{formatNumber(area, Number.isInteger(area) ? 0 : 2)}</span> {t.projects.squareMeters}
      </>,
    ])
  }
  if (floors !== null) facts.push([t.stories.floors, <span className="num">{formatNumber(floors)}</span>])
  facts.push([t.stories.where, nameOf(locale, story.project.governorates)])
  if (satisfaction !== null) {
    facts.push([
      t.stories.satisfaction,
      <span className="flex items-center gap-1.5">
        <span className="text-gold" aria-hidden="true">
          <Stars rating={Math.round(satisfaction)} />
        </span>
        <span className="num" dir="ltr">
          {formatNumber(satisfaction, Number.isInteger(satisfaction) ? 0 : 1)}/5
        </span>
      </span>,
    ])
  }

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path={`/realisations/${story.slug}`} />

      <main>
        <section className="border-b border-line bg-surface">
          <div className={`mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:py-10 ${story.cover ? 'lg:grid-cols-2 lg:items-center' : ''}`}>
            <div className="min-w-0">
              <Link href={`/${locale}/realisations`} className="text-sm font-semibold text-gold underline-offset-4 hover:underline">
                {t.stories.title}
              </Link>
              <h1 className="display mt-2 text-3xl font-extrabold text-brand sm:text-4xl">{title}</h1>
              {summary && <p className="mt-3 max-w-2xl leading-8 whitespace-pre-line text-ink-soft">{summary}</p>}
              <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {facts.map(([label, value]) => (
                  <div key={label} className="rounded-xl border border-line bg-canvas px-3 py-2.5">
                    <dt className="text-xs text-muted">{label}</dt>
                    <dd className="mt-0.5 text-sm font-bold text-brand">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
            {story.cover && (
              // eslint-disable-next-line @next/next/no-img-element
              <img {...fileImage(`/api/files/site/${story.cover}`, 'half')} alt={title} className="aspect-[4/3] w-full rounded-2xl border border-line bg-surface-2 object-cover" />
            )}
          </div>
        </section>

        <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
          <h2 className="display text-xl font-bold text-brand sm:text-2xl">{t.stories.timeline}</h2>
          <ol className="mt-5 grid gap-8">
            {sections.map((section, i) => {
              const list = photosOf.get(section.code) ?? []
              const talks = videosOf.get(section.code) ?? []
              return (
                <li key={section.code || 'none'} className="border-s-2 border-gold-light ps-4 sm:ps-6">
                  {section.name && (
                    <h3 className="display flex items-center gap-3 text-lg font-bold text-brand">
                      <span className="num grid size-8 shrink-0 place-items-center rounded-full bg-gold-soft text-sm font-extrabold text-gold">{i + 1}</span>
                      {section.name}
                    </h3>
                  )}
                  {talks.length > 0 && (
                    <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                      {talks.map((v) => (
                        <li key={v.id}>
                          <figure className="overflow-hidden rounded-xl border border-line bg-surface">
                            <video src={links.get(v.storage_path as string)} controls playsInline preload="metadata" className="aspect-video w-full bg-black object-contain" />
                            <figcaption className="grid gap-1.5 px-3 py-2.5 text-xs text-muted">
                              <SpeakerLine speaker={v.speaker} rating={v.rating} t={t} />
                              {v.caption && <span className="text-sm text-ink-soft">{v.caption}</span>}
                              <span>{formatDate(v.taken_on)}</span>
                            </figcaption>
                          </figure>
                        </li>
                      ))}
                    </ul>
                  )}
                  <ul className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3">
                    {list.map((m) => (
                      <li key={m.id}>
                        <figure className="overflow-hidden rounded-xl border border-line bg-surface">
                          <a href={`/api/files/site/${m.id}`} target="_blank" rel="noopener" className="block">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img {...fileImage(`/api/files/site/${m.id}`, 'card', gridSizes({ base: 2, md: 3 }))} alt={m.caption ?? title} loading="lazy" decoding="async" className="aspect-[4/3] w-full bg-surface-2 object-cover" />
                          </a>
                          <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3 px-3 py-2 text-xs text-muted">
                            {m.caption && <span className="text-ink-soft">{m.caption}</span>}
                            <span>{formatDate(m.taken_on)}</span>
                          </figcaption>
                        </figure>
                      </li>
                    ))}
                  </ul>
                </li>
              )
            })}
          </ol>

          {videos.length > 0 && (
            <section className="mt-10">
              <h2 className="display text-xl font-bold text-brand sm:text-2xl">{t.stories.videos}</h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {videos.map((v) => (
                  <li key={v.id}>
                    <a
                      href={v.video_url ?? '#'}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="flex items-center gap-3 rounded-xl bg-brand-deep px-4 py-4 text-white transition hover:brightness-110"
                    >
                      <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-gold-light text-lg text-brand-deep">
                        <Icon name="play" className="size-5 fill-current" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-bold">{v.caption ?? t.chantier.watchVideo}</span>
                        <span className="text-xs text-white/70">{formatDate(v.taken_on)}</span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="mt-10 flex flex-wrap items-center gap-3 border-t border-line pt-6">
            <span className="text-sm font-semibold text-ink-soft">{t.stories.share}</span>
            <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer" className={btnPrimary}>
              {t.chantier.shareFacebook}
            </a>
            <a href={`https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`} target="_blank" rel="noopener noreferrer" className={btnGhost}>
              {t.chantier.shareWhatsapp}
            </a>
          </section>

          <section className="mt-8 rounded-2xl bg-brand-deep px-5 py-8 text-center text-white sm:px-8">
            <h2 className="display text-xl font-bold sm:text-2xl">{t.stories.ctaTitle}</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm text-white/80">{t.stories.ctaLede}</p>
            <Link href={`/${locale}/commencer`} className={`${btnGold} mt-5 min-h-12 px-6 text-base`}>
              {t.stories.cta}
            </Link>
          </section>
        </div>
      </main>
    </div>
  )
}
