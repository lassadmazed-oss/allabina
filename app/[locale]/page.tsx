import type { Metadata } from 'next'
import { organizationJsonLd, pageSeo } from '@/lib/seo'
import Link from 'next/link'
import AdShowcase from '@/components/AdShowcase'
import { HomeAbout, HomeContact, HomeJoin, HomePartners, HomePhases, HomeToTop, HomeWorks } from '@/components/HomeDesk'
import HomeLbina from '@/components/HomeLbina'
import Icon, { type IconName } from '@/components/Icon'
import PublicHeader from '@/components/PublicHeader'
import Steps from '@/components/Steps'
import ModelsRoll from '@/components/ModelsRoll'
import PartnerLogo from '@/components/PartnerLogo'
import StoryShow from '@/components/StoryShow'
import TeamWho from '@/components/TeamWho'
import { COMPANY, TEAM_PHOTO } from '@/lib/company'
import { formatPercent } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { partnerSlug } from '@/lib/partners'
import { btnGhost, btnGold, btnPrimary } from '@/components/ui'
import { partnerIn } from '@/lib/french-text'
import { publicBanners, publicDirectory, publicHasBanks, publicLbina, publicMethods, publicModelSettings, publicModels, publicStories, publicStoryMedia } from '@/lib/public-cache'
import { getPhases } from '@/lib/site-queries'
import { buildShow } from '@/lib/story-show'
import { STORIES_MAX, firstModels } from '@/lib/model-queries'
import { architectLogos, architectWorks } from '@/lib/architect-works'
import { isFaster, isHighlighted, isSameCost } from '@/lib/construction'
import { IDEA_SIZES, fileImage } from '@/lib/file-image'

/**
 * الصفحات العمومية المخبّية (السرعة، 04/12/2026، «سرعة الصفحات العمومية»): الصفحة الأولى ما تقراش الجلسة ولا رؤوس
 * الطلب، فتتحضّر مرّة وتتبعث جاهزة لكلّ زائر من Vercel. تتعاود تتحضّر كي الإدارة تبدّل حاجة تبان فيها
 * (revalidatePublic ← الوسم public-data)، وإلّا كلّ خمس دقايق كيف حافظة المعطيات (lib/public-cache.ts).
 */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = toLocale((await params).locale)
  return pageSeo(locale, '', getDict(locale))
}

/** مراحل الحضيرة وتصاور كلّ قصّة في الصفحة الأولى (مخبّية: publicStoryMedia) */
async function loadShow(projectIds: string[]) {
  const [phases, media] = await Promise.all([getPhases(), Promise.all(projectIds.map((id) => publicStoryMedia(id)))])
  return { phases, media }
}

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
      <Link href={href} className={`tap inline-flex min-h-9 shrink-0 items-center gap-0.5 text-sm font-semibold sm:hidden ${dark ? 'text-gold-light' : 'text-brand'}`}>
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
 * أوّل شاشة (24/11/2026): «نقدّمو اللبنة من أوّل شاشة كفريق مسؤول على مشروعك. عوض ما نحطّو المورّدين في
 * الواجهة، نحطّو تصويرة حقيقية لفريق اللبنة في الورشة، ومعاها توضيح شكون يتابع الحريف … الكاتالوج يبقى ظاهر
 * في القائمة، وواجهة الشركاء والإعلانات تجي بعد تقديم الفريق وأعماله. هكّا الحريف يتعرّف على الناس اللي باش
 * تخدم معاه قبل ما يشوف شكون يزوّد المواد». النصوص نصوصه. الفعل الأوّل يبقى واحداً («احكيلنا على مشروعك»
 * ← «ابدأ مشروعك»)، والثاني يفتح «من نحن؟» على الفريق.
 *
 * على الحاسوب (24/11/2026، «نحبّها قريبة» من موقع شركة بناء أوروبية بعثو صاحب المشروع): الواجهة
 * صورة على كامل العرض والرأس فوقها، ثمّ المراحل الثلاث، «من نحن؟»، المشاريع بالصور، المهنيين،
 * الشركاء و«اتّصل بنا» (components/HomeDesk.tsx). الهاتف واللوحة ما تبدّلوش.
 */
