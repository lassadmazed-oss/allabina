import Link from 'next/link'
import { Fragment } from 'react'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import { NEW_PROJECT_QUERY } from '@/lib/ds/journey-resume'
import type { Locale } from '@/lib/i18n'
import '@/styles/ds-v4.css'
import { iconHref } from '@/components/ds/sprite-url'

/**
 * أوّل الصفحة الأولى = index.html في التصميم (06/12/2026، allabina-desing) كيما هو: الواجهة بصورها الخمسة،
 * الشريطين، و«تحبّ تبني، تكمّل ولا تجدّد؟». الحركة كلّها من lib/ds/runtime.ts (main.js متاع التصميم).
 * الروابط *.html ولّات مسارات الموقع؛ النصوص بالعربي كيما في التصميم وبالفرنسي.
 */

const ARROW_SWAP = (
  <span className="arrow-swap" aria-hidden="true">
    <Ico id="arrow" className="i" />
    <Ico id="arrow" className="i" />
  </span>
)

/** صور الواجهة (images/build.py في التصميم): data-pos = شنوّة يقعد ظاهر من التصويرة */
const SLIDES: { name: string; widths: number[]; pos: string; ar: string; fr: string }[] = [
  { name: 'chantier-hero', widths: [640, 960, 1440, 2000], pos: '50% 40%', ar: 'الورشة', fr: 'Le chantier' },
  { name: 'apropos', widths: [640, 960, 1300], pos: '55% 40%', ar: 'المخطّط قبل كلّ شي', fr: 'Le plan avant tout' },
  { name: 'chantier-3', widths: [640, 1000], pos: '50% 50%', ar: 'صبّة السقف', fr: 'Le coulage de la dalle' },
  { name: 'immeuble', widths: [640, 900], pos: '50% 45%', ar: 'عمارة', fr: 'Un immeuble' },
  { name: 'maison', widths: [640, 1100, 1800], pos: '50% 55%', ar: 'دار جاهزة', fr: 'Une maison prête' },
]
const set = (name: string, widths: number[], ext: 'avif' | 'webp') => widths.map((w) => `/ds/images/${name}-${w}.${ext} ${w}w`).join(', ')
export const HERO_SIZES = '(max-width: 640px) 160vw, 100vw'
export const HERO_AVIF = set('chantier-hero', [640, 960, 1440, 2000], 'avif')

/**
 * أمر F (صاحب المشروع 07/12/2026، «Yes, no password»): الواجهة فيها العنوان وزرّ ذهبي واحد «احسب داري» ← /commencer/maison،
 * و«مشروع آخر» هادي ← /commencer (الأنواع السبعة). الشريحة، الفقرة، «تعرّف على فريقنا» والشارات الثلاثة نزلو لـHomeIntro
 * (قبل «فريقنا»): ما تنحّى حتّى شيء. عدّاد الصور يقعد في الواجهة: السلايدشو (runtime.ts) يحتاجو.
 */
