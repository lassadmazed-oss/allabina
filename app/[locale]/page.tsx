import Link from 'next/link'
import AdShowcase from '@/components/AdShowcase'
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
import { getDirectory } from '@/lib/partner-queries'
import { partnerSlug } from '@/lib/partners'
import { getPublishedStories } from '@/lib/site-queries'
import { btnGhost, btnGold, btnPrimary } from '@/components/ui'

/** النماذج التي تُؤخذ صورها الداخلية أوّلاً لشريط الأفكار؛ وما نقص يُكمَّل من غيرها */
const IDEA_SLUGS = ['maison-140-patio', 'maison-110-moderne', 'maison-120', 'maison-150-etage', 'villa-220']

/**
 * الصفحة الأولى (§12.1 «Accueil»): ماذا تفعل اللَّبنة للمواطن، من أين يبدأ،
 * والطريق في أربع خطوات. المزوّد وفريق اللَّبنة لهما بابان أسفل الصفحة.
 * «واضحة لغير التقنيّين»: فعلان فقط في الأعلى — احسب، أو أودع مطلبك.
 */
export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const [session, models, stories, architects, methods] = await Promise.all([getSession(), getPublishedModels(), getPublishedStories(3), getDirectory({ trade: 'architecte' }), getConstructionMethods()])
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
  const deposit = session?.kind === 'citizen' ? `/${locale}/citoyen/demandes/nouvelle` : `/${locale}/citoyen/inscription`

  return (
    <div className="min-h-dvh bg-ground">
      <PublicHeader locale={locale} t={t} session={session} />

      <main>
        <section className="border-b border-line bg-canvas">
          <div className={`mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:py-16 ${heroImage ? 'lg:grid-cols-2 lg:items-center' : ''}`}>
            <div className="min-w-0">
            <p className="text-sm font-semibold text-gold">{t.tagline}</p>
            <h1 className="display mt-2 max-w-3xl text-3xl font-extrabold text-brand sm:text-5xl">{t.site.heroTitle}</h1>
            <p className="mt-4 max-w-2xl text-ink-soft sm:text-lg">{t.site.heroLede}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={`/${locale}/simulateur`} className={`${btnGold} min-h-12 px-6 text-base`}>
                {t.site.heroCta}
              </Link>
              <Link href={`/${locale}/choix`} className={`${btnPrimary} min-h-12 px-6 text-base`}>
                {t.site.heroChoices}
              </Link>
              <Link href={deposit} className={`${btnGhost} min-h-12 px-6 text-base`}>
                {t.site.heroSecond}
              </Link>
              {session?.kind === 'citizen' && (
                <Link href={`/${locale}/citoyen`} className={`${btnGhost} min-h-12 px-6 text-base`}>
                  {t.nav.myDossier}
                </Link>
              )}
            </div>
            </div>
            {heroImage && featured && (
              <Link href={`/${locale}/modeles/${featured.slug}`} className="group relative block overflow-hidden rounded-3xl border border-line shadow-xl">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/files/model/${heroImage.id}`} alt={locale === 'fr' ? featured.title_fr : featured.title_ar} className="aspect-[3/2] w-full object-cover transition duration-700 group-hover:scale-[1.03]" />
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-brand-deep/85 to-transparent px-5 pt-12 pb-4 text-sm font-semibold text-white">
                  {locale === 'fr' ? featured.title_fr : featured.title_ar} · {t.models.see}
                </span>
              </Link>
            )}
          </div>
        </section>

        {/* «المساحة الإشهارية بالكلّية نعملوها كبيرة ومحترمة، وفيها لي برودوي» */}
        <AdShowcase locale={locale} t={t} />

        {picks.length > 0 && (
          <section className="mx-auto max-w-6xl px-4 pt-12">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="display text-xl font-bold text-brand sm:text-2xl">{t.models.homeTitle}</h2>
                <p className="mt-1 text-sm text-muted">{t.models.homeLede}</p>
              </div>
              <Link href={`/${locale}/modeles`} className={btnGhost}>
                {t.models.all}
              </Link>
            </div>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {picks.map((m) => (
                <ModelCard key={m.id} model={m} locale={locale} t={t} />
              ))}
            </div>
          </section>
        )}

        {ideas.length >= 3 && (
          <section className="mt-12 bg-brand-deep">
            <div className="mx-auto max-w-6xl px-4 py-12">
              <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="display text-xl font-bold text-white sm:text-2xl">{t.models.ideasTitle}</h2>
                  <p className="mt-1 text-sm text-white/75">{t.models.ideasLede}</p>
                </div>
                <Link href={`/${locale}/modeles#ideas`} className={btnGold}>
                  {t.models.all}
                </Link>
              </div>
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
          <section id="methods" className="mx-auto max-w-6xl px-4 pt-12">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="display text-xl font-bold text-brand sm:text-2xl">{t.build.homeTitle}</h2>
                <p className="mt-1 max-w-2xl text-sm text-muted">{t.build.homeLede}</p>
              </div>
              <Link href={`/${locale}/methodes`} className={btnGhost}>
                {t.build.compare}
              </Link>
            </div>
            <ul className="grid gap-4 sm:grid-cols-2">
              {methods.map((x) => (
                <li key={x.code}>
                  <Link
                    href={`/${locale}/simulateur?method=${x.code}`}
                    className={`flex h-full flex-col gap-2 rounded-2xl border bg-surface p-5 transition hover:border-brand ${x.discount_rate > 0 ? 'border-gold' : 'border-line'}`}
                  >
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="display text-lg font-bold text-brand">{nameOf(locale, x)}</span>
                      {x.discount_rate > 0 && (
                        <span className="rounded-full bg-gold-soft px-2.5 py-0.5 text-xs font-bold text-gold">
                          {t.build.cheaper} <span className="num">{formatPercent(x.discount_rate)}</span>
                        </span>
                      )}
                    </span>
                    <span className="text-sm leading-7 text-ink-soft">{locale === 'fr' ? x.summary_fr : x.summary_ar}</span>
                    <span className="mt-auto pt-1 text-sm font-semibold text-gold">{t.build.simulate}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* المعماري في الصدارة (19/11/2026): من يبني يختار من يرسم له */}
        <section id="architects" className="mx-auto max-w-6xl px-4 pt-12">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-gold-light bg-gold-soft px-5 py-6 sm:px-8">
            <div className="min-w-0">
              <h2 className="display text-xl font-bold text-brand-deep sm:text-2xl">{t.archi.homeTitle}</h2>
              <p className="mt-1 max-w-2xl text-sm text-ink-soft">{t.archi.homeLede}</p>
            </div>
            <Link href={`/${locale}/architectes`} className={`${btnPrimary} min-h-12 px-6 text-base`}>
              {t.archi.all}
            </Link>
          </div>
          {architects.length > 0 && (
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
          <section id="stories" className="mx-auto max-w-6xl px-4 pt-12">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="display text-xl font-bold text-brand sm:text-2xl">{t.stories.homeTitle}</h2>
                <p className="mt-1 text-sm text-muted">{t.stories.homeLede}</p>
              </div>
              <Link href={`/${locale}/realisations`} className={btnGhost}>
                {t.stories.all}
              </Link>
            </div>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {stories.map((s) => (
                <StoryCard key={s.project_id} story={s} locale={locale} t={t} />
              ))}
            </div>
          </section>
        )}

        <section className="mx-auto max-w-6xl px-4 py-12">
          <h2 className="display mb-5 text-xl font-bold text-brand sm:text-2xl">{t.site.stepsTitle}</h2>
          <Steps t={t} />
          <p className="mt-5 text-sm">
            <Link href={`/${locale}/comment-ca-marche`} className="font-semibold text-brand underline underline-offset-4">
              {t.site.how}
            </Link>
            <span className="mx-2 text-faint">·</span>
            <Link href={`/${locale}/modeles`} className="font-semibold text-brand underline underline-offset-4">
              {t.models.title}
            </Link>
            <span className="mx-2 text-faint">·</span>
            <Link href={`/${locale}/offres`} className="font-semibold text-brand underline underline-offset-4">
              {t.offers.title}
            </Link>
            <span className="mx-2 text-faint">·</span>
            <Link href={`/${locale}/presentation`} className="font-semibold text-brand underline underline-offset-4">
              {t.site.about}
            </Link>
          </p>
        </section>

        <section className="border-t border-line bg-canvas">
          <div className="mx-auto grid max-w-6xl gap-4 px-4 py-10 sm:grid-cols-2 lg:grid-cols-3">
            {/* «المهني اللي يحبّ يخدم يبعث لنا السي في نتاعو»: ليس شريكاً ولا يشري باكاً */}
            <div id="home-pros" className="rounded-2xl border border-gold-light bg-surface p-5">
              <h2 className="display text-lg font-bold text-brand">{t.pros.homeTitle}</h2>
              <p className="mt-1 text-sm text-muted">{t.pros.homeBody}</p>
              <div className="mt-4">
                <Link href={`/${locale}/professionnels`} className={btnGhost}>
                  {t.pros.cta}
                </Link>
              </div>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-5">
              <h2 className="display text-lg font-bold text-brand">{t.home.supplierTitle}</h2>
              <p className="mt-1 text-sm text-muted">{t.home.supplierBody}</p>
              <div className="mt-4">
                <Link href={`/${locale}/fournisseur/inscription`} className={btnGhost}>
                  {t.home.supplierCta}
                </Link>
              </div>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-5">
              <h2 className="display text-lg font-bold text-brand">{t.home.adminTitle}</h2>
              <p className="mt-1 text-sm text-muted">{t.home.adminBody}</p>
              <div className="mt-4">
                <Link href={`/${locale}/connexion`} className={btnGhost}>
                  {t.common.login}
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}
