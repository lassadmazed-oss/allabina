import Link from 'next/link'
import AdShowcase from '@/components/AdShowcase'
import { HomeAbout, HomeContact, HomeJoin, HomePartners, HomePhases, HomeToTop, HomeWorks } from '@/components/HomeDesk'
import Icon, { type IconName } from '@/components/Icon'
import PublicHeader from '@/components/PublicHeader'
import Steps from '@/components/Steps'
import ModelCard from '@/components/ModelCard'
import PartnerLogo from '@/components/PartnerLogo'
import StoryCard from '@/components/StoryCard'
import { getSession } from '@/lib/auth'
import { getConstructionMethods } from '@/lib/construction-queries'
import { formatPercent } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getPublishedModels } from '@/lib/model-queries'
import { coverOf } from '@/lib/models'
import { getBanners, getDirectory } from '@/lib/partner-queries'
import { partnerSlug } from '@/lib/partners'
import { getPublishedStories } from '@/lib/site-queries'
import { btnGhost, btnGold, btnPrimary } from '@/components/ui'

/** النماذج التي تُؤخذ صورها الداخلية أوّلاً لشريط الأفكار؛ وما نقص يُكمَّل من غيرها */
const IDEA_SLUGS = ['maison-140-patio', 'maison-110-moderne', 'maison-120', 'maison-150-etage', 'villa-220']

/**
 * رأس قسم. على الهاتف: العنوان ورابط صغير «الكلّ ‹» — «كتيبة برشا» قال صاحب المشروع (19/11/2026)،
 * فالشرح يظهر من اللوحة فما فوق. على الحاسوب: العنوان، شرحه، وزرّ.
 */
function SectionHead({ title, lede, href, all, seeAll, dark = false }: { title: string; lede?: string; href: string; all: string; seeAll: string; dark?: boolean }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3 sm:mb-5">
      <div className="min-w-0">
        <h2 className={`display text-lg font-bold sm:text-2xl ${dark ? 'text-white' : 'text-brand'}`}>{title}</h2>
        {lede && <p className={`mt-1 hidden max-w-2xl text-sm sm:block ${dark ? 'text-white/75' : 'text-muted'}`}>{lede}</p>}
      </div>
      <Link href={href} className={`inline-flex min-h-9 shrink-0 items-center gap-0.5 text-sm font-semibold sm:hidden ${dark ? 'text-gold-light' : 'text-brand'}`}>
        {seeAll}
        <Icon name="chevron" className="size-4 rtl:-scale-x-100" />
      </Link>
      {/* الزرّ يحمل `inline-flex` من عنده: الإخفاء على الهاتف يكون في غلافه، لا معه في نفس القائمة */}
      <span className="hidden shrink-0 sm:block">
        <Link href={href} className={dark ? btnGold : btnGhost}>
          {all}
        </Link>
      </span>
    </div>
  )
}

/**
 * الصفحة الأولى (§12.1 «Accueil»): ماذا تفعل اللَّبنة للمواطن، من أين يبدأ،
 * والطريق في أربع خطوات. المزوّد وفريق اللَّبنة لهما بابان أسفل الصفحة.
 * «واضحة لغير التقنيّين»: فعلٌ واحد في الأعلى — «ابدأ مشروعك» (مسار واحد، 21/11/2026).
 *
 * على الحاسوب (24/11/2026، «نحبّها قريبة» من موقع شركة بناء أوروبية بعثو صاحب المشروع): الواجهة
 * صورة على كامل العرض والرأس فوقها، ثمّ المراحل الثلاث، «من نحن؟»، المشاريع بالصور، المهنيين،
 * الشركاء و«اتّصل بنا» (components/HomeDesk.tsx). الهاتف واللوحة ما تبدّلوش.
 */
