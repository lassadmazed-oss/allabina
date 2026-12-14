import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import MaisonEco from '@/components/maison-eco/ui/MaisonEco'
import { TEXTS } from '@/components/maison-eco/ui/texts'
import { isLocale } from '@/lib/i18n'
import { NOINDEX } from '@/lib/seo'

/**
 * «المنزل الاقتصادي السريع» / «Maison Éco Rapide» (owner, 13/12/2026): size → one of 12 ready designs → payment
 * plan → request. LINK-ONLY: noindex, not in app/sitemap.ts, no link from the site, no site header/footer (the
 * section is not in lib/public-paths.ts). The page reads the address once (?size=&d=&plan=&pool=&step=) so a shared link
 * opens on the same choice; after that the client moves between steps without asking the server.
 */

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  const t = TEXTS[isLocale(locale) ? locale : 'ar']
  return { ...NOINDEX, title: { absolute: t.metaTitle }, description: t.metaDesc }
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
