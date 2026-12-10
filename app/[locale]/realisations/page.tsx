import Link from 'next/link'
import AvifPicture from '@/components/ds/realisations/AvifPicture'
import '@/styles/ds/realisations.css'
import '@/styles/ds-b4.css'
import PublicHeader from '@/components/PublicHeader'
import { ArrowSwap } from '@/components/ds/bits'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import RealisationsRuntime, { type StoryPhotoRef } from '@/components/ds/realisations/RealisationsRuntime'
import { dayMonth, fullDate, photosLabel, storyDays, typeIcon } from '@/components/ds/realisations/days'
import Period from '@/components/ds/realisations/Period'
import { companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { sizedFile } from '@/lib/file-image'
import { formatNumber } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { publicStories, publicStoryMedia } from '@/lib/public-cache'
import { pageSeo } from '@/lib/seo'
import { getPhases } from '@/lib/site-queries'
import { iconHref } from '@/components/ds/sprite-url'

/**
 * صفحة عمومية مخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2): ما تقراش الجلسة ولا الطلب، فتتحضّر مرّة
 * وتتبعث جاهزة؛ تتجدّد كي الإدارة تبدّل (revalidatePublic) وإلّا كلّ خمس دقايق. الحساب يجي في المتصفّح.
 */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/realisations', t), title: t.stories.title }
}

/** عدد الأيّام اللي تبان في البطاقة («يوم بيوم»): آخر خمسة، كيما خانات التصميم */
const DIARY_DAYS = 5

/** «صورة» / «صور» كيما التصميم (وحدة ولّا أكثر من عشرة = صورة) */
const word = (n: number, fr: boolean) => (fr ? (n > 1 ? 'photos' : 'photo') : n === 1 || n > 10 ? 'صورة' : 'صور')

/**
 * قصص النجاح = realisations.html متاع التصميم كيما هو (07/12/2026): الواجهة السوداء بصفّين من صور الحضاير
 * الحقيقية، ومن بعد بطاقة لكلّ قصّة (الصورة المختارة، أوّل نهار، «+N صورة»، المرحلة، الأيّام بعددها) والعارض
 * المشترك. لا يظهر هنا إلّا ما نشرته الإدارة: العنوان المكتوب للقصّة وصورها المختارة — لا اسم حريف، لا عنوان،
 * لا مبلغ. المساحة (كانت في البطاقة القديمة) زادت كشارة حذا الولاية.
 */