export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const [session, models, stories, architects, methods, banners] = await Promise.all([getSession(), getPublishedModels(), getPublishedStories(3), getDirectory({ trade: 'architecte' }), getConstructionMethods(), getBanners()])
  // صورة الواجهة في الأعلى: نموذج منشور له واجهة — وبلا نماذج، الصفحة تبقى نصّاً
  const featured = models.find((m) => m.slug === 'maison-150') ?? models.find((m) => m.images.some((i) => i.kind === 'exterior')) ?? null
  const heroImage = featured ? coverOf(featured.images) : null
  // ثلاثة أمثلة متباعدة المساحة
  const picks = models.length <= 3 ? models : [models[0], models[Math.floor(models.length / 2)], models[models.length - 1]]
  // شريط «أفكار للديكور»: خمس صور من الداخل، متنوّعة الغرف (فناء، مطبخ، بيت استحمام، مكتب، غرفة نوم)
  const ideas = [...IDEA_SLUGS.map((slug) => models.find((m) => m.slug === slug)), ...models]
    .filter((m, index, list): m is (typeof models)[number] => !!m && list.indexOf(m) === index)
    .flatMap((model) => {
      const image = model.images.find((i) => i.kind === 'interior')
      return image ? [{ model, image }] : []
    })
    .slice(0, 5)
  // «ابدأ مشروعك» (مسار الحريف، 20/11/2026): كلّ أنواع المشاريع، والحساب وقت «ابعثلنا» لا قبل
  const deposit = `/${locale}/commencer`
  // آخر الصفحة: المهني، الشركة، وفريق اللَّبنة. «المهني اللي يحبّ يخدم يبعث لنا السي في نتاعو»: ليس شريكاً ولا يشري باكاً
  const doors: { id?: string; href: string; title: string; body: string; cta: string; icon: IconName; gold?: boolean }[] = [
    { id: 'home-pros', href: `/${locale}/professionnels`, title: t.pros.homeTitle, body: t.pros.homeBody, cta: t.pros.cta, icon: 'briefcase', gold: true },
    { href: `/${locale}/fournisseur/inscription`, title: t.home.supplierTitle, body: t.home.supplierBody, cta: t.home.supplierCta, icon: 'building' },
    { href: `/${locale}/connexion`, title: t.home.adminTitle, body: t.home.adminBody, cta: t.common.login, icon: 'user' },
  ]
  // الهاتف: ثمانية أبواب بأيقوناتها بدل فقرات تشرحها
  const quick: { href: string; label: string; icon: IconName }[] = [
    { href: `/${locale}/architectes`, label: t.nav.architects, icon: 'architect' },
    { href: `/${locale}/partenaires`, label: t.partners.nav, icon: 'store' },
    { href: `/${locale}/methodes`, label: t.app.methods, icon: 'bricks' },
    { href: `/${locale}/financement`, label: t.nav.financing, icon: 'bank' },
    { href: `/${locale}/realisations`, label: t.nav.stories, icon: 'star' },
    { href: `/${locale}/comment-ca-marche`, label: t.site.how, icon: 'help' },
    { href: `/${locale}/presentation`, label: t.site.about, icon: 'info' },
  ]

  return (
    <div id="top" className="min-h-dvh bg-ground">
      {/* على الحاسوب: الشريط الإشهاري فوق، والرأس شفّاف فوق صورة الواجهة (app/globals.css، «.home-over») */}
      <div className="home-over">
        <PublicHeader locale={locale} t={t} session={session} />
      </div>

      <main>
        <section className="home-hero border-b border-line bg-canvas">
          <div className={`mx-auto grid max-w-6xl gap-5 px-4 py-6 sm:gap-8 sm:py-16 ${heroImage ? 'lg:grid-cols-2 lg:items-center' : ''}`}>
            <div className="min-w-0">
            <p className="text-xs font-semibold text-gold sm:text-sm">{t.tagline}</p>
            <h1 className="display mt-1 max-w-3xl text-[1.7rem] font-extrabold text-brand sm:mt-2 sm:text-5xl">{t.site.heroTitle}</h1>
            {/* الهاتف: جملة واحدة. من اللوحة فما فوق: الفقرة كاملة */}
            <p className="mt-2 text-[0.95rem] leading-7 text-ink-soft sm:hidden">{t.app.heroShort}</p>
            <p className="mt-4 hidden max-w-2xl text-ink-soft sm:block sm:text-lg">{t.site.heroLede}</p>
            {/*
              مسار واحد (صاحب المشروع، 21/11/2026): «مش احسب الكلفة وحدها، واختار ما يدخل لدارك وحدها،
              وابدأ مشروعك وحدها. لا، مسار واحد». فعلٌ واحد في الأعلى، وتحته الطريق: الكلفة والاختيارات خطوتان داخله.
            */}
            <div id="hero-actions" className="mt-4 grid gap-2.5 sm:mt-8 sm:flex sm:flex-wrap sm:gap-3">
              <Link id="hero-start" href={deposit} className={`${btnGold} min-h-14 gap-2 px-8 text-lg`}>
                {t.journey.title}
                <Icon name="chevron" className="size-5 rtl:-scale-x-100" />
              </Link>
              {/* على الهاتف «ملفّي» هو باب «حسابي» في الشريط السفلي */}
              {session?.kind === 'citizen' && (
                <span className="hidden sm:block">
                  <Link href={`/${locale}/citoyen`} className={`${btnGhost} min-h-14 px-6 text-base`}>
                    {t.nav.myDossier}
                  </Link>
                </span>
              )}
            </div>
            <ol id="hero-trail" className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs font-semibold text-ink-soft sm:mt-4 sm:text-sm">
              {t.journey.trail.map((step, i) => (
                <li key={step} className="inline-flex items-center gap-1.5">
                  <span className="num grid size-5 place-items-center rounded-full bg-gold-soft text-[11px] font-bold text-gold">{i + 1}</span>
                  {step}
                </li>
              ))}
            </ol>
            </div>
            {heroImage && featured && (
              <Link href={`/${locale}/modeles/${featured.slug}`} className="group relative block overflow-hidden rounded-2xl border border-line shadow-lg sm:rounded-3xl sm:shadow-xl">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/files/model/${heroImage.id}`} alt={locale === 'fr' ? featured.title_fr : featured.title_ar} className="aspect-[16/9] w-full object-cover transition duration-700 group-hover:scale-[1.03] sm:aspect-[3/2]" />
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-brand-deep/85 to-transparent px-5 pt-12 pb-4 text-sm font-semibold text-white">
                  {locale === 'fr' ? featured.title_fr : featured.title_ar} · {t.models.see}
                </span>
              </Link>
            )}
          </div>
        </section>

        {/* الحاسوب: المراحل الثلاث تحت الواجهة، ثمّ «من نحن؟» */}
        <HomePhases locale={locale} t={t} />
        <HomeAbout locale={locale} t={t} />

        {/* الهاتف: الأبواب بالأيقونات — كلّ ما في الموقع على بعد ضغطة، بلا فقرات */}
        <section id="home-quick" aria-label={t.app.quickTitle} className="mx-auto max-w-6xl px-4 pt-6 sm:hidden">
          <h2 className="display mb-3 text-lg font-bold text-brand">{t.app.quickTitle}</h2>
          <ul className="grid grid-cols-4 gap-x-2 gap-y-3">
            {quick.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="flex flex-col items-center gap-1.5 text-center text-[11px] leading-4 font-semibold text-ink">
                  <span className="grid size-13 place-items-center rounded-2xl bg-brand-soft text-brand">
                    <Icon name={item.icon} />
                  </span>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* «المساحة الإشهارية بالكلّية نعملوها كبيرة ومحترمة، وفيها لي برودوي» */}
        <AdShowcase locale={locale} t={t} />

        {/* الحاسوب: المشاريع بالصور (دار، عمارة، تهيئة محلّ) */}
        <HomeWorks locale={locale} t={t} />

        {picks.length > 0 && (
          <section id="home-models" className="mx-auto max-w-6xl px-4 pt-8 sm:pt-12">
            <SectionHead title={t.models.homeTitle} lede={t.models.homeLede} href={`/${locale}/modeles`} all={t.models.all} seeAll={t.app.seeAll} />
            <div className="rail">
              {picks.map((m) => (
                <ModelCard key={m.id} model={m} locale={locale} t={t} />
              ))}
            </div>
          </section>
        )}

        {ideas.length >= 3 && (
          <section className="mt-8 bg-brand-deep sm:mt-12">
            <div className="mx-auto max-w-6xl px-4 py-7 sm:py-12">
              <SectionHead dark title={t.models.ideasTitle} lede={t.models.ideasLede} href={`/${locale}/modeles#ideas`} all={t.models.all} seeAll={t.app.seeAll} />
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {ideas.map(({ model, image }, index) => {
                  const title = locale === 'fr' ? model.title_fr : model.title_ar
                  const big = index === 0
                  return (
                    <Link
                      key={image.id}
                      href={`/${locale}/modeles/${model.slug}`}
                      className={`group relative block overflow-hidden rounded-2xl bg-brand ${big ? 'col-span-2 lg:row-span-2' : ''}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/files/model/${image.id}`}
                        alt={`${title} — ${t.models.kinds.interior}`}
                        loading="lazy"
                        className={`aspect-[3/2] w-full object-cover transition duration-700 group-hover:scale-[1.04] ${big ? 'lg:absolute lg:inset-0 lg:aspect-auto lg:h-full' : ''}`}
                      />
                      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-3 pb-2.5 pt-10 text-xs font-semibold text-white sm:px-4 sm:text-sm">
                        {title}
                      </span>
                    </Link>
                  )
                })}
              </div>
            </div>
          </section>
        )}

        {/* «عندنا زوز طرق في البناء»: التقليدي والبلوك — والبلوك أقلّ بالنسبة المكتوبة في اللوحة */}
        {methods.length > 1 && (
          <section id="methods" className="mx-auto max-w-6xl px-4 pt-8 sm:pt-12">
            <SectionHead title={t.build.homeTitle} lede={t.build.homeLede} href={`/${locale}/methodes`} all={t.build.compare} seeAll={t.app.seeAll} />
            <ul className="grid grid-cols-2 gap-2.5 sm:gap-4">
              {methods.map((x) => (
                <li key={x.code}>
                  <Link
                    href={`/${locale}/simulateur?method=${x.code}`}
                    className={`flex h-full flex-col gap-2 rounded-2xl border bg-surface p-3.5 transition hover:border-brand sm:p-5 ${x.discount_rate > 0 ? 'border-gold' : 'border-line'}`}
                  >
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="display text-base font-bold text-brand sm:text-lg">{nameOf(locale, x)}</span>
                      {x.discount_rate > 0 && (
                        <span className="rounded-full bg-gold-soft px-2.5 py-0.5 text-xs font-bold text-gold">
                          {t.build.cheaper} <span className="num">{formatPercent(x.discount_rate)}</span>
                        </span>
                      )}
                    </span>
                    {/* الشرح للشاشات الأوسع: على الهاتف الاسم، الفرق، والفعل */}
                    <span className="hidden text-sm leading-7 text-ink-soft sm:block">{locale === 'fr' ? x.summary_fr : x.summary_ar}</span>
                    <span className="mt-auto pt-1 text-sm font-semibold text-gold">{t.build.simulate}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* المعماري في الصدارة (19/11/2026): من يبني يختار من يرسم له */}
        <section id="architects" className="mx-auto max-w-6xl px-4 pt-8 sm:pt-12">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold-light bg-gold-soft px-4 py-4 sm:gap-4 sm:px-8 sm:py-6">
            <div className="min-w-0">
              <h2 className="display text-lg font-bold text-brand-deep sm:text-2xl">{t.archi.homeTitle}</h2>
              <p className="mt-1 hidden max-w-2xl text-sm text-ink-soft sm:block">{t.archi.homeLede}</p>
            </div>
            <Link href={`/${locale}/architectes`} className={`${btnPrimary} min-h-11 px-5 text-sm sm:min-h-12 sm:px-6 sm:text-base`}>
              {t.archi.all}
            </Link>
          </div>
          {/* `grid-cols-1`: عمود لا يتمدّد مع نصّه — سطر اختصاصات طويل يُقصّ ولا يدفع الصفحة جانباً */}
          {architects.length > 0 && (
            <ul className="mt-3 grid grid-cols-1 gap-2.5 sm:mt-4 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
              {architects.slice(0, 3).map((x) => (
                <li key={x.supplier_id}>
                  <Link href={`/${locale}/partenaires/${partnerSlug(x.ref)}`} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 transition hover:border-brand">
                    <PartnerLogo id={x.logo_media_id} name={x.company_name} />
                    <span className="min-w-0">
                      <span className="display block truncate text-base font-bold text-brand">{x.company_name}</span>
                      <span className="block truncate text-xs text-muted">{x.specialties.map((s) => (t.archi.specialties as Record<string, string>)[s] ?? s).join(' · ')}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {stories.length > 0 && (
          <section id="stories" className="mx-auto max-w-6xl px-4 pt-8 sm:pt-12">
            <SectionHead title={t.stories.homeTitle} lede={t.stories.homeLede} href={`/${locale}/realisations`} all={t.stories.all} seeAll={t.app.seeAll} />
            <div className="rail">
              {stories.map((s) => (
                <StoryCard key={s.project_id} story={s} locale={locale} t={t} />
              ))}
            </div>
          </section>
        )}

        <section className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
          <h2 className="display mb-3 text-lg font-bold text-brand sm:mb-5 sm:text-2xl">{t.site.stepsTitle}</h2>
          <Steps t={t} compact />
          {/* على الهاتف هذه الروابط في أبواب الأيقونات فوق */}
          <p className="mt-5 hidden text-sm sm:block">
            <Link href={`/${locale}/comment-ca-marche`} className="font-semibold text-brand underline underline-offset-4">
              {t.site.how}
            </Link>
            <span className="mx-2 text-faint">·</span>
            <Link href={`/${locale}/modeles`} className="font-semibold text-brand underline underline-offset-4">
              {t.models.title}
            </Link>
            <span className="mx-2 text-faint">·</span>
            <Link href={`/${locale}/presentation`} className="font-semibold text-brand underline underline-offset-4">
              {t.site.about}
            </Link>
          </p>
        </section>

        {/* الحاسوب: المهنيين، الشركاء بشعاراتهم، و«اتّصل بنا» — في بلاصة الأبواب الثلاثة */}
        <HomeJoin locale={locale} t={t} />
        <HomePartners locale={locale} t={t} partners={banners} />
        <HomeContact locale={locale} t={t} />

        <section className="border-t border-line bg-canvas lg:hidden">
          <div className="mx-auto grid max-w-6xl gap-2.5 px-4 py-6 sm:grid-cols-2 sm:gap-4 sm:py-10 lg:grid-cols-3">
            {/* «المهني اللي يحبّ يخدم يبعث لنا السي في نتاعو»: ليس شريكاً ولا يشري باكاً */}
            {doors.map((door) => (
              <div key={door.href} id={door.id} className={`rounded-2xl border bg-surface ${door.gold ? 'border-gold-light' : 'border-line'}`}>
                {/* الهاتف: سطر واحد يُضغط */}
                <Link href={door.href} className="flex min-h-14 items-center justify-between gap-3 px-4 sm:hidden">
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
                      <Icon name={door.icon} className="size-5" />
                    </span>
                    <span className="display truncate text-base font-bold text-brand">{door.title}</span>
                  </span>
                  <Icon name="chevron" className="size-5 text-faint rtl:-scale-x-100" />
                </Link>
                {/* من اللوحة فما فوق: البطاقة بشرحها وزرّها */}
                <div className="hidden p-5 sm:block">
                  <h2 className="display text-lg font-bold text-brand">{door.title}</h2>
                  <p className="mt-1 text-sm text-muted">{door.body}</p>
                  <div className="mt-4">
                    <Link href={door.href} className={btnGhost}>
                      {door.cta}
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
      <HomeToTop t={t} />
    </div>
  )
}