export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const [models, stories, architects, methods, banners, modelSettings, lbina, hasBanks] = await Promise.all([publicModels(), publicStories(STORIES_MAX), publicDirectory('architecte', undefined, undefined), publicMethods(), publicBanners(), publicModelSettings(), publicLbina(), publicHasBanks()])
  // قصص النجاح: العدد من الإدارة (03/12/2026، كانت 3): «نماذج المساكن» ← العدد في الصفحات العمومية؛ صفر = بلا قسم
  const homeStories = stories.slice(0, modelSettings.stories_count)
  // «قصص النجاح» تدور (05/12/2026): تصاور كلّ قصّة بمراحلها وألوانها — lib/story-show.ts
  const show =
    homeStories.length > 0
      ? buildShow({ stories: homeStories, ...(await loadShow(homeStories.map((s) => s.project_id))), locale, t })
      : null
  // اسم المكتب وتقديمه بالفرنسية كي يكونو (النصوص بالفرنسية، 04/12/2026)
  const homeArchitects = architects.slice(0, modelSettings.architects_count).map((x) => partnerIn(locale, x))
  // «نماذج تعطيك فكرة» (04/12/2026): صورة وحدة من أعمال كلّ معماري ظاهر، باللوغو والاسم — lib/architect-works.ts
  const works = architectWorks(architects)
  const logos = architectLogos(architects)
  const a = t.accueil
  // شريط «أفكار للديكور»: صور من الداخل، متنوّعة الغرف (فناء، مطبخ، بيت استحمام، مكتب، غرفة نوم). العدد من الإدارة
  // (30/11/2026، كان خمسة): «نماذج المساكن» ← العدد في الصفحات العمومية؛ صفر = بلا شريط
  const ideas = [...IDEA_SLUGS.map((slug) => models.find((m) => m.slug === slug)), ...models]
    .filter((m, index, list): m is (typeof models)[number] => !!m && list.indexOf(m) === index)
    .flatMap((model) => {
      const image = model.images.find((i) => i.kind === 'interior')
      return image ? [{ model, image }] : []
    })
    .slice(0, modelSettings.ideas_count)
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
      {/* تسريع LCP: تحميل صورة الواجهة مسبقاً بالتوازي مع الـ CSS (نسخة الهاتف أو الحاسوب حسب العرض) */}
      {TEAM_PHOTO.phone && <link rel="preload" as="image" href={TEAM_PHOTO.phone} media="(max-width: 479px)" fetchPriority="high" />}
      <link rel="preload" as="image" href={TEAM_PHOTO.src} media={TEAM_PHOTO.phone ? '(min-width: 480px)' : undefined} fetchPriority="high" />
      {/* البحث (25/11/2026): بطاقة الشركة لجوجل وبينغ ومحرّكات الذكاء الاصطناعي — lib/seo.ts */}
      <script id="seo-organization" type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd(locale, t)) }} />
      {/* على الحاسوب: الشريط الإشهاري فوق، والرأس شفّاف فوق صورة الواجهة (app/globals.css، «.home-over»). بلا
          جلسة: الصفحة تتخبّى، والحساب يجي في المتصفّح (components/HeaderAccount.tsx) */}
      <div className="home-over">
        <PublicHeader locale={locale} t={t} />
      </div>

      <main>
        <section className="home-hero border-b border-line bg-canvas">
          <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 sm:gap-8 sm:py-16 lg:grid-cols-2 lg:items-center">
            <div className="min-w-0">
              {/* «اللبنة للبناء والإعمار · مقاولة بناء»: الاسم الاجتماعي كما في السجلّ، ثمّ ما نحن */}
              <p className="text-xs font-semibold text-gold sm:text-sm">
                {COMPANY.legalName[locale]} · {a.heroKind}
              </p>
              {/* السؤال فوق جملة الفريق (التقرير الخارجي؛ سيف، 29/11/2026): الزائر يلقى روحو من أوّل كلمة، والجملة جملتو */}
              <p id="hero-question" className="display mt-2 text-lg font-bold text-ink sm:mt-3 sm:text-2xl">
                {a.heroQuestion}
              </p>
              {/* الشعار (05/12/2026، سيف: «نحسبوها قبل ما نبنيوها … نوليو معروفين بالكلمتين هذو»): «نبنيوها» بالذهبي كيما البوست */}
              <h1 className="display mt-1 max-w-3xl text-[1.7rem] font-extrabold text-brand sm:mt-2 sm:text-5xl">
                {a.heroTitle} <span className="hero-hl">{a.heroTitleHl}</span>.
              </h1>
              <p className="mt-3 max-w-2xl text-[0.95rem] leading-7 text-ink-soft sm:mt-4 sm:text-lg sm:leading-8">{a.heroBody}</p>
              {/*
                الفعل الأوّل واحد (مسار واحد، 21/11/2026): «احكيلنا على مشروعك» يفتح «ابدأ مشروعك» — الكلفة
                والاختيارات خطوتان داخله. والثاني يعرّف بالفريق: شاشة جديدة («من نحن؟»)، لا نزول في نفس الصفحة.
              */}
              <div id="hero-actions" className="mt-5 grid gap-2.5 sm:mt-8 sm:flex sm:flex-wrap sm:gap-3">
                <Link id="hero-start" href={deposit} className={`${btnGold} min-h-14 gap-2 px-8 text-lg`}>
                  {a.heroTalk}
                  <Icon name="chevron" className="size-5 rtl:-scale-x-100" />
                </Link>
                <Link id="hero-team-link" href={`/${locale}/presentation#equipe`} className={`${btnGhost} min-h-14 px-6 text-base`}>
                  {a.heroTeam}
                </Link>
              </div>
            </div>
            {/* التصويرة، وبجنبها «مع شكون تتعامل؟». على الحاسوب التصويرة هي خلفية الواجهة كلّها، والبطاقة فوقها */}
            <figure id="hero-team" className="home-hero-team min-w-0">
              {/* مخبّية بالـCSS (التصويرة ولّات خلفية الواجهة)، أما المتصفّح يحمّلها: على التليفون ياخو نفس النسخة المقصوصة
                  متاع الخلفية (srcSet)، باش ما يحمّلش 232 كيلو زايدين (04/12/2026، السرعة). فوق 479 «2000px» موش «100vw»:
                  وإلّا شاشة 1024 تاخو المقصوصة (1040) وهي تحمّل الكاملة للخلفية، فتتحمّل الزوز */}
              {/* eslint-disable-next-line @next/next/no-img-element -- صورة ثابتة في public/accueil */}
              <img src={TEAM_PHOTO.src} {...(TEAM_PHOTO.phone ? { srcSet: `${TEAM_PHOTO.phone} 1040w, ${TEAM_PHOTO.src} 2000w`, sizes: '(max-width: 479px) 340px, 2000px' } : {})} alt={TEAM_PHOTO.isTeam ? a.teamPhotoAlt : ''} width={1600} height={1000} className="aspect-[16/10] w-full rounded-2xl border border-line object-cover shadow-lg sm:rounded-3xl" />
              <figcaption className="home-who relative mx-3 -mt-10 rounded-2xl border border-line bg-surface p-4 shadow-lg sm:mx-6 sm:p-5">
                <TeamWho t={t} />
              </figcaption>
            </figure>
          </div>
        </section>

        {/* الحاسوب: المراحل الثلاث تحت الواجهة، ثمّ «من نحن؟» */}
        <HomePhases locale={locale} t={t} />
        {/* برنامج «لبنة بلبنة» (05/12/2026، «زيد بلوك للبرنامج في الصفحة الرئيسية»): تحت «مراحل الأشغال»؛ يتخبّى كي الإدارة تسكّر البرنامج */}
        {lbina.enabled && <HomeLbina locale={locale} t={t} params={lbina.params} />}
        <HomeAbout locale={locale} t={t} />

        {/* الهاتف (25/11/2026، «حطّ واجهة الشركاء قبل من أين تبدأ؟»): الواجهة تطلع فوق الأبواب. الحاسوب يقعد كيما هو */}
        <AdShowcase locale={locale} t={t} id="ad-showcase-phone" className="sm:hidden" media="(max-width: 639.98px)" />

        {/* الهاتف: الأبواب بالأيقونات — كلّ ما في الموقع على بعد ضغطة، بلا فقرات؛ في سطر واحد يتسحب (25/11/2026) */}
        <section id="home-quick" aria-label={t.app.quickTitle} className="mx-auto max-w-6xl px-4 pt-6 sm:hidden">
          <h2 className="display mb-3 text-lg font-bold text-brand">{t.app.quickTitle}</h2>
          <ul id="home-quick-row" className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 swipe-row">
            {quick.map((item) => (
              <li key={item.href} className="w-[4.25rem] shrink-0 snap-start">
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

        {/* الحاسوب: المشاريع بالصور (دار، عمارة، تهيئة محلّ) */}
        <HomeWorks locale={locale} t={t} />

        {/* النماذج تدور وحدها، الأحدث في الأوّل (29/11/2026، «نحبهم يقعدوا ديما يمشيوا ويدوروا») — components/ModelsRoll.tsx */}
        {(models.length > 0 || works.length > 0) && (
          <section id="home-models" className="pt-8 sm:pt-12">
            <div className="mx-auto max-w-6xl px-4">
              <SectionHead title={t.models.homeTitle} lede={t.models.homeLede} href={`/${locale}/modeles`} all={t.models.all} seeAll={t.app.seeAll} />
            </div>
            {/* العدد من الإدارة («النماذج» ← العدد في الصفحات العمومية، 30/11/2026): 0 = الكلّ */}
            {/* ومعاهم أعمال المعماريين: نموذج ثمّ عمل معماري (04/12/2026) */}
            <ModelsRoll models={firstModels(models, modelSettings.home_count)} works={works} logos={logos} locale={locale} t={t} id="home-models-roll" />
          </section>
        )}

        {ideas.length > 0 && ideas.length >= Math.min(3, modelSettings.ideas_count) && (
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
                        {...fileImage(`/api/files/model/${image.id}`, 'half', big ? IDEA_SIZES.big : IDEA_SIZES.small)}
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

        {/* «عندنا زوز طرق في البناء»: التقليدي والبلوك — «نفس الكلفة · أسرع» (05/12/2026)، ولّا «أقلّ بنسبة» كي ترجع نسبة في اللوحة */}
        {methods.length > 1 && (
          <section id="methods" className="mx-auto max-w-6xl px-4 pt-8 sm:pt-12">
            <SectionHead title={t.build.homeTitle} lede={t.build.homeLede} href={`/${locale}/methodes`} all={t.build.compare} seeAll={t.app.seeAll} />
            <ul className="grid grid-cols-2 gap-2.5 sm:gap-4">
              {methods.map((x) => (
                <li key={x.code}>
                  <Link
                    href={`/${locale}/simulateur?method=${x.code}`}
                    className={`flex h-full flex-col gap-2 rounded-2xl border bg-surface p-3.5 transition hover:border-brand sm:p-5 ${isHighlighted(x) ? 'border-gold' : 'border-line'}`}
                  >
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="display text-base font-bold text-brand sm:text-lg">{nameOf(locale, x)}</span>
                      {x.discount_rate > 0 ? (
                        <span className="rounded-full bg-gold-soft px-2.5 py-0.5 text-xs font-bold text-gold">
                          {t.build.cheaper} <span className="num">{formatPercent(x.discount_rate)}</span>
                        </span>
                      ) : (
                        isSameCost(x) && (
                          <span className="rounded-full bg-gold-soft px-2.5 py-0.5 text-xs font-bold text-gold">
                            {t.build.sameCost}
                            {isFaster(x) && ` · ${t.build.faster}`}
                          </span>
                        )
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
          {/* العدد من الإدارة (04/12/2026، «خلّي عدد المعماريين في الصفحة الأولى يتبدّل من الإدارة»): 0 = البلوك برك */}
          {homeArchitects.length > 0 && (
            /* سطر واحد (25/11/2026): على الهاتف يتسحب بالصبع، ومن اللوحة الثلاثة جنب بعضهم */
            <ul id="home-architects-row" className="-mx-4 mt-3 flex snap-x gap-2.5 overflow-x-auto px-4 pb-1 swipe-row sm:mx-0 sm:mt-4 sm:grid sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:px-0 sm:pb-0">
              {homeArchitects.map((x) => (
                <li key={x.supplier_id} className="w-[78%] shrink-0 snap-start sm:w-auto">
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

        {homeStories.length > 0 && show && (
          <section id="stories" className="mx-auto max-w-6xl px-4 pt-8 sm:pt-12">
            <SectionHead title={t.stories.homeTitle} lede={t.stories.homeLede} href={`/${locale}/realisations`} all={t.stories.all} seeAll={t.app.seeAll} />
            {/* «خلّي التصاور نتاع المراحل يدوروا … كي يوليو عندنا برشا قصص نجاح يوليو يدوروا هما» (05/12/2026) */}
            <StoryShow slides={show.slides} stories={show.stories} t={t.stories} />
          </section>
        )}

        {/*
          «المساحة الإشهارية بالكلّية نعملوها كبيرة ومحترمة، وفيها لي برودوي» (19/11) — ومكانها منذ 24/11/2026:
          «واجهة الشركاء والإعلانات تجي بعد تقديم الفريق وأعماله»: الحريف يتعرّف على من يخدم معه قبل من يزوّد الموادّ.
        */}
        <AdShowcase locale={locale} t={t} className="max-sm:hidden" media="(min-width: 640px)" />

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
        <HomePartners locale={locale} t={t} partners={banners} count={modelSettings.partners_count} hasBanks={hasBanks} />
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