export function HomeHero({ locale, words }: { locale: Locale; words: { cta: string; other: string } }) {
  const L = pick(locale)
  const to = (p: string) => `/${locale}${p}`
  const n = SLIDES.length
  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <svg className="hero-rim" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path className="rim-d" pathLength={1} d="M78.06 0A100 160 0 0 1 100 100" />
          <path className="rim-m" pathLength={1} d="M0 91.65A125 100 0 0 0 100 91.65" />
        </svg>
        <div className="hero-media" aria-hidden="true">
          <div className="hero-parallax">
            <picture>
              <source type="image/avif" srcSet={HERO_AVIF} sizes={HERO_SIZES} />
              {/* eslint-disable-next-line @next/next/no-img-element -- صور التصميم بنسخها، كيما هي */}
              <img className="hero-img" src="/ds/images/chantier-hero-1440.webp" srcSet={set('chantier-hero', [640, 960, 1440, 2000], 'webp')} sizes={HERO_SIZES} width={2000} height={1125} alt="" fetchPriority="high" loading="eager" decoding="async" />
            </picture>
            <canvas className="hero-bricks" />
          </div>
          <div className="hero-shade" />
        </div>
        <div className="hero-tex" aria-hidden="true">
          <svg className="hero-ring" viewBox="0 0 48 48">
            <path d="M44.86 17A22 22 0 1 0 44.86 31H36.7A14.5 14.5 0 1 1 36.7 17Z" fill="currentColor" />
            <circle cx="24" cy="24" r="6.3" fill="currentColor" />
          </svg>
        </div>

        <div className="container hero-inner">
          <div className="hero-copy">
            <h1 className="hero-title" id="hero-title">
              {locale === 'fr' ? (
                <>
                  <span className="line">
                    <span className="w" style={v({ '--i': '0' })}>
                      <span>On chiffre</span>
                    </span>{' '}
                    <span className="w" style={v({ '--i': '1' })}>
                      <span>avant de</span>
                    </span>
                  </span>
                  <span className="line">
                    <span className="w hl" style={v({ '--i': '2' })}>
                      <span>construire</span>
                    </span>
                  </span>
                </>
              ) : (
                <>
                  <span className="line">
                    <span className="w" style={v({ '--i': '0' })}>
                      <span>نحسبوها</span>
                    </span>{' '}
                    <span className="w" style={v({ '--i': '1' })}>
                      <span>قبل ما</span>
                    </span>
                  </span>
                  <span className="line">
                    <span className="w hl" style={v({ '--i': '2' })}>
                      <span>نبنيوها</span>
                    </span>
                  </span>
                </>
              )}
            </h1>
            <div className="hero-ctas hero-ctas--calc">
              <Link className="btn-hero magnetic" href={to(`/commencer/maison?${NEW_PROJECT_QUERY}`)}>
                <span>{words.cta}</span>
                {ARROW_SWAP}
              </Link>
              <Link className="hero-other" href={to(`/commencer?${NEW_PROJECT_QUERY}`)}>
                {words.other}
              </Link>
            </div>

            <div className="hero-slides" role="group" aria-label={L('صور من الورشة', 'Photos du chantier')}>
              <p className="hs-count" aria-hidden="true">
                <b className="hs-now">01</b>
                <span>/ {String(n).padStart(2, '0')}</span>
              </p>
              <div className="hs-bars">
                {SLIDES.map((s, i) => (
                  <button
                    key={s.name}
                    className={`hs-bar${i === 0 ? ' is-on' : ''}`}
                    type="button"
                    data-avif={set(s.name, s.widths, 'avif')}
                    data-webp={set(s.name, s.widths, 'webp')}
                    data-pos={s.pos}
                    data-cap={L(s.ar, s.fr)}
                    aria-label={L(`الصورة ${i + 1} من ${n}: ${s.ar}`, `Photo ${i + 1} sur ${n} : ${s.fr}`)}
                  >
                    <i />
                  </button>
                ))}
              </div>
              <p className="hs-cap">
                <span>{L(SLIDES[0].ar, SLIDES[0].fr)}</span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ============ RIBBONS: two crossing marquees ============ */}
      <div className="ribbons" aria-hidden="true" data-animate>
        <div className="rb rb--dark">
          <div className="rb-track" data-dir="-1">
            {[
              ['هيكل خرساني', 'Structure en béton'],
              ['متابعة يومية', 'Suivi quotidien'],
              ['تشطيب كامل', 'Finitions complètes'],
              ['مسؤول ورشة', 'Chef de chantier'],
              ['ديفي واضح', 'Devis clair'],
              ['احترام الآجال', 'Délais respectés'],
            ].map(([ar, fr]) => (
              <Ribbon key={ar} text={L(ar, fr)} />
            ))}
          </div>
        </div>
        <div className="rb rb--yellow">
          <div className="rb-track" data-dir="1">
            {[
              ['نحسبوها قبل ما نبنيوها', 'On chiffre avant de construire'],
              ['هيكل', 'Structure'],
              ['تجهيز', 'Équipement'],
              ['تشطيب', 'Finitions'],
              ['تسليم', 'Remise des clés'],
              ['دراسة', 'Étude'],
              ['إنجاز', 'Réalisation'],
            ].map(([ar, fr]) => (
              <Ribbon key={ar} text={L(ar, fr)} />
            ))}
          </div>
        </div>
      </div>
    </>
  )
}

/**
 * اللي كان في الواجهة قبل أمر F، كيما هو (الشريحة، الفقرة، «تعرّف على فريقنا» والشارات): شريط فاتح قبل «فريقنا»،
 * و«تعرّف على فريقنا» يهبط للقسم اللي تحتو مباشرة.
 */
