import 'server-only'
import { getHouseRef } from '@/lib/house-queries'
import { cache } from 'react'
import { unstable_cache } from 'next/cache'
import { readLimits } from '@/lib/pack-limits'
import { PUBLIC_TAG } from '@/lib/revalidate'
import { getAdSpaces, getShownAds, getShowcaseProducts } from '@/lib/ad-queries'
import type { PartnerMeta } from '@/lib/catalogue'
import { getCatalogue, getCatalogueArticle, getCatalogueCounts, getChoiceCategories, getPartnerMeta } from '@/lib/choice-queries'
import { getConstructionMethods, getMethodDetail } from '@/lib/construction-queries'
import { getDesignCounts, getModelSettings, getPublishedModel, getPublishedModels, getPublishedModelsOf } from '@/lib/model-queries'
import { getBanners, getBranchZones, getDirectory, getGalleryHeads, getLaunchOffer, getPackSettings, getPacks, getTrialOffer, getVisibleByIds, getVisiblePartner } from '@/lib/partner-queries'
import { getLots } from '@/lib/estimates'
import { getGovernorates } from '@/lib/queries'
import { getSimulatorConfig } from '@/lib/simulator-data'
import { normalizeParams } from '@/lib/hasiba'
import { HASIBA_FALLBACK, loadDirectory, loadHasiba, loadPriceWatch } from '@/lib/hasiba-data'
import { LBINA_FALLBACK, loadLbina } from '@/lib/lbina-data'
import { loadCardOffers, loadCardOpen } from '@/lib/carte-queries'
import { getPublishedStories, getPublishedStory, getStoriesByMethod, getStoryMedia } from '@/lib/site-queries'

/**
 * معطيات الواجهة العمومية، محفوظة عند Vercel (السرعة، 25/11/2026: «البلاتفورم ثقيلة»).
 *
 * القراءة من القاعدة سريعة، أمّا الصفحة العمومية كانت تعمل أربع ولّا خمس رحلات وحدة ورا وحدة (الشركاء ثمّ
 * تصاويرهم، الإعلانات ثمّ منتوجاتها…)، وكلّ رحلة من خادم Vercel تاخو وقت. نفس المعطيات للزوّار الكلّ (موش متاع
 * شخص): تتحفظ، وتتقرا من الحافظة في رحلة وحدة.
 *
 * متى تتجدّد: كي يبدّل أيّ واحد حاجة من أيّ فضاء — كلّ عملية تنادي revalidatePath، وrevalidatePath متاعنا
 * (lib/revalidate.ts) يفرّغ الحافظة هذي معاها. وزيد، مهما صار، ما تقعدش أكثر من خمس دقايق (الإعلان اللي تنتهي
 * مدّتو، الباك اللي يوفى…).
 *
 * الإدارة وفضاءات الشريك والحريف ما تقراش من هنا: تقرا من القاعدة مباشرة، ديما آخر حالة.
 */

export { PUBLIC_TAG }
const KEEP = { tags: [PUBLIC_TAG], revalidate: 300 }

/**
 * النشرة في المفتاح (أوديت 05/12/2026 العشية): حافظة Vercel تقعد من نشرة لنشرة، والنشرة الجديدة كانت تقرا اللي
 * حفظتو القديمة بشكلها القديم — الحاسبة طاحت 500 دقيقة النشر («gres60Min»)، وجربة تحسبت كيف صفاقس 5 دقايق.
 * كلّ نشرة تقرا وتحفظ متاعها برك. التفريغ (revalidatePublic) يمشي بالـtag، يعني يفرّغ النشرات الكلّ كيف قبل.
 */
export const KEEP_BUILD = process.env.VERCEL_DEPLOYMENT_ID || 'local'
export const keepKey = (key: string): string[] => ['public', KEEP_BUILD, key]

const kept = <A extends unknown[], R>(key: string, read: (...args: A) => Promise<R>) =>
  // React cache فوقها: نفس القراءة مرّتين في نفس الصفحة = مرّة وحدة
  cache(unstable_cache(read, keepKey(key), KEEP))

export const publicGovernorates = kept('governorates', () => getGovernorates())
export const publicSimulatorConfig = kept('simulator-config', () => getSimulatorConfig())
// «الحاسبة الذكية»، مرصد الأسعار ودليل الشركات (05/12/2026): أرقام الحاسبة، سطور /prix الظاهرة، والشركات اللي في الدليل
/**
 * قراءة فشلت (القاعدة ما جاوبتش) ما تتحفظش (أوديت 05/12/2026): داخل الحافظة ترمي — ما يتكتب شيء، والنسخة اللي قبلها
 * تقعد كان موجودة — وبرّا يرجع البديل للطلب هذا برك، والطلب الجاي يعاود يقرا. قبل، الفشل يتحفظ خمس دقايق: حاسبة
 * مسكّرة، مرصد أسوام ودليل فارغين.
 */
