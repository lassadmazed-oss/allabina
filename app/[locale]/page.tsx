import type { Metadata } from 'next'
import { HomeCta, HomeOffers, HomePartnersDs } from '@/components/ds/home/HomeBottom'
import { HERO_AVIF, HERO_SIZES, HomeHero, HomeProjects } from '@/components/ds/home/HomeTop'
import HomeLbinaDs from '@/components/ds/home/HomeLbinaDs'
import { HomeJourney, HomePhasesDs, HomeTeam } from '@/components/ds/home/HomeMiddle'
import PublicHeader from '@/components/PublicHeader'
import { getDict, toLocale } from '@/lib/i18n'
import { publicAds, publicBanners, publicCatalogue, publicChoiceCategories, publicHasBanks, publicLbina, publicModelSettings } from '@/lib/public-cache'
import { organizationJsonLd, pageSeo } from '@/lib/seo'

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

/**
 * الصفحة الأولى = index.html متاع التصميم الجديد (06/12/2026، allabina-desing: «الصفحات اللي صمّمتها استعملهم كيما هوما،
 * زيد كان القطع الناقصة، والباكاند يتربط نظيف»). نفس الأقسام بنفس الترتيب ونفس الكلاسات والحركة:
 * الواجهة والشريطين ← «تحبّ تبني، تكمّل ولا تجدّد؟» ← «لبنة بلبنة» (زوز أقسام) ← «مراحل الأشغال» ← «من فكرتك… إلى
 * دارك» ← «مع شكون تتعامل؟» ← «شركاء اللَّبنة» ← «واجهة الشركاء» ← «عندك مشروع؟».
 *
 * المربوط بالقاعدة: أرقام «لبنة بلبنة» (إعداد الإدارة، والقسمين يتخبّاو كي البرنامج مسكّر)، الشركاء (شريط البانيير،
 * العدد من الإدارة: 0 = بلا قسم)، القطع (الكاتالوج المنشور متاع الشركاء اللي باكهم فيه الواجهة) ومرحلة كلّ صنف، والإعلان. الباقي نصوص التصميم بالعربي
 * وبالفرنسي. الأقسام القديمة اللي ما فماش منها في التصميم (قصص النجاح، النماذج، المعماريين، طرق البناء…) عندها صفحاتها.
 */
export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const [banners, modelSettings, lbina, hasBanks, catalogue, categories, ads] = await Promise.all([
    publicBanners(),
    publicModelSettings(),
    publicLbina(),
    publicHasBanks(),
    publicCatalogue(undefined, undefined),
    publicChoiceCategories(),
    publicAds(),
  ])
  // مرحلة كلّ صنف في البرنامج («المرحلة 19» فوق القطعة): أوّل مرحلة تربط الصنف في إعداد «لبنة بلبنة»
  const stageOf = new Map<string, number>()
  if (lbina.enabled) for (const stage of lbina.params.stages) for (const cat of stage.cats) if (!stageOf.has(cat)) stageOf.set(cat, stage.id)
  const ad = ads.find((x) => x.space_code === 'vitrine') ?? null
  // «واجهة الشركاء» = قطع الشركاء اللي باكهم فيه البانيير برك (وعد الباك: «قطعك تدور بصورها في واجهة الشركاء في
  // الصفحة الأولى» — ar.partners.bBanner)، كيما الواجهة القديمة (getShowcaseProducts). موش الكاتالوج الكلّ بلاش.
  const packPartners = new Set(banners.map((b) => b.supplier_id))
  const showcase = catalogue.filter((a) => packPartners.has(a.supplier_id))

  return (
    <>
      {/* تسريع LCP: صورة الواجهة تتحمّل مع الـCSS (كيما في التصميم) */}
      <link rel="preload" as="image" type="image/avif" fetchPriority="high" imageSrcSet={HERO_AVIF} imageSizes={HERO_SIZES} />
      {/* البحث (25/11/2026): بطاقة الشركة لجوجل وبينغ ومحرّكات الذكاء الاصطناعي — lib/seo.ts */}
      <script id="seo-organization" type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd(locale, t)) }} />
      {/* الرأس شفّاف فوق صورة الواجهة (التصميم)؛ بلا جلسة: الصفحة تتخبّى والحساب يجي في المتصفّح */}
      <PublicHeader locale={locale} t={t} overlay />
      <div className="ds">
        <main id="main">
          <HomeHero locale={locale} />
          <HomeProjects locale={locale} />
          {lbina.enabled && <HomeLbinaDs locale={locale} params={lbina.params} />}
          <HomePhasesDs locale={locale} />
          <HomeJourney locale={locale} />
          <HomeTeam locale={locale} />
          {modelSettings.partners_count > 0 && <HomePartnersDs locale={locale} t={t} partners={banners.slice(0, modelSettings.partners_count)} hasBanks={hasBanks} />}
          {showcase.length > 0 && <HomeOffers locale={locale} articles={showcase} categories={categories} stageOf={stageOf} ad={ad} />}
          <HomeCta locale={locale} />
        </main>
      </div>
    </>
  )
}
