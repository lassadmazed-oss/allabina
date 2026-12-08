import type { Metadata } from 'next'
import { HomeCta, HomeOffers } from '@/components/ds/home/HomeBottom'
import HomeShuraka, { type ShurakaCard, type WallChip } from '@/components/ds/home/HomeShuraka'
import { HERO_AVIF, HERO_SIZES, HomeHero, HomeProjects } from '@/components/ds/home/HomeTop'
import HomeLbinaDs, { HomeLbinaPromo } from '@/components/ds/home/HomeLbinaDs'
import { HomeJourney, HomeTeam } from '@/components/ds/home/HomeMiddle'
import PublicHeader from '@/components/PublicHeader'
import { homePartnersLimit, pickHomePartners, pickWallPartners } from '@/lib/ds/home-partners'
import { partnerIn } from '@/lib/french-text'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { publicAds, publicBanners, publicCatalogue, publicChoiceCategories, publicDirectory, publicGovernorates, publicLbina, publicModelSettings } from '@/lib/public-cache'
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
 * الواجهة والشريطين ← «شركاؤنا» (القسم الثاني، أمر صاحب المشروع 07/12/2026: عوّض شريط «شركاء اللَّبنة» اللي كان تحت) ←
 * «تحبّ تبني، تكمّل ولا تجدّد؟» ← «لبنة بلبنة» (زوز أقسام) ← «مراحل الأشغال» ← «من فكرتك… إلى دارك» ← «مع شكون تتعامل؟» ←
 * «واجهة الشركاء» ← «عندك مشروع؟».
 *
 * المربوط بالقاعدة: أرقام «لبنة بلبنة» (إعداد الإدارة، والقسمين يتخبّاو كي البرنامج مسكّر)، «شركاؤنا» (الدليل كيما
 * /partenaires، بلا شركات «مثال»، lib/ds/home-partners.ts؛ العدد من الإدارة: 0 = بلا قسم، وأكثر شيء 8)، القطع (الكاتالوج المنشور متاع الشركاء اللي باكهم فيه الواجهة) ومرحلة كلّ صنف، والإعلان. الباقي نصوص التصميم بالعربي
 * وبالفرنسي. الأقسام القديمة اللي ما فماش منها في التصميم (قصص النجاح، النماذج، المعماريين، طرق البناء…) عندها صفحاتها.
 */
export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const [banners, modelSettings, lbina, catalogue, categories, ads, directory, governorates] = await Promise.all([
    publicBanners(),
    publicModelSettings(),
    publicLbina(),
    publicCatalogue(undefined, undefined),
    publicChoiceCategories(),
    publicAds(),
    // «شركاؤنا»: نفس الدليل المخبّي متاع /partenaires (ما يزيدش طلب للقاعدة كي /partenaires يكون تحضّر)
    publicDirectory(undefined, undefined, undefined),
    publicGovernorates(),
  ])
  // مرحلة كلّ صنف في البرنامج («المرحلة 19» فوق القطعة): أوّل مرحلة تربط الصنف في إعداد «لبنة بلبنة»
  const stageOf = new Map<string, number>()
  if (lbina.enabled) for (const stage of lbina.params.stages) for (const cat of stage.cats) if (!stageOf.has(cat)) stageOf.set(cat, stage.id)
  const ad = ads.find((x) => x.space_code === 'vitrine') ?? null
  // «واجهة الشركاء» = قطع الشركاء اللي باكهم فيه البانيير برك (وعد الباك: «قطعك تدور بصورها في واجهة الشركاء في
  // الصفحة الأولى» — ar.partners.bBanner)، كيما الواجهة القديمة (getShowcaseProducts). موش الكاتالوج الكلّ بلاش.
  const packPartners = new Set(banners.map((b) => b.supplier_id))
  const showcase = catalogue.filter((a) => packPartners.has(a.supplier_id))
  // «شركاؤنا»: الغلاف = تصويرة الشريك، ولّا أوّل قطعة بتصويرتها في كتالوجو (كيما /partenaires)
  const pieceCover = new Map<string, string>()
  for (const a of catalogue) if (a.cover && !pieceCover.has(a.supplier_id)) pieceCover.set(a.supplier_id, a.cover)
  const coverOf = (x: { supplier_id: string; cover: string | null }) => {
    const id = x.cover ?? pieceCover.get(x.supplier_id)
    return id ? `/api/files/partner/${id}` : null
  }
  const shuraka: ShurakaCard[] = pickHomePartners(directory, coverOf, homePartnersLimit(modelSettings.partners_count)).map((x) => {
    const place = governorates.find((g) => g.code === x.governorate_code)
    return {
      id: x.supplier_id,
      ref: x.ref,
      name: partnerIn(locale, x).company_name,
      trade: x.trade,
      city: place ? nameOf(locale, place) : '',
      photo: x.photo,
      logo: x.logo_media_id ? `/api/files/partner/${x.logo_media_id}` : null,
      featured: x.featured,
    }
  })
  // جدار الشعارات تحت البطاقات (08/12/2026): كلّ شريك منشور، نفس الدليل، بلا «مثال»
  const wall: WallChip[] = pickWallPartners(directory).map((x) => ({
    id: x.supplier_id,
    ref: x.ref,
    name: partnerIn(locale, x).company_name,
    trade: x.trade,
    logo: x.logo_media_id ? `/api/files/partner/${x.logo_media_id}` : null,
    featured: x.featured,
  }))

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
          {modelSettings.partners_count > 0 && <HomeShuraka locale={locale} t={t} cards={shuraka} wall={wall} />}
          {/* صاحب المشروع 08/12/2026 («flip these places»): كارطة «برنامج لبنة بلبنة» بعد «شركاؤنا»، و«دارك تتبنى مرحلة بمرحلة» بعد «مشاريعكم» */}
          {lbina.enabled && <HomeLbinaPromo locale={locale} params={lbina.params} />}
          {/* صاحب المشروع 08/12/2026: «من فكرتك… إلى دارك» تحت كارطة «لبنة بلبنة» طول */}
          <HomeJourney locale={locale} />
          {showcase.length > 0 && <HomeOffers locale={locale} articles={showcase} categories={categories} stageOf={stageOf} ad={ad} />}
          {/* صاحب المشروع 08/12/2026 («get them back but put them in the bottom»): الثلاثة رجعو في آخر الصفحة */}
          <HomeProjects locale={locale} />
          {lbina.enabled && <HomeLbinaDs locale={locale} params={lbina.params} />}
          <HomeTeam locale={locale} />
          {/* «مراحل الأشغال» تنحّات من الصفحة الأولى (صاحب المشروع 08/12/2026: «remove this section») */}
          <HomeCta locale={locale} />
        </main>
      </div>
    </>
  )
}
