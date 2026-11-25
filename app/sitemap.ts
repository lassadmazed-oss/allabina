import type { MetadataRoute } from 'next'
import { publicCatalogue, publicDirectory, publicMethods, publicModels, publicStories } from '@/lib/public-cache'
import { PUBLIC_PATHS, SEO_LOCALES, SITE_URL, languagesOf } from '@/lib/seo'

/**
 * /sitemap.xml (البحث، 25/11/2026): الصفحات العمومية بالعربي والفرنسي (hreflang)، وتفاصيلها: قصص النجاح المنشورة،
 * النماذج، طرق البناء، الشركاء، وقطع الكاتالوج. من نفس الحافظة متاع الواجهة (lib/public-cache.ts): ما يبان فيها كان
 * اللي يبان للعموم. يتعاود يتحسب كلّ ساعة.
 */
export const revalidate = 3600

type Entry = MetadataRoute.Sitemap[number]

const entries = (path: string, opts: { priority: number; changeFrequency: Entry['changeFrequency']; lastModified?: string | Date }): Entry[] =>
  SEO_LOCALES.map((locale) => ({
    url: `${SITE_URL}/${locale}${path}`,
    lastModified: opts.lastModified ?? new Date(),
    changeFrequency: opts.changeFrequency,
    priority: opts.priority,
    alternates: { languages: languagesOf(path) },
  }))

/** جزء ما جاوبش ما يطيّحش الخريطة الكلّ */
async function safe<T>(load: () => Promise<T[]>): Promise<T[]> {
  try {
    return await load()
  } catch {
    return []
  }
}

const PRIORITY: Record<string, number> = { '': 1, '/simulateur': 0.9, '/commencer': 0.9, '/modeles': 0.8, '/realisations': 0.8, '/architectes': 0.7, '/choix': 0.7, '/partenaires': 0.7 }

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [stories, models, methods, partners, articles] = await Promise.all([
    safe(() => publicStories(500)),
    safe(() => publicModels()),
    safe(() => publicMethods()),
    safe(() => publicDirectory(undefined, undefined, undefined)),
    safe(() => publicCatalogue(undefined, undefined)),
  ])

  return [
    ...PUBLIC_PATHS.flatMap((path) => entries(path, { priority: PRIORITY[path] ?? 0.5, changeFrequency: path === '' ? 'daily' : 'weekly' })),
    ...stories.flatMap((s) => {
      const story = s as { slug: string; published_at?: string | null }
      return entries(`/realisations/${story.slug}`, { priority: 0.7, changeFrequency: 'monthly', lastModified: story.published_at ?? undefined })
    }),
    ...models.flatMap((m) => entries(`/modeles/${(m as { slug: string }).slug}`, { priority: 0.6, changeFrequency: 'monthly' })),
    ...methods.flatMap((m) => entries(`/methodes/${(m as { code: string }).code}`, { priority: 0.5, changeFrequency: 'monthly' })),
    ...partners.flatMap((p) => entries(`/partenaires/${(p as { ref: string }).ref}`, { priority: 0.5, changeFrequency: 'weekly' })),
    ...articles.flatMap((a) => entries(`/choix/${(a as { ref: string }).ref}`, { priority: 0.4, changeFrequency: 'weekly' })),
  ]
}