const keptOr = <R>(key: string, load: () => Promise<R>, fallback: () => R) => {
  const stored = unstable_cache(load, keepKey(key), KEEP)
  return cache(async (): Promise<R> => {
    try {
      return await stored()
    } catch {
      return fallback()
    }
  })
}

const keptHasiba = keptOr('hasiba', () => loadHasiba(), () => HASIBA_FALLBACK)
/**
 * الأرقام تتكمّل بعد الحافظة زادة (23/12/2026): نسخة محفوظة من قبل خانة جديدة (السمال الفيلانت) كانت توصل بلا رقمها،
 * والهيكل يتحسب 0 د.ت بالسكات. الناقص ياخذ قيمة الملفّ.
 */
export const publicHasiba = cache(async () => {
  const config = await keptHasiba()
  return { ...config, params: normalizeParams(config.params) }
})
export const publicPriceWatch = keptOr('price-watch', () => loadPriceWatch(false), () => [])
export const publicDirectoryEntries = keptOr('annuaire', () => loadDirectory(), () => [])
// برنامج «لبنة بلبنة» (05/12/2026): العشرين مرحلة وأرقامها — /brique-par-brique
export const publicLbina = keptOr('lbina', () => loadLbina(), () => LBINA_FALLBACK)
// «بطاقة اللّبنة» (11/12/2026): تخفيض كلّ شريك لحاملي البطاقة — /carte-labina
export const publicCardOffers = keptOr('card-offers', () => loadCardOffers(), () => [])
// Saif 17/12/2026: البطاقة مخبّية على الزوّار حتّى يكثرو الشركاء — زرّ في /admin/cartes (الفشل = مخبّية)
export const publicCardOpen = keptOr('card-open', () => loadCardOpen(), () => false)
// «شنوّة داخل في نصف جاهز» تحت نتيجة الدار (التقرير الخارجي، 28/11/2026): اللوطات المفتوحة ومرحلتها، كيما في /admin/lots
export const publicStageLots = kept('stage-lots', async () =>
  (await getLots()).filter((l) => l.is_active).map((l) => ({ code: l.code, name_ar: l.name_ar, name_fr: l.name_fr, stage_part: l.stage_part }))
)
export const publicModels = kept('models', () => getPublishedModels())
export const publicModelSettings = kept('model-settings', () => getModelSettings())
export const publicStories = kept('stories', (limit: number) => getPublishedStories(limit))
export const publicMethods = kept('methods', () => getConstructionMethods(true))
export const publicBanners = kept('banners', () => getBanners())
export const publicAds = kept('ads', () => getShownAds())
export const publicShowcaseProducts = kept('showcase-products', () => getShowcaseProducts())
export const publicChoiceCategories = kept('choice-categories', () => getChoiceCategories(true))
export const publicCatalogue = kept('catalogue', (category: string | undefined, supplierId: string | undefined) => getCatalogue({ category, supplierId }))
const keptDirectory = kept('directory', (trade: string | undefined, governorate: string | undefined, specialty: string | undefined) =>
  getDirectory({ trade, governorate, specialty }),
)
/**
 * A pack's unlimited limit is Infinity in memory and NULL in the cache's JSON (owner 10/12/2026, lib/pack-limits.ts):
 * the three cached reads that carry limits read them again on the way out.
 */
export const publicDirectory = cache(async (trade: string | undefined, governorate: string | undefined, specialty: string | undefined) =>
  (await keptDirectory(trade, governorate, specialty)).map(readLimits),
)

/**
 * فمّا بنك شريك ظاهر في الدليل؟ (أوديت 06/12/2026): الموقع كان يوعد بـ«البنوك الشريكة» في الرئيسية و«لبنة بلبنة»
 * و/financement وحتّى بنك ما فمّا. الكلام على البنوك يبان كي يمضي أوّل بنك، وحدو — بلا ما حدّ يبدّل شيء.
 */
export async function publicHasBanks(): Promise<boolean> {
  return (await publicDirectory('banque', undefined, undefined)).length > 0
}

