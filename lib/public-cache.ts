import 'server-only'
import { cache } from 'react'
import { unstable_cache } from 'next/cache'
import { PUBLIC_TAG } from '@/lib/revalidate'
import { getShownAds, getShowcaseProducts } from '@/lib/ad-queries'
import type { PartnerMeta } from '@/lib/catalogue'
import { getCatalogue, getChoiceCategories, getPartnerMeta } from '@/lib/choice-queries'
import { getConstructionMethods } from '@/lib/construction-queries'
import { getDesignCounts, getPublishedModels } from '@/lib/model-queries'
import { getBanners, getDirectory } from '@/lib/partner-queries'
import { getGovernorates } from '@/lib/queries'
import { getPublishedStories } from '@/lib/site-queries'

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

const kept = <A extends unknown[], R>(key: string, read: (...args: A) => Promise<R>) =>
  // React cache فوقها: نفس القراءة مرّتين في نفس الصفحة = مرّة وحدة
  cache(unstable_cache(read, ['public', key], KEEP))

export const publicGovernorates = kept('governorates', () => getGovernorates())
export const publicModels = kept('models', () => getPublishedModels())
export const publicStories = kept('stories', (limit: number) => getPublishedStories(limit))
export const publicMethods = kept('methods', () => getConstructionMethods(true))
export const publicBanners = kept('banners', () => getBanners())
export const publicAds = kept('ads', () => getShownAds())
export const publicShowcaseProducts = kept('showcase-products', () => getShowcaseProducts())
export const publicChoiceCategories = kept('choice-categories', () => getChoiceCategories(true))
export const publicCatalogue = kept('catalogue', (category: string | undefined, supplierId: string | undefined) => getCatalogue({ category, supplierId }))
export const publicDirectory = kept('directory', (trade: string | undefined, governorate: string | undefined, specialty: string | undefined) =>
  getDirectory({ trade, governorate, specialty }),
)

// الخريطة (Map) ما تتحفظش كيما هي: تتحفظ قائمة، وترجع خريطة
const metaRows = kept('partner-meta', async (ids: string[]) => [...(await getPartnerMeta(ids)).entries()])
export async function publicPartnerMeta(ids: readonly string[]): Promise<Map<string, PartnerMeta>> {
  return new Map(await metaRows([...ids].sort()))
}

const designRows = kept('design-counts', async (ids: string[]) => [...(await getDesignCounts(ids)).entries()])
export async function publicDesignCounts(ids: readonly string[]): Promise<Map<string, { count: number; cover: string | null }>> {
  return new Map(await designRows([...ids].sort()))
}
