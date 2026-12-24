import type { Metadata } from 'next'
import { HomeCta, HomeOffers } from '@/components/ds/home/HomeBottom'
import HomeCalc from '@/components/ds/home/HomeCalc'
import HomeFaq from '@/components/ds/home/HomeFaq'
import HomeHirafiyin from '@/components/ds/home/HomeHirafiyin'
import HomeCarte from '@/components/ds/home/HomeCarte'
import HomeMaisonEco from '@/components/ds/home/HomeMaisonEco'
import HomeNijah from '@/components/ds/home/HomeNijah'
import HomeShuraka, { type ShurakaCard, type ShurakaFamily, type ShurakaShot } from '@/components/ds/home/HomeShuraka'
import TaqsitBoard from '@/components/ds/home/TaqsitBoard'
import { HERO_AVIF, HERO_SIZES, HomeHero, HomeProjects } from '@/components/ds/home/HomeTop'
import HomeLbinaDs, { HomeLbinaPromo } from '@/components/ds/home/HomeLbinaDs'
import { HomeJourney, HomeTeam } from '@/components/ds/home/HomeMiddle'
import PublicHeader from '@/components/PublicHeader'
import { cardOfferSummary } from '@/lib/carte'
import { cardPartners } from '@/lib/carte-partners'
import { HOME_FAMILY_ROW, homePartnersLimit, pickHomeFamilies, pickHomeWork } from '@/lib/ds/home-partners'
import { homeStoriesLimit, pickHomeStories } from '@/lib/ds/home-stories'
import { partnerIn } from '@/lib/french-text'
import { ecoPricing } from '@/lib/maison-eco/live-pricing'
import { heroTaqsit, taqsitCards } from '@/lib/taqsit'
import { wilayaChoices } from '@/lib/hasiba'
import { calculatorMethods, pickMethod } from '@/lib/construction'
import { STAGES } from '@/lib/simulator'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import {
  publicAds,
  publicBanners,
  publicCardOpen,
  publicCatalogue,
  publicChoiceCategories,
  publicDesignCounts,
  publicDirectory,
  publicGalleryHeads,
  publicGovernorates,
  publicHasiba,
  publicLbina,
  publicMethods,
  publicModelSettings,
  publicStories,
  publicSimulatorConfig,
  publicStoryMedia,
} from '@/lib/public-cache'
import { organizationJsonLd, pageSeo } from '@/lib/seo'
import { familyOf } from '@/lib/shuraka'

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
  // «شركاؤنا» بالعائلات (صاحب المشروع 10/12/2026): نفس الصور متاع /partenaires (نفس القراءات المخبّية، فما تزيدش طلب كي
  // /partenaires يكون تحضّر). البطاقة: صورتو، ولّا تصميم منشور (المعماري)، ولّا قطعة من كتالوجو
  const show = modelSettings.partners_count > 0
  const [designs, galleries] = show
    ? await Promise.all([publicDesignCounts(directory.filter((x) => familyOf(x.trade) === 'architectes').map((x) => x.supplier_id)), publicGalleryHeads(directory.map((x) => x.supplier_id))])
    : [new Map<string, { count: number; cover: string | null }>(), new Map<string, string[]>()]
  const pieces = new Map<string, string[]>()
  for (const a of catalogue) if (a.cover) pieces.set(a.supplier_id, [...(pieces.get(a.supplier_id) ?? []), `/api/files/partner/${a.cover}`])
  type Row = (typeof directory)[number]
  const designOf = (x: Row) => {
    const id = designs.get(x.supplier_id)?.cover
    return id ? `/api/files/model/${id}` : null
  }
  const photoOf = (x: Row) => (x.cover ? `/api/files/partner/${x.cover}` : null) ?? designOf(x) ?? pieces.get(x.supplier_id)?.[0] ?? null
  // خدمتو الحقيقية برك (للشريط): التصميم، القطع، صورو (في حدود الباك، كيما صفحتو)، وتصويرتو
  const workOf = (x: Row) =>
    [
      designOf(x),
      ...(pieces.get(x.supplier_id) ?? []),
      ...(galleries.get(x.supplier_id) ?? []).slice(0, Math.max(0, x.max_photos ?? 0)).map((id) => `/api/files/partner/${id}`),
      x.cover ? `/api/files/partner/${x.cover}` : null,
    ].filter((src): src is string => !!src)
  const picked = pickHomeFamilies(directory, photoOf, Math.min(HOME_FAMILY_ROW, homePartnersLimit(modelSettings.partners_count)))
  const card = (x: Row & { photo: string | null }): ShurakaCard => {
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
      top: !!x.pinned_at,
    }
  }
  const families: ShurakaFamily[] = picked.map((f) => ({ key: f.family, count: f.count, total: f.total, cards: f.cards.map(card) }))
  const work: ShurakaShot[] = pickHomeWork(picked, workOf).map(({ row, src }) => ({ id: row.supplier_id, ref: row.ref, name: partnerIn(locale, row).company_name, trade: row.trade, src }))
  // «قصص النجاح» تحت «شركاؤنا» (10/12/2026): القصص المنشورة (نفس القراءة المخبّية متاع /realisations)، العدد من الإدارة، 6 على الأكثر
  const storyLimit = homeStoriesLimit(modelSettings.stories_count)
  const stories = storyLimit > 0 ? await publicStories(60) : []
  const storyMedia = new Map(await Promise.all(stories.slice(0, storyLimit).map(async (s) => [s.project_id, await publicStoryMedia(s.project_id)] as const)))
  const nijah = pickHomeStories(stories, (id) => storyMedia.get(id) ?? [], locale, storyLimit)
  // «بطاقة اللّبنة» (Saif 11/12/2026): قدّاش من شريك حقيقي يعطي تخفيض وأكبر تخفيض (نفس القراءات المخبّية).
  // Saif 17/12/2026: مخبّية حتّى يكثرو الشركاء (زرّ في /admin/cartes) — القسم ما يتعرضش
  const cardOpen = await publicCardOpen()
  const cardOffers = cardOpen ? cardOfferSummary(await cardPartners(locale)) : null
  // الحاسبة (Saif 17/12/2026): نفس إعدادات المحاكي؛ الحاسبة مسكّرة ولّا المحاكي موش منشور ← القسم ما يتعرضش.
  // سيف 18/12/2026: بالبناء التقليدي برك (calculatorMethods)، البلوك في «المنزل الاقتصادي السريع»
  const [hasiba, simConfig, methods] = await Promise.all([publicHasiba(), publicSimulatorConfig(), publicMethods()])
  const calcOn = hasiba.enabled && simConfig.settings.published
  const calcMethod = pickMethod(calculatorMethods(methods), '')
  // «ابني دارك بالتقسيط» (سيف 22/12/2026): أهمّ حاجة في المنصّة، بالعادي وبالبلوك. مسكّر من الإدارة = بلا قسم وبلا وعد
  const pricing = await ecoPricing()
  const taqsit = taqsitCards(pricing)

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
          <HomeHero locale={locale} taqsit={taqsit.length > 0 ? heroTaqsit(locale, pricing.facilite) : null} />
          {/* سيف 22/12/2026: «أكثر حاجة باش نركزوا عليها في البلاتفورم هي تبني بالتقسيط» — أوّل قسم تحت الصورة */}
          <TaqsitBoard locale={locale} cards={taqsit} facilite={pricing.facilite} />
          {/* Saif 17/12/2026: «فالوريزيو… الحاسبة» — قسم حي تحت الصورة الكبيرة طول */}
          {calcOn && (
            <HomeCalc
              locale={locale}
              params={hasiba.params}
              vat={simConfig.settings.vat_rate}
              taxMode={simConfig.settings.tax_mode === 'ttc' ? 'ttc' : 'ht'}
              method={calcMethod ? { code: calcMethod.code, name: nameOf(locale, calcMethod), discount: Number(calcMethod.discount_rate) || 0 } : null}
              places={wilayaChoices(governorates).map((g) => ({ code: g.code, name: nameOf(locale, g) }))}
              stageNames={Object.fromEntries(STAGES.map((st) => [st, t.sim.stages[st].name])) as Record<(typeof STAGES)[number], string>}
            />
          )}
          {/* «المنزل الاقتصادي السريع» (Saif 15/12/2026): تحت الصورة الكبيرة طول */}
          <HomeMaisonEco locale={locale} />
          {/* Saif 16/12/2026: كارطة «برنامج لبنة بلبنة» بعد «المنزل الاقتصادي السريع»، ومن بعدها «شركاؤنا» */}
          {lbina.enabled && <HomeLbinaPromo locale={locale} params={lbina.params} />}
          {show && families.length > 0 && <HomeShuraka locale={locale} t={t} families={families} work={work} />}
          {nijah.cards.length > 0 && <HomeNijah locale={locale} cards={nijah.cards} stats={nijah.stats} />}
          {/* Saif 11/12/2026: قسم «بطاقة اللّبنة» قريب من «شركاؤنا» (بعد «قصص النجاح» اللي تقعد تحتها طول)، و«اعرف أكثر» ← /carte-labina */}
          {cardOffers && <HomeCarte locale={locale} count={cardOffers.count} best={cardOffers.best} />}
          {/* «من فكرتك… إلى دارك» (كانت تحت كارطة «لبنة بلبنة» طول قبل 16/12) */}
          <HomeJourney locale={locale} />
          {showcase.length > 0 && <HomeOffers locale={locale} articles={showcase} categories={categories} stageOf={stageOf} ad={ad} />}
          {/* صاحب المشروع 08/12/2026 («get them back but put them in the bottom»): الثلاثة رجعو في آخر الصفحة */}
          <HomeProjects locale={locale} />
          {lbina.enabled && <HomeLbinaDs locale={locale} params={lbina.params} />}
          <HomeTeam locale={locale} />
          {/* «تخدم بيديك؟» (Saif 19/12/2026): its own section after the team, out of /pro and /packs, to /professionnels */}
          <HomeHirafiyin locale={locale} />
          {/* «مراحل الأشغال» تنحّات من الصفحة الأولى (صاحب المشروع 08/12/2026: «remove this section») */}
          {/* «الأسئلة المتكرّرة» (Saif 17/12/2026): ستّة أسئلة و«كلّ الأسئلة» */}
          <HomeFaq locale={locale} />
          <HomeCta locale={locale} />
        </main>
      </div>
    </>
  )
}