export default async function StoriesPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const L = pick(locale)
  const fr = locale === 'fr'
  const [stories, phases] = await Promise.all([publicStories(60), getPhases()])
  const medias = await Promise.all(stories.map((s) => publicStoryMedia(s.project_id)))
  const phaseNo = new Map(phases.map((p, i) => [p.code, i]))

  const cards = stories.map((s, k) => {
    const photos = medias[k].filter((m) => m.kind === 'photo')
    const days = storyDays(photos)
    const coverAt = Math.max(
      0,
      photos.findIndex((p) => p.id === s.cover),
    )
    // الخانة الثانية: أوّل نهار؛ الثالثة: آخر صورة موش الغلاف وموش الأولى
    const firstAt = coverAt === 0 ? (photos.length > 1 ? 1 : -1) : 0
    const lastAt = [...photos.keys()].reverse().find((i) => i !== coverAt && i !== firstAt) ?? -1
    const reached = photos.reduce((best, p) => Math.max(best, p.phase_code ? (phaseNo.get(p.phase_code) ?? -1) : -1), -1)
    return { s, photos, days, coverAt, firstAt, lastAt, phase: reached >= 0 ? { n: reached + 1, name: nameOf(locale, phases[reached]) } : null }
  })

  // الصفّين في الواجهة: صور من كلّ القصص، موزّعة على المدّة؛ وكي ما فمّا حتّى صورة، صور التصميم
  const all = cards.flatMap((c) => c.photos)
  const spread = all.length <= 18 ? all : Array.from({ length: 18 }, (_, i) => all[Math.floor((i * all.length) / 18)])
  const half = Math.ceil(spread.length / 2)
  const rows = spread.length ? [spread.slice(0, half), spread.length > 1 ? spread.slice(half) : spread] : []
  const PX = ['chantier-1', 'chantier-2', 'chantier-3', 'chantier-4']

  const runtime = cards.map((c) => ({
    title: fr ? c.s.title_fr : c.s.title_ar,
    photos: c.photos.map((p): StoryPhotoRef => [p.id, dayMonth(p.taken_on), fullDate(p.taken_on), p.caption ?? '']),
  }))

  return (
    <div className="ds ds-c-realisations ds-c-gallery">
      <PublicHeader locale={locale} t={t} path="/realisations" overlay />

      <main id="main" className="rl">
        <section className="rl-hero" aria-labelledby="rl-title" data-animate>
          <div className="container rl-hero-in">
            <p className="rl-chip" data-up>
              <Ic3d name="trophy" size={34} eager />
              {L('حضاير حقيقية، صور حقيقية', 'De vrais chantiers, de vraies photos')}
            </p>
            <h1 id="rl-title" data-up style={v({ '--d': '.06s' })}>
              {L('قصص ', 'Nos ')}
              <span className="pt-gold">
                {L('النجاح', 'réussites')}
                <svg className="pt-swoosh" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M2 31C70 14 170 7 298 15c-120 1-214 9-290 24Z" />
                </svg>
              </span>
              <span className="pt-spark" aria-hidden="true">
                <i />
                <i />
              </span>
            </h1>
            <p className="rl-lead" data-up style={v({ '--d': '.12s' })}>
              {t.stories.lede}
            </p>
            <div className="rl-rail" data-up style={v({ '--d': '.18s' })} aria-hidden="true">
              <span>
                <Ico id="pin" />
                {L('أوّل نهار', 'Premier jour')}
              </span>
              <span className="rl-line">
                <i />
                <b />
              </span>
              <span>
                <Ic3d name="key" size={64} eager />
                {L('تسليم المفاتيح', 'Remise des clés')}
              </span>
            </div>
          </div>
          <div className="rl-ribbons" aria-hidden="true">
            {rows.length
              ? rows.map((row, r) => (
                  <div className="rl-row" key={r}>
                    <div className="rl-track" data-loop={r === 0 ? '24' : '20'} data-dir={r === 0 ? '1' : '-1'}>
                      {row.map((p, i) => (
                        <figure className="rl-ph" key={`${p.id}-${i}`}>
                          {/* أوّل 3 في الصفّ الأوّل يتشافو قبل البقيّة، ومنهم أكبر صورة في أوّل الشاشة (LCP): يتطلبو قبل (السرعة S4) */}
                          <AvifPicture set={sizedFile(`/api/files/site/${p.id}`, 320)}>
                            {/* eslint-disable-next-line @next/next/no-img-element -- صورة الحضيرة بنسختها 320 كيما التصميم */}
                            <img src={sizedFile(`/api/files/site/${p.id}`, 320)} width={320} height={427} alt="" decoding="async" fetchPriority={r === 0 && i < 3 ? 'high' : 'low'} loading="eager" />
                          </AvifPicture>
                          <figcaption>{dayMonth(p.taken_on)}</figcaption>
                        </figure>
                      ))}
                    </div>
                  </div>
                ))
              : [PX, [...PX].reverse()].map((row, r) => (
                  <div className="rl-row" key={r}>
                    <div className="rl-track" data-loop={r === 0 ? '24' : '20'} data-dir={r === 0 ? '1' : '-1'}>
                      {row.map((p) => (
                        <figure className="rl-ph" key={p}>
                          {/* eslint-disable-next-line @next/next/no-img-element -- صور التصميم كي ما فمّا حتّى قصّة */}
                          <img src={`/ds/images/px/${p}-240.webp`} width={320} height={427} alt="" decoding="async" fetchPriority="low" loading="eager" />
                        </figure>
                      ))}
                    </div>
                  </div>
                ))}
          </div>
        </section>

        <section className="rl-list" aria-labelledby="rl-list-title" data-animate>
          <div className="container">
            <div className="rl-head">
              <div>
                <p className="pj-kicker" data-up>
                  <span aria-hidden="true" />
                  {L('بالصور', 'En photos')}
                </p>
                <h2 id="rl-list-title" data-up style={v({ '--d': '.06s' })}>
                  {L('القصص', 'Les histoires')} <em>{formatNumber(cards.length)}</em>
                </h2>
              </div>
              <p className="rl-head-note" data-up style={v({ '--d': '.12s' })}>
                <Ic3d name="roadmap" size={46} />
                {L('كلّ قصّة: صور الحضيرة يوم بيوم، مرحلة بمرحلة.', 'Chaque histoire : les photos du chantier jour après jour, étape par étape.')}
              </p>
            </div>

            {cards.length === 0 && (
              <p className="rs-empty" data-up>
                {t.stories.empty}
              </p>
            )}

            {cards.map(({ s, photos, days, coverAt, firstAt, lastAt, phase }, k) => {
              const title = fr ? s.title_fr : s.title_ar
              const type = nameOf(locale, s.project.project_types)
              const area = s.project.built_area_m2
              const shown = days.slice(-DIARY_DAYS)
              const most = Math.max(1, ...shown.map((d) => d.count))
              const cover = photos[coverAt]
              const rest = photos.length - 3
              const fan = [firstAt, coverAt, lastAt].filter((i) => i >= 0 && photos[i]).sort((a, b) => a - b)
              const src = (id: string, w: 160 | 640 | 960 | 1280) => sizedFile(`/api/files/site/${id}`, w)
              return (
                <article className="rs" data-up style={v({ '--d': '.16s' })} aria-labelledby={`rs-${k + 1}`} data-rs={k} key={s.project_id}>
                  <div className="rs-media" data-n={Math.min(3, photos.length)}>
                    {cover && (
                      <button className="rs-tile rs-tile--big" type="button" data-photo={coverAt} aria-label={L('كبّر الصورة', 'Agrandir la photo')}>
                        <AvifPicture set={`${src(cover.id, 640)} 640w, ${src(cover.id, 960)} 960w, ${src(cover.id, 1280)} 1280w`} sizes="(max-width: 760px) 92vw, (max-width: 1100px) 50vw, 420px">
                          {/* eslint-disable-next-line @next/next/no-img-element -- الصورة المختارة للقصّة بنسخها */}
                          <img
                            src={src(cover.id, 960)}
                            srcSet={`${src(cover.id, 640)} 640w, ${src(cover.id, 960)} 960w, ${src(cover.id, 1280)} 1280w`}
                            sizes="(max-width: 760px) 92vw, (max-width: 1100px) 50vw, 420px"
                            width={960}
                            height={1280}
                            alt={title}
                            loading="lazy"
                            decoding="async"
                          />
                        </AvifPicture>
                        <span className="rs-stamp">{dayMonth(cover.taken_on)}</span>
                        <span className="rs-zoom" aria-hidden="true">
                          <svg className="i">
                            <use href={iconHref('plus')} />
                          </svg>
                        </span>
                      </button>
                    )}
                    {firstAt >= 0 && (
                      <button className="rs-tile" type="button" data-photo={firstAt} aria-label={`${L('كبّر الصورة: أوّل نهار', 'Agrandir la photo : premier jour')}`}>
                        <AvifPicture set={src(photos[firstAt].id, 640)}>
                          {/* eslint-disable-next-line @next/next/no-img-element -- صورة الحضيرة بنسختها */}
                          <img src={src(photos[firstAt].id, 640)} width={640} height={853} alt="" loading="lazy" decoding="async" />
                        </AvifPicture>
                        <span className="rs-stamp rs-stamp--first">
                          {L('أوّل نهار', 'Premier jour')} · {dayMonth(photos[firstAt].taken_on)}
                        </span>
                      </button>
                    )}
                    {lastAt >= 0 && (
                      <button className="rs-tile" type="button" data-photo={lastAt} aria-label={rest > 0 ? L('شوف الصور الكلّ', 'Voir toutes les photos') : L('كبّر الصورة', 'Agrandir la photo')}>
                        <AvifPicture set={src(photos[lastAt].id, 640)}>
                          {/* eslint-disable-next-line @next/next/no-img-element -- صورة الحضيرة بنسختها */}
                          <img src={src(photos[lastAt].id, 640)} width={640} height={853} alt="" loading="lazy" decoding="async" />
                        </AvifPicture>
                        {rest > 0 && (
                          <span className="rs-more">
                            <b>+{rest}</b>
                            <small>{word(rest, fr)}</small>
                          </span>
                        )}
                      </button>
                    )}
                  </div>

                  <div className="rs-body">
                    <div className="rs-tags">
                      {type && (
                        <span className="rs-cat">
                          <span className="rs-cat-ic">
                            <Ic3d name={typeIcon(s.project.project_types?.name_ar)} size={24} />
                          </span>
                          {type}
                        </span>
                      )}
                      {s.project.governorates && (
                        <span className="rs-city">
                          <Ico id="pin" />
                          {nameOf(locale, s.project.governorates)}
                        </span>
                      )}
                      {area !== null && area > 0 && (
                        <span className="rs-city">
                          <bdi>{formatNumber(area, Number.isInteger(area) ? 0 : 2)}</bdi> {t.projects.squareMeters}
                        </span>
                      )}
                      <span className="rs-n">
                        <b>{formatNumber(photos.length)}</b> {word(photos.length, fr)}
                      </span>
                    </div>
                    <h3 className="rs-title" id={`rs-${k + 1}`}>
                      {title}
                    </h3>

                    {days.length > 0 && (
                      <div className="rs-phase">
                        <span className="rs-phase-n">{phase ? phase.n : days.length}</span>
                        <span className="rs-phase-t">
                          <small>{phase ? L('مرحلة بمرحلة', 'Étape par étape') : L('أيّام تصوير', 'Jours de photos')}</small>
                          <b>{phase ? phase.name : photosLabel(photos.length, locale)}</b>
                        </span>
                        <span className="rs-phase-d">
                          <Period days={days} />
                        </span>
                      </div>
                    )}

                    {shown.length > 0 && (
                      <div className="rs-diary">
                        <p className="rs-diary-h">
                          <span>{L('يوم بيوم', 'Jour après jour')}</span>
                          <small>{L('اضغط على نهار تشوف صورو', 'Touchez un jour pour voir ses photos')}</small>
                        </p>
                        <ol className="rs-days">
                          {shown.map((d, i) => (
                            <li key={d.iso}>
                              <button className="rs-day" type="button" data-photo={d.first} style={v({ '--h': (d.count / most).toFixed(3), '--k': i })} aria-label={`${d.dm}: ${photosLabel(d.count, locale)}`}>
                                <span className="rs-day-bar">
                                  <em>{d.count}</em>
                                </span>
                                <b>{d.dm}</b>
                              </button>
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}

                    <div className="rs-acts">
                      <Link className="btn-hero magnetic" href={`/${locale}/realisations/${s.slug}`}>
                        <span>{t.stories.see}</span>
                        <ArrowSwap />
                      </Link>
                      {photos.length > 0 && (
                        <button className="gv-more" type="button" data-photo="0">
                          <span className="gv-more-fan" aria-hidden="true">
                            {fan.map((i) => (
                              // eslint-disable-next-line @next/next/no-img-element -- النسخة الصغيرة 160
                              <img key={i} src={src(photos[i].id, 160)} alt="" width={28} height={26} loading="lazy" decoding="async" />
                            ))}
                          </span>
                          {L('كلّ الصور', 'Toutes les photos')}
                          <b>{formatNumber(photos.length)}</b>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        </section>

        <section className="cta-band" aria-labelledby="cta-title">
          <svg className="cta-bricks" aria-hidden="true">
            <rect width="100%" height="100%" fill="url(#bricks-dark)" />
          </svg>
          <div className="container cta-grid">
            <div className="cta-inner" data-reveal>
              <h2 id="cta-title">{t.stories.ctaTitle}</h2>
              <p>{t.stories.ctaLede}</p>
              <div className="cta-actions">
                <Link className="btn btn-dark btn-lg magnetic" href={`/${locale}/commencer`}>
                  {t.stories.cta} <Ico id="arrow" className="i i-move" />
                </Link>
                <a className="btn btn-outline-dark btn-lg btn-call" href={companyPhoneHref()}>
                  <span className="btn-ic3d">
                    <Ic3d name="phone" size={32} />
                  </span>
                  <span dir="ltr">{companyPhoneLabel()}</span>
                </a>
              </div>
            </div>
            <div className="cta-stage" aria-hidden="true">
              <span className="cta-sun" />
              <span className="cta-orbit" />
              <svg className="cta-seal" viewBox="0 0 120 120">
                <path id="cta-arc" d="M60 60m-46 0a46 46 0 1 1 92 0a46 46 0 1 1-92 0" fill="none" />
                <text>
                  <textPath href="#cta-arc" textLength={286} lengthAdjust="spacing">
                    AL LABINA • AL LABINA • AL LABINA •
                  </textPath>
                </text>
              </svg>
              {/* eslint-disable-next-line @next/next/no-img-element -- صور التصميم بنسخها، كيما هي */}
              <img className="cta-hero" src="/ds/icons/ai/scene-engineer.webp" srcSet="/ds/icons/ai/scene-engineer-460.webp 460w, /ds/icons/ai/scene-engineer.webp 760w" sizes="(max-width: 900px) 260px, 360px" width={760} height={1013} alt="" loading="lazy" decoding="async" />
              <span className="cta-float cta-float--a">
                <Ic3d name="key" size={23} />
              </span>
              <span className="cta-float cta-float--b">
                <Ic3d name="calculator" size={23} />
              </span>
              <span className="cta-float cta-float--c">
                <Ic3d name="house" size={23} />
              </span>
            </div>
          </div>
        </section>
      </main>
      <RealisationsRuntime stories={runtime} fr={fr} />
    </div>
  )
}
