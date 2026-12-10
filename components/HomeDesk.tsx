import Link from 'next/link'
import Icon, { type IconName } from '@/components/Icon'
import { COMPANY, companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import type { Dict, Locale } from '@/lib/i18n'
import type { Banner } from '@/lib/partner-queries'
import { partnerSlug } from '@/lib/partners'
import { fileImage } from '@/lib/file-image'
import { inLocale } from '@/lib/french-text'
import { btnGold } from '@/components/ui'
import '@/styles/v4/home-legacy.css'

/**
 * أقسام الصفحة الأولى على الحاسوب (24/11/2026) — «شفت الانترفاس نتاع البلاتفورم اللي على الاورديناتور،
 * نحبّها قريبة، ونحبّ نزيدو لي زوبسيون هذوكا والفازات … بالديزاين هذاك والجو هذاك» (صاحب المشروع،
 * وبعث صور موقع شركة بناء أوروبية مرجعاً).
 *
 * الفكرة من المرجع، لا محتواه: لا نصّ ولا صورة ولا لون منه. هوية اللَّبنة (أبيض · أزرق · ذهبي)،
 * ونصوصها، وصورها. وما ما عندناش (شهادات، فروع، فريق بالتصاور) ما يتكتبش.
 *
 * كلّ قسم هنا `hidden lg:block`: الهاتف واللوحة يبقاو كيف ما كانو. والتنسيق في app/globals.css
 * («الصفحة الأولى على الحاسوب»).
 */

/** سهم «اعرف أكثر»: يمشي مع اتّجاه الكتابة */
function Arrow() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-4 shrink-0 rtl:-scale-x-100">
      <path d="M4 12h15M13 6l6 6-6 6" />
    </svg>
  )
}

/**
 * ── «نحسبوها قبل ما نبنيوها.» (الهويّة الصفراء، 05/12/2026) ──
 * البوست اللي بعثو صاحب المشروع، على الهاتف وعلى الحاسوب: العنوان على الفحمي و«نبنيوها» بالأصفر، ثلاث بطاقات
 * بصورهم (الهيكل، التجهيز، التشطيب — الصور مقصوصة من البوست نفسو، public/accueil/calc-*) وخطّ أصفر تحت كلّ اسم، والزرّ
 * الأصفر «قدّر كلفة مشروعك» للتقدير مباشرة. هي نفسها المراحل الثلاث اللي كانت هنا، بنفس كلامها (العنوان، التفصيل،
 * والشرح من اللوحة فما فوق) ونفس روابطها.
 */
// في public/accueil: تتحفظ نهار في المتصفّح كيما بقيّة تصاور الصفحة الأولى (السرعة 16، next.config.mjs)
const PHASE_PHOTOS = ['/accueil/calc-haykal.webp', '/accueil/calc-tajhiz.webp', '/accueil/calc-tashtib.webp']