export function HomeIntro({ locale }: { locale: Locale }) {
  const L = pick(locale)
  return (
    <section className="v4-intro" aria-labelledby="v4-intro-t" data-animate>
      <div className="container v4-intro-in">
        <div className="v4-intro-copy">
          <p className="pj-kicker" data-up>
            <span aria-hidden="true" />
            {L('تحبّ تبني، تكمّل ولا تجدّد؟', 'Construire, terminer ou rénover ?')}
          </p>
          <p className="v4-intro-lead" id="v4-intro-t" data-up style={v({ '--d': '.06s' })}>
            {L(
              'العقد مع اللّبنة: نتّفقوا معاك على الأشغال والكلفة، وكي تبدا الورشة مسؤول المشروع من فريقنا يتابع التنفيذ ويعلّمك وين وصلنا حتى التسليم.',
              'Le contrat avec Al Labina : on se met d’accord avec vous sur les travaux et le coût, et dès que le chantier démarre, un responsable de notre équipe suit l’exécution et vous tient au courant jusqu’à la remise des clés.'
            )}
          </p>
          <a className="v4-intro-team" href="#team" data-up style={v({ '--d': '.12s' })}>
            {L('تعرّف على فريقنا', 'Découvrir notre équipe')}
            <Ico id="arrow" className="i" />
          </a>
        </div>
        <ul className="v4-intro-badges">
          {[
            { ic: 'handshake', ar: 'شريك تثق فيه', fr: 'Un partenaire de confiance' },
            { ic: 'stopwatch', ar: 'احترام الآجال', fr: 'Délais respectés' },
            { ic: 'medal', ar: 'جودة مضمونة', fr: 'Qualité garantie' },
          ].map((b, i) => (
            <li key={b.ic} data-up style={v({ '--d': `${0.1 + i * 0.08}s` })}>
              <Ic3d name={b.ic} size={56} />
              {L(b.ar, b.fr)}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function Ribbon({ text }: { text: string }) {
  return (
    <>
      <span>{text}</span>
      <svg className="rb-star">
        <use href={iconHref('star')} />
      </svg>
    </>
  )
}

/** «تحبّ تبني، تكمّل ولا تجدّد؟»: أربع بطاقات بالصور. الأولى والثالثة للحاسبة، الثانية والرابعة لـ«ابدأ مشروعك» */
export function HomeProjects({ locale }: { locale: Locale }) {
  const L = pick(locale)
  const to = (p: string) => `/${locale}${p}`
  const cards = [
    {
      kind: 'house',
      img: 'proj-villa',
      widths: [480, 800, 1200],
      w: 1200,
      h: 1800,
      big: '420px',
      pos: '50% 50%',
      ic: 'house',
      title: L('بناء دار', 'Construire une maison'),
      body: L('دار، فيلا أو دوبلكس: الأشغال الكبرى، نصف جاهز، ثمّ اختياراتك.', 'Maison, villa ou duplex : le gros œuvre, le semi-fini, puis vos choix.'),
      // أمر F: الدار تمشي للحاسبة في شاشة وحدة (المحاكي الكامل من «المزيد»)
      href: to(`/commencer/maison?${NEW_PROJECT_QUERY}`),
    },
    {
      kind: 'building',
      img: 'proj-immeuble',
      widths: [480, 800, 1200],
      w: 1200,
      h: 800,
      big: '780px',
      pos: '50% 42%',
      ic: 'blueprint',
      title: L('عمارة', 'Un immeuble'),
      body: L('عمارة سكنية ولا مختلطة: تبعثلنا البلان ونعطيوك ديفي.', 'Immeuble résidentiel ou mixte : envoyez-nous le plan, on vous fait un devis.'),
      href: to('/commencer?type=immeuble'),
    },
    {
      kind: 'shop',
      img: 'proj-cafe',
      widths: [480, 800],
      w: 800,
      h: 1200,
      big: '390px',
      pos: '50% 62%',
      ic: 'shop',
      title: L('تهيئة محلّ', 'Aménager un local'),
      body: L(
        'مقهى، صالون شاي، محلّ، معرض أو مكتب: بلا أشغال كبرى، مباشرة إلى الاختيارات والمعماري الداخلي.',
        'Café, salon de thé, boutique, showroom ou bureau : sans gros œuvre, directement aux choix et à l’architecte d’intérieur.'
      ),
      href: to('/simulateur?kind=amenagement'),
    },
  ]
  const go = L('ابدأ من هنا', 'Commencer ici')
  return (
    <section className="projects" id="projects" aria-labelledby="projects-title" data-animate>
      <div className="container">
        <div className="pj-head">
          <div>
            <p className="pj-kicker" data-up>
              <span aria-hidden="true" />
              {L('مشاريعكم', 'Vos projets')}
            </p>
            <h2 id="projects-title" data-up style={v({ '--d': '.06s' })}>
              {L('تحبّ تبني، تكمّل ولا ', 'Construire, terminer ou ')}
              <span className="mark">
                {L('تجدّد؟', 'rénover ?')}
                <svg viewBox="0 0 200 24" preserveAspectRatio="none" aria-hidden="true">
                  <path pathLength={1} d="M3 15C50 6 140 4 197 11" />
                </svg>
              </span>
            </h2>
          </div>
          <span className="pj-seal" aria-hidden="true" data-up style={v({ '--d': '.16s' })}>
            <svg className="pj-seal-ring" viewBox="0 0 120 120">
              <path id="pj-arc" d="M60 60m-46 0a46 46 0 1 1 92 0a46 46 0 1 1-92 0" fill="none" />
              <text>
                <textPath href="#pj-arc" textLength={286} lengthAdjust="spacing">
                  AL LABINA • AL LABINA • AL LABINA •
                </textPath>
              </text>
            </svg>
            <svg className="pj-seal-mark">
              <use href={iconHref('logo')} />
            </svg>
          </span>
        </div>

        <div className="pj-grid">
          {cards.map((c, i) => (
            <article key={c.kind} className={`pj-card pj-card--${c.kind}`} style={v({ '--i': String(i) })}>
              <picture className="pj-media">
                <source type="image/avif" srcSet={c.widths.map((w) => `/ds/images/${c.img}-${w}.avif ${w}w`).join(', ')} sizes={`(max-width: 640px) 84vw, (max-width: 1024px) 50vw, ${c.big}`} />
                {/* eslint-disable-next-line @next/next/no-img-element -- صور التصميم بنسخها، كيما هي */}
                <img
                  className="pj-img"
                  src={`/ds/images/${c.img}-800.webp`}
                  srcSet={c.widths.map((w) => `/ds/images/${c.img}-${w}.webp ${w}w`).join(', ')}
                  sizes={`(max-width: 640px) 84vw, (max-width: 1024px) 50vw, ${c.big}`}
                  width={c.w}
                  height={c.h}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  style={v({ '--pos': c.pos })}
                />
              </picture>
              <span className="pj-ic" aria-hidden="true">
                <Ic3d name={c.ic} size={60} />
              </span>
              <span className="pj-num" aria-hidden="true">
                {String(i + 1).padStart(2, '0')}
              </span>
              <div className="pj-body">
                <h3>{c.title}</h3>
                <p>{c.body}</p>
                <Link className="pj-go" href={c.href} aria-label={`${go}: ${c.title}`}>
                  {go}
                  <span className="pj-go-ic">
                    <Ico id="arrow" className="i" />
                  </span>
                </Link>
              </div>
            </article>
          ))}
          <article className="pj-card pj-card--all" style={v({ '--i': '3' })}>
            <picture className="pj-media">
              <source type="image/avif" srcSet="/ds/images/proj-renovation-480.avif 480w, /ds/images/proj-renovation-800.avif 800w" sizes="(max-width: 640px) 84vw, (max-width: 1024px) 100vw, 390px" />
              {/* eslint-disable-next-line @next/next/no-img-element -- صور التصميم بنسخها، كيما هي */}
              <img className="pj-img" src="/ds/images/proj-renovation-800.webp" srcSet="/ds/images/proj-renovation-480.webp 480w, /ds/images/proj-renovation-800.webp 800w" sizes="(max-width: 640px) 84vw, (max-width: 1024px) 100vw, 390px" width={800} height={665} alt="" loading="lazy" decoding="async" style={v({ '--pos': '50% 40%' })} />
            </picture>
            <span className="pj-ic" aria-hidden="true">
              <Ic3d name="paint" size={60} />
            </span>
            <span className="pj-num" aria-hidden="true">
              04
            </span>
            <div className="pj-body">
              <h3>
                <Link className="pj-all-link" href={to('/commencer')}>
                  {L('كلّ أنواع المشاريع', 'Tous les types de projets')}
                </Link>
                <span className="pj-all-go" aria-hidden="true">
                  <Ico id="arrow" className="i" />
                </span>
              </h3>
              <p>{L('سور، مصنع، توسعة، ولا بناء موجود تكمّلو ولا تجدّدو.', 'Clôture, usine, extension, ou une construction existante à terminer ou rénover.')}</p>
            </div>
            <div className="pj-tags" aria-hidden="true">
              <div className="pj-tags-track" data-loop="34" data-dir="1">
                {[
                  ['سور', 'Clôture'],
                  ['مصنع', 'Usine'],
                  ['توسعة', 'Extension'],
                  ['تكميل', 'Achèvement'],
                  ['تجديد', 'Rénovation'],
                ].map(([ar, fr]) => (
                  <Fragment key={ar}>
                    <span>{L(ar, fr)}</span>
                    <svg className="pj-star">
                      <use href={iconHref('star')} />
                    </svg>
                  </Fragment>
                ))}
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  )
}