// الخريطة (Map) ما تتحفظش كيما هي: تتحفظ قائمة، وترجع خريطة
const metaRows = kept('partner-meta', async (ids: string[]) => [...(await getPartnerMeta(ids)).entries()])
export async function publicPartnerMeta(ids: readonly string[]): Promise<Map<string, PartnerMeta>> {
  return new Map(await metaRows([...ids].sort()))
}

// ولايات الفروع (04/12/2026): نفس الحفظ، والفروع تتبدّل بـ revalidatePublic
const branchZoneRows = kept('branch-zones', async (ids: string[]) => [...(await getBranchZones(ids)).entries()])
export async function publicBranchZones(ids: readonly string[]): Promise<Map<string, string[]>> {
  return new Map(await branchZoneRows([...ids].sort()))
}

// «شركاء اللّبنة» (05/12/2026): عدد قطع الكاتالوج لكلّ شركة — نفس الحفظ
const catalogueCountRows = kept('catalogue-counts', async (ids: string[]) => [...(await getCatalogueCounts(ids)).entries()])
export async function publicCatalogueCounts(ids: readonly string[]): Promise<Map<string, number>> {
  return new Map(await catalogueCountRows([...ids].sort()))
}

const designRows = kept('design-counts', async (ids: string[]) => [...(await getDesignCounts(ids)).entries()])
export async function publicDesignCounts(ids: readonly string[]): Promise<Map<string, { count: number; cover: string | null }>> {
  return new Map(await designRows([...ids].sort()))
}

// «من خدمة شركائنا» في /partenaires (09/12/2026): أوّل زوز صور لكلّ شريك — نفس الحفظ
const galleryRows = kept('gallery-heads', async (ids: string[]) => [...(await getGalleryHeads(ids)).entries()])
export async function publicGalleryHeads(ids: readonly string[]): Promise<Map<string, string[]>> {
  return new Map(await galleryRows([...ids].sort()))
}

// صفحات التفصيل العمومية (الدفعة الرابعة، 25/11/2026): طريقة، نموذج، شريك، قصّة، قطعة — كانت 300 حتّى 560 ms على
// الموقع، وبعضها يقرا نفس الحاجة مرّتين (العنوان والصفحة). React cache فوق: العنوان والصفحة في نفس الطلب = قراءة وحدة.
export const publicMethodDetail = kept('method-detail', (code: string) => getMethodDetail(code))
export const publicStoriesByMethod = kept('stories-by-method', (code: string) => getStoriesByMethod(code))
export const publicModel = kept('model', (slug: string) => getPublishedModel(slug))
export const publicModelsOf = kept('models-of', (architectId: string) => getPublishedModelsOf(architectId))
const keptPartner = kept('partner', (ref: string) => getVisiblePartner(ref))
export const publicPartner = cache(async (ref: string) => {
  const row = await keptPartner(ref)
  return row ? readLimits(row) : null
})
// «اللَّبنة» متاع الإدارة (22/12/2026): بلا صفحة شركة
export const publicHouseRef = kept('house-ref', () => getHouseRef())
export const publicStory = kept('story', (slug: string) => getPublishedStory(slug))
export const publicStoryMedia = kept('story-media', (projectId: string) => getStoryMedia(projectId))
export const publicArticle = kept('article', (ref: string) => getCatalogueArticle(ref))
export const publicAllChoiceCategories = kept('choice-categories-all', () => getChoiceCategories(false))

const visibleRows = kept('visible-by-ids', async (ids: string[]) => [...(await getVisibleByIds(ids)).entries()])
export async function publicVisibleByIds(ids: readonly string[]): Promise<Awaited<ReturnType<typeof getVisibleByIds>>> {
  return new Map(await visibleRows([...ids].sort()))
}
// عرض الإطلاق في صفحة pro (الصفحات المخبّية، المرحلة 2، 04/12/2026): الإدارة تبدّلو ← revalidatePublic
export const publicLaunchOffer = kept('launch-offer', () => getLaunchOffer())

/** المساحات الإعلانية وأثمانها (/publicite، المرحلة 2 من الصفحات المخبّية، 04/12/2026) */
export const publicAdSpaces = kept('ad-spaces', () => getAdSpaces())

/** الباكات وإعداداتها (/packs، المرحلة 2 من الصفحات المخبّية، 04/12/2026) */
const keptPacks = kept('packs', () => getPacks())
export const publicPacks = cache(async () => (await keptPacks()).map(readLimits))
export const publicPackSettings = kept('pack-settings', () => getPackSettings())
/** «التجربة 3 شهور ببلاش» (14/12/2026): /packs و/pro يعلنوها للمزوّدين */
export const publicTrialOffer = kept('trial-offer', () => getTrialOffer())
