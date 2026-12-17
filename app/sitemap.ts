import type { MetadataRoute } from 'next'
import { publicCardOpen, publicCatalogue, publicDirectory, publicMethods, publicModels, publicStories } from '@/lib/public-cache'
import { articleSlug } from '@/lib/choices'
import { partnerSlug } from '@/lib/partners'
import { articleReadyInFrench, partnerReadyInFrench } from '@/lib/french-text'
import { PUBLIC_PATHS, SEO_LOCALES, SITE_URL, languagesOf } from '@/lib/seo'

/**
 * /sitemap.xml (البحث، 25/11/2026): الصفحات العمومية بالعربي والفرنسي (hreflang)، وتفاصيلها: قصص النجاح المنشورة،
 * النماذج، طرق البناء، الشركاء، وقطع الكاتالوج. من نفس الحافظة متاع الواجهة (lib/public-cache.ts): ما يبان فيها كان
 * اللي يبان للعموم. يتعاود يتحسب كلّ ساعة.
 */
export const revalidate = 3600

type Entry = MetadataRoute.Sitemap[number]

/**
 * الشركاء والقطع بنفس الرابط اللي في الموقع (حروف صغيرة، frn-0018): كانو بالكبيرة، والصفحة canonical لروحها
 * بالرابط اللي تزار بيه — زوز روابط لنفس الصفحة.
 * french: false (04/12/2026، النصوص بالفرنسية) = النسخة الفرنسية مازالت تعرض نصّ الشريك بالعربي — هي noindex
 * (lib/french-text.ts frenchMeta)، فما تدخلش هنا، والعربية ما تدلّش عليها.
 */
const entries = (path: string, opts: { priority: number; changeFrequency: Entry['changeFrequency']; lastModified?: string | Date; french?: boolean }): Entry[] => {
  const french = opts.french ?? true
  const languages = french ? languagesOf(path) : { ar: `${SITE_URL}/ar${path}`, 'x-default': `${SITE_URL}/ar${path}` }
  return SEO_LOCALES.filter((locale) => french || locale !== 'fr').map((locale) => ({
    url: `${SITE_URL}/${locale}${path}`,
    lastModified: opts.lastModified ?? new Date(),
    changeFrequency: opts.changeFrequency,
    priority: opts.priority,
    alternates: { languages },
  }))
}

/** جزء ما جاوبش ما يطيّحش الخريطة الكلّ */
async function safe<T>(load: () => Promise<T[]>): Promise<T[]> {
  try {
    return await load()
  } catch {
    return []
  }
}

const PRIORITY: Record<string, number> = { '': 1, '/commencer': 0.9, '/modeles': 0.8, '/realisations': 0.8, '/architectes': 0.7, '/choix': 0.7, '/partenaires': 0.7 }

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [stories, models, methods, partners, articles, cardOpen] = await Promise.all([
    safe(() => publicStories(500)),
    safe(() => publicModels()),
    safe(() => publicMethods()),
    safe(() => publicDirectory(undefined, undefined, undefined)),
    safe(() => publicCatalogue(undefined, undefined)),
    // Saif 17/12/2026: «بطاقة اللّبنة» مخبّية حتّى يكثرو الشركاء — ما تدخلش للخريطة (زرّ في /admin/cartes)
    publicCardOpen().catch(() => false),
  ])

  return [
    ...PUBLIC_PATHS.filter((path) => cardOpen || path !== '/carte-labina').flatMap((path) => entries(path, { priority: PRIORITY[path] ?? 0.5, changeFrequency: path === '' ? 'daily' : 'weekly' })),
    ...entries('/projets', { priority: 0.8, changeFrequency: 'monthly' }),
    ...stories.flatMap((s) => {
      const story = s as { slug: string; published_at?: string | null }
      return entries(`/realisations/${story.slug}`, { priority: 0.7, changeFrequency: 'monthly', lastModified: story.published_at ?? undefined })
    }),
    ...models.flatMap((m) => entries(`/modeles/${(m as { slug: string }).slug}`, { priority: 0.6, changeFrequency: 'monthly' })),
    ...methods.flatMap((m) => entries(`/methodes/${(m as { code: string }).code}`, { priority: 0.5, changeFrequency: 'monthly' })),
    ...partners.flatMap((p) => entries(`/partenaires/${partnerSlug(p.ref)}`, { priority: 0.5, changeFrequency: 'weekly', french: partnerReadyInFrench(p) })),
    ...articles.flatMap((a) => entries(`/choix/${articleSlug(a.ref)}`, { priority: 0.4, changeFrequency: 'weekly', french: articleReadyInFrench(a) })),
  ]
}
