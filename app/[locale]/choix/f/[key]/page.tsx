import { notFound } from 'next/navigation'
import { CATALOGUE_SORTS } from '@/lib/catalogue'
import { filterKey, readFilterKey } from '@/lib/filter-key'
import { getDict, toLocale } from '@/lib/i18n'
import { partnerSlug } from '@/lib/partners'
import { publicCatalogue, publicChoiceCategories } from '@/lib/public-cache'
import { pageSeo } from '@/lib/seo'
import ChoicesView, { type ChoicesQuery } from '../../choix-view'

/**
 * الكاتالوج بالفرز للزائر، مخبّي (السرعة، 06/12/2026): «/choix?categorie=peinture» ← «/choix/f/categorie.peinture»
 * (الـmiddleware، lib/filter-key.ts) والعنوان في المتصفّح ما يتبدّلش. كلّ فرز يتحضّر مرّة ويتخبّى لكلّ زائر.
 */
export const revalidate = 300

/** الفروز اللي عندها رابط (الأصناف، الشركات، الترتيب، الصفحة 2) تتحضّر في البناء؛ الأخرى أوّل مرّة تتطلب */
export async function generateStaticParams() {
  const [categories, catalogue] = await Promise.all([publicChoiceCategories(), publicCatalogue(undefined, undefined)])
  const partners = [...new Set(catalogue.map((a) => partnerSlug(a.partner_ref)))]
  return [
    ...categories.map((x) => new URLSearchParams({ categorie: x.code })),
    ...partners.map((partenaire) => new URLSearchParams({ partenaire })),
    ...CATALOGUE_SORTS.filter((tri) => tri !== 'recommande').map((tri) => new URLSearchParams({ tri })),
    new URLSearchParams({ p: '2' }),
  ]
    .map((q) => filterKey('choix', q))
    .filter((key): key is string => !!key)
    .map((key) => ({ key }))
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/choix', t), title: t.choices.title }
}

export default async function FilteredChoices({ params }: { params: Promise<{ locale: string; key: string }> }) {
  const { locale, key } = await params
  const sp = readFilterKey('choix', key)
  if (!sp) notFound()
  return <ChoicesView locale={toLocale(locale)} sp={sp as ChoicesQuery} personal={false} />
}