export function HomePhases({ locale, t }: { locale: Locale; t: Dict }) {
  const a = t.accueil
  // الكبرى والثانوية: صفحة الطريقتين (فيها الأرقام). التشطيبات: الكاتالوج
  const hrefs = [`/${locale}/methodes`, `/${locale}/methodes`, `/${locale}/choix`]
  return (
    <section id="home-phases" aria-labelledby="calc-title" className="calc-band">
      <div className="calc-panel">
        <div className="calc-head">
          {/* الشعار طلع للواجهة (05/12/2026): هنا اسم البطاقات، باش ما يتعاودش مرّتين في نفس الشاشة */}
          <h2 id="calc-title" className="calc-title">
            {a.phasesLabel}
          </h2>
          <p className="calc-lede">{a.startHint}</p>
        </div>
      </div>
      {/* البطاقات تطلع فوق طرف اللوحة الفحمية، والزرّ تحتها على الفاتح — كيما البوست وملفّ صاحب المشروع */}
      <div className="calc-over">
        <ul className="calc-cards" aria-label={a.phasesLabel}>
          {a.phases.map((p, i) => (
            <li key={p.title}>
              <Link href={hrefs[i]} className="calc-card">
                {/* eslint-disable-next-line @next/next/no-img-element -- صورة ثابتة صغيرة في public/accueil */}
                <img src={PHASE_PHOTOS[i]} alt={p.title} width={308} height={308} loading="lazy" decoding="async" className="calc-photo" />
                <span className="calc-card-body">
                  <span className="calc-label">{p.short}</span>
                  <span className="calc-rule" aria-hidden="true" />
                  <span className="calc-name">{p.title}</span>
                  <span className="calc-sub">{p.sub}</span>
                  <span className="calc-text">{p.body}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="calc-cta-row">
          <Link id="calc-cta" href={`/${locale}/simulateur?kind=construction`} className={`${btnGold} calc-cta`}>
            {a.calcCta}
          </Link>
        </div>
      </div>
    </section>
  )
}

/**
 * الصورتين الكبار في الحاسوب بنسخة أصغر (السرعة 13، 05/12/2026): «الدار» تبان في 1120 بكسل أما كانت تتحمّل 1800
 * (210 KB)، و«من نحن؟» تبان في 528 أما كانت تتحمّل 1300 (88 KB). المتصفّح يختار من srcSet حسب العرض والشاشة:
 * شاشة عادية تاخو الصغيرة (97 KB و40 KB)، وشاشة Retina تاخو الكبيرة كيف قبل.
 */
const HOUSE_SRCSET = '/accueil/maison-1200.webp 1200w, /accueil/maison.webp 1800w'
const HOUSE_SIZES = '(min-width: 1152px) 70rem, calc(100vw - 2rem)'
const ABOUT_SRCSET = '/accueil/apropos-700.webp 700w, /accueil/apropos.webp 1300w'
const ABOUT_SIZES = '(min-width: 1152px) 33rem, calc(50vw - 3rem)'

/** ── «من نحن؟»: صورة، تعريف، وما نعملوه بالضبط ── */
export function HomeAbout({ locale, t }: { locale: Locale; t: Dict }) {
  const a = t.accueil
  return (
    <section id="home-about" className="hidden bg-canvas lg:block">
      <div className="mx-auto grid max-w-6xl grid-cols-2 items-center gap-16 px-4 py-24">
        <figure>
          {/* eslint-disable-next-line @next/next/no-img-element -- صورة ثابتة في public/accueil */}
          <img src="/accueil/apropos.webp" srcSet={ABOUT_SRCSET} sizes={ABOUT_SIZES} alt={COMPANY.legalName[locale]} width={1300} height={813} loading="lazy" className="aspect-[16/10] w-full object-cover shadow-lg" />
          <span className="home-tribar" aria-hidden="true" />
        </figure>
        <div className="min-w-0">
          <p className="home-eyebrow">{a.aboutEyebrow}</p>
          <h2 className="home-title">{COMPANY.legalName[locale]}</h2>
          <p className="mt-5 leading-8 text-ink-soft">{t.site.aboutLede}</p>
          <ul className="home-points mt-6 grid gap-3">
            {a.aboutPoints.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <p className="mt-6 text-sm leading-7 text-muted">{t.site.aboutMethodBody}</p>
          <Link href={`/${locale}/presentation`} className="home-cta mt-8">
            {a.more}
            <Arrow />
          </Link>
        </div>
      </div>
    </section>
  )
}

/** ── المشاريع بالصور: دار (عريضة)، عمارة، تهيئة محلّ — ونفس الروابط متاع «ابدأ مشروعك» ── */
export function HomeWorks({ locale, t }: { locale: Locale; t: Dict }) {
  const a = t.accueil
  const w = t.works
  const cards = [
    { key: 'construction', href: `/${locale}/simulateur?kind=construction`, image: '/accueil/maison.webp', srcSet: HOUSE_SRCSET, sizes: HOUSE_SIZES, title: w.kinds.construction, body: w.kindHints.construction, wide: true },
    { key: 'immeuble', href: `/${locale}/commencer?type=immeuble`, image: '/accueil/immeuble.webp', srcSet: undefined, sizes: undefined, title: w.planKinds.immeuble, body: w.planKindHints.immeuble, wide: false },
    { key: 'amenagement', href: `/${locale}/simulateur?kind=amenagement`, image: '/accueil/amenagement.webp', srcSet: undefined, sizes: undefined, title: w.kinds.amenagement, body: w.kindHints.amenagement, wide: false },
  ]
  return (
    <section id="home-works" className="home-works hidden lg:block">
      <div className="mx-auto max-w-6xl px-4 py-24">
        <p className="home-eyebrow">{a.worksEyebrow}</p>
        <h2 className="home-title">{t.journey.headline}</h2>
        <div className="mt-10 grid grid-cols-2 gap-6">
          {cards.map((c) => (
            <Link key={c.key} href={c.href} className={`home-card group ${c.wide ? 'col-span-2 min-h-[25rem]' : 'min-h-[23rem]'}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- صورة ثابتة في public/accueil */}
              <img src={c.image} srcSet={c.srcSet} sizes={c.sizes} alt="" loading="lazy" />
              <span className="home-card-shade" aria-hidden="true" />
              <span className="home-card-body">
                <span className="home-card-title">{c.title}</span>
                <span className="home-card-text">{c.body}</span>
                <span className="home-card-more">
                  {a.worksMore}
                  <Arrow />
                </span>
              </span>
            </Link>
          ))}
        </div>
        <p className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-1">
          <Link href={`/${locale}/commencer`} className="home-link">
            {a.worksAll}
            <Arrow />
          </Link>
          <span className="text-sm text-muted">{a.worksAllHint}</span>
        </p>
      </div>
    </section>
  )
}

/** ── «مهني وتحبّ تخدم مع اللَّبنة؟»: نصّ، فعل، وفسيفساء صور من الحضيرة ── */
export function HomeJoin({ locale, t }: { locale: Locale; t: Dict }) {
  const a = t.accueil
  const img = 'size-full object-cover shadow-lg'
  return (
    <section id="home-join" className="hidden lg:block">
      <div className="mx-auto grid max-w-6xl grid-cols-2 items-center gap-16 px-4 py-24">
        <div className="min-w-0">
          <p className="home-eyebrow">{a.prosEyebrow}</p>
          <h2 className="home-title">{t.pros.title}</h2>
          <p className="mt-5 leading-8 text-ink-soft">{t.pros.lede}</p>
          <p className="mt-4 text-sm leading-7 font-semibold text-ink">{t.pros.notPack}</p>
          <Link href={`/${locale}/professionnels`} className="home-cta mt-8">
            {t.pros.cta}
            <Arrow />
          </Link>
        </div>
        <div aria-hidden="true" className="grid grid-cols-2 grid-rows-[11rem_11rem_9rem] gap-4">
          {/* eslint-disable @next/next/no-img-element -- صور ثابتة في public/accueil */}
          <img src="/accueil/chantier-2.webp" alt="" loading="lazy" className={`${img} row-span-2`} />
          <img src="/accueil/chantier-1.webp" alt="" loading="lazy" className={img} />
          <img src="/accueil/chantier-4.webp" alt="" loading="lazy" className={img} />
          <img src="/accueil/chantier-3.webp" alt="" loading="lazy" className={`${img} col-span-2`} />
          {/* eslint-enable @next/next/no-img-element */}
        </div>
      </div>
    </section>
  )
}

/**
 * ── شركاء اللَّبنة بشعاراتهم: من يحمل باكُه البانيير (نفس النظرة متاع الشريط الدوّار) ──
 * الاسم تحت الشعار ديما: شريك «مثال» يبان باسمه «(مثال)»، ما يتقدّمش كأنّه شركة حقيقية.
 */
/** count: من الإدارة (03/12/2026، كانت 12): «نماذج المساكن» ← العدد في الصفحات العمومية؛ صفر = بلا قسم */
export function HomePartners({ locale, t, partners, count, hasBanks }: { locale: Locale; t: Dict; partners: Banner[]; count: number; hasBanks: boolean }) {
  const a = t.accueil
  const shown = partners
    .filter((p) => p.logo_media_id)
    .slice(0, count)
    .map((p) => inLocale(locale, p, ['company_name']))
  if (shown.length === 0) return null
  return (
    <section id="home-partners" className="hidden lg:block">
      <div className="mx-auto max-w-6xl px-4 py-24 text-center">
        <p className="home-eyebrow">{a.partnersEyebrow}</p>
        <h2 className="home-title">{t.partners.title}</h2>
        {/* «وبنوك» كي يكون فمّا بنك شريك برك (أوديت 06/12/2026) */}
        <p className="mx-auto mt-4 max-w-2xl leading-7 text-ink-soft">{hasBanks ? t.partners.lede : t.partners.ledeNoBanks}</p>
        <ul className="mt-12 grid grid-cols-6 gap-x-6 gap-y-10">
          {shown.map((p) => (
            <li key={p.supplier_id} className="min-w-0">
              <Link href={`/${locale}/partenaires/${partnerSlug(p.ref)}`} className="home-logo">
                {/* eslint-disable-next-line @next/next/no-img-element -- الشعار يُقرأ من /api/files بعد فحص الظهور */}
                <img {...fileImage(`/api/files/partner/${p.logo_media_id}`, 'thumb')} alt="" loading="lazy" />
                <span>{p.company_name}</span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-12 flex justify-center gap-3">
          <Link href={`/${locale}/partenaires`} className="home-cta">
            {a.partnersAll}
            <Arrow />
          </Link>
          <Link href={`/${locale}/fournisseur/inscription`} className="home-cta home-cta--ghost">
            {a.partnersJoin}
          </Link>
        </div>
      </div>
    </section>
  )
}

/**
 * ── «اتّصل بنا»: الهاتف، البريد والمقرّ، وأبواب الطلبات ──
 * بلا نموذج «رسالة حرّة»: كلّ طلب يدخل من بابه (مشروع، مهني، شريك، إشهار) ويوصل الفريق.
 */
export function HomeContact({ locale, t }: { locale: Locale; t: Dict }) {
  const a = t.accueil
  const map = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(COMPANY.address.fr)}`
  const doors: { href: string; title: string; hint: string; icon: IconName }[] = [
    { href: `/${locale}/commencer`, title: t.journey.title, hint: a.startHint, icon: 'helmet' },
    { href: `/${locale}/professionnels`, title: t.pros.homeTitle, hint: a.prosHint, icon: 'briefcase' },
    { href: `/${locale}/fournisseur/inscription`, title: t.home.supplierCta, hint: a.partnerHint, icon: 'building' },
    { href: `/${locale}/publicite`, title: t.app.advertise, hint: a.adsHint, icon: 'megaphone' },
  ]
  return (
    <section id="home-contact" className="hidden bg-canvas lg:block">
      <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,5fr)_minmax(0,6fr)] gap-16 px-4 py-24">
        <div className="min-w-0">
          <p className="home-eyebrow">{a.contactEyebrow}</p>
          <h2 className="home-title">{t.legal.contactTitle}</h2>
          <p className="mt-5 leading-8 text-ink-soft">{a.contactBody}</p>
          <ul className="home-coords mt-8 grid gap-5">
            <li>
              <Icon name="phone" className="size-6" />
              <span className="min-w-0">
                <span className="home-coord-label">{a.phone}</span>
                <a href={companyPhoneHref()} dir="ltr" className="num home-coord-value">
                  {companyPhoneLabel()}
                </a>
              </span>
            </li>
            <li>
              <Icon name="mail" className="size-6" />
              <span className="min-w-0">
                <span className="home-coord-label">{a.email}</span>
                <a href={`mailto:${COMPANY.email}`} dir="ltr" className="home-coord-value">
                  {COMPANY.email}
                </a>
              </span>
            </li>
            <li>
              <Icon name="pin" className="size-6" />
              <span className="min-w-0">
                <span className="home-coord-label">{a.seat}</span>
                <span className="block text-sm leading-7 text-ink">{COMPANY.address[locale]}</span>
                <a href={map} target="_blank" rel="noopener noreferrer" className="home-link mt-1 text-sm">
                  {a.map}
                  <Arrow />
                </a>
              </span>
            </li>
          </ul>
        </div>
        <ul className="grid content-center gap-3">
          {doors.map((d) => (
            <li key={d.href}>
              <Link href={d.href} className="home-door group">
                <span className="home-door-icon">
                  <Icon name={d.icon} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-bold text-ink">{d.title}</span>
                  <span className="mt-0.5 block text-sm text-muted">{d.hint}</span>
                </span>
                <Arrow />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/** ── «ارجع للفوق»: مربّع ذهبي في الركن، على الحاسوب وحده ── */
export function HomeToTop({ t }: { t: Dict }) {
  return (
    <a href="#top" aria-label={t.accueil.toTop} className="home-totop hidden lg:grid">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-5">
        <path d="M12 19V5M6 11l6-6 6 6" />
      </svg>
    </a>
  )
}
