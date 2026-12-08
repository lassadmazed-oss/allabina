import Link from 'next/link'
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
 * أنواع المشاريع تحت زرّين الواجهة (صاحب المشروع 08/12/2026: «مشاريعكم» تنحّى من الصفحة الأولى، وتفاصيلو ولّات سطر
 * صغير هنا وصفحة كاملة /projets). كلّ نوع يحلّ بدايتو مباشرة، كيما بطاقات /commencer: المحسوبة للمحاكي، واللي على
 * البلان لمعالج /commencer?type=. الدار = «احسب داري» (الحاسبة)، أوّل السطر (صاحب المشروع 08/12: «Yes, add it»).
 */
const CALC_HREF = `/commencer/maison?${NEW_PROJECT_QUERY}`
const KINDS: { key: string; ic: string; ar: string; fr: string; href: string }[] = [
  { key: 'immeuble', ic: 'blueprint', ar: 'عمارة', fr: 'Immeuble', href: '/commencer?type=immeuble' },
  { key: 'amenagement', ic: 'shop', ar: 'محلّ', fr: 'Local', href: '/simulateur?kind=amenagement' },
  { key: 'cloture', ic: 'wall', ar: 'سور', fr: 'Clôture', href: '/simulateur?kind=cloture' },
  { key: 'extension', ic: 'extension', ar: 'توسعة', fr: 'Extension', href: '/commencer?type=extension' },
  { key: 'usine', ic: 'factory', ar: 'مصنع', fr: 'Usine', href: '/commencer?type=usine' },
  { key: 'existant', ic: 'paint', ar: 'تكميل وتجديد', fr: 'Achever, rénover', href: '/commencer?type=existant' },
]

/**
 * الواجهة كيما في الموقع المنشور (6ffcbfb7): السؤال، «نحسبوها قبل ما نبنيوها»، جملة العقد، «احكيلنا على مشروعك» و«تعرّف
 * على فريقنا»، الصور الخمسة والشارات الثلاثة. صاحب المشروع 08/12/2026 («get this back»): رجّعها كيما كانت، وأمر F
 * (07/12: «احسب داري» و«مشروع آخر» في الواجهة، والباقي في HomeIntro قبل «فريقنا») تنحّى من الصفحة الأولى.
 */
export function HomeHero({ locale, calc }: { locale: Locale; calc: string }) {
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
            <p className="hero-chip">
              <span className="chip-dot" aria-hidden="true" />
              {L('تحبّ تبني، تكمّل ولا تجدّد؟', 'Construire, terminer ou rénover ?')}
            </p>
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
            <p className="hero-lead">
              {L(
                'العقد مع اللّبنة: نتّفقوا معاك على الأشغال والكلفة، وكي تبدا الورشة مسؤول المشروع من فريقنا يتابع التنفيذ ويعلّمك وين وصلنا حتى التسليم.',
                'Le contrat avec Al Labina : on se met d’accord avec vous sur les travaux et le coût, et dès que le chantier démarre, un responsable de notre équipe suit l’exécution et vous tient au courant jusqu’à la remise des clés.'
              )}
            </p>
            <div className="hero-ctas">
              <Link className="btn-hero magnetic" href={to('/commencer')}>
                <span>{L('احكيلنا على مشروعك', 'Parlez-nous de votre projet')}</span>
                {ARROW_SWAP}
              </Link>
              {/* «مع شكون تتعامل؟» تنحّى من الصفحة الأولى (صاحب المشروع 08/12/2026): الفريق في «من نحن؟» (#equipe) */}
              <Link className="btn-glass" href={to('/presentation#equipe')}>
                {L('تعرّف على فريقنا', 'Découvrir notre équipe')}
              </Link>
            </div>
            <nav className="hero-kinds" aria-label={L('أنواع المشاريع', 'Types de projets')}>
              <ul className="hk-list">
                <li>
                  <Link className="hk-item hk-calc" href={to(CALC_HREF)}>
                    <Ic3d name="calculator" size={24} eager />
                    {calc}
                  </Link>
                </li>
                {KINDS.map((k) => (
                  <li key={k.key}>
                    <Link className="hk-item" href={to(k.href)}>
                      <Ic3d name={k.ic} size={24} eager />
                      {L(k.ar, k.fr)}
                    </Link>
                  </li>
                ))}
              </ul>
              <Link className="hk-all" href={to('/projets')}>
                {L('كلّ أنواع المشاريع', 'Tous les projets')}
                <Ico id="arrow" className="i" />
              </Link>
            </nav>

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

          <ul className="hero-badges">
            {[
              { ic: 'handshake', ar: 'شريك تثق فيه', fr: 'Un partenaire de confiance' },
              { ic: 'stopwatch', ar: 'احترام الآجال', fr: 'Délais respectés' },
              { ic: 'medal', ar: 'جودة مضمونة', fr: 'Qualité garantie' },
            ].map((b, i) => (
              <li key={b.ic} style={v({ '--i': String(i) })}>
                <span className="hb-ic">
                  <Ic3d name={b.ic} size={64} />
                </span>
                {L(b.ar, b.fr)}
              </li>
            ))}
          </ul>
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

