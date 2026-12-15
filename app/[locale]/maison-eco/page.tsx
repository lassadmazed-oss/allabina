import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import MaisonEco from '@/components/maison-eco/ui/MaisonEco'
import { TEXTS } from '@/components/maison-eco/ui/texts'
import { getDict, isLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'

/**
 * «المنزل الاقتصادي السريع» / «Maison Éco Rapide» (owner, 13/12/2026): size → one of 12 ready designs → payment
 * plan → request. PUBLIC since 15/12/2026 (Saif: «publish it, add it to the landing page», once the request reached
 * the team): indexed, in the sitemap (lib/seo PUBLIC_PATHS), linked from the home page (HomeMaisonEco). It keeps its
 * own full-screen layout: no site header/footer (the section is not in lib/public-paths.ts). The page reads the address once (?size=&d=&plan=&pool=&step=) so a shared link
 * opens on the same choice; after that the client moves between steps without asking the server.
 */

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: raw } = await params
  const locale = isLocale(raw) ? raw : 'ar'
  const t = TEXTS[locale]
  return { ...pageSeo(locale, '/maison-eco', getDict(locale)), title: { absolute: t.metaTitle }, description: t.metaDesc }
}

export default async function MaisonEcoPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const query = await searchParams
  const initial = new URLSearchParams()
  for (const key of ['size', 'd', 'plan', 'pool', 'step', 'ref']) {
    const v = query[key]
    if (typeof v === 'string' && v) initial.set(key, v.slice(0, 40))
  }
  return <MaisonEco locale={locale} initial={initial.toString()} />
}
