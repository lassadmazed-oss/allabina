import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'
import ChoicesView from './choix-view'

/**
 * كاتالوج الاختيارات للزائر، مخبّي (السرعة، 06/12/2026): يتحضّر مرّة ويتبعث جاهز لكلّ زائر بلا سلّة. صاحب الحساب
 * والسلّة والمشروع المحمول: ./filtre (الـmiddleware). الفروز: ./f/[key]. شوف ./choix-view.tsx.
 */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/choix', t), title: t.choices.title }
}

export default async function ChoicesPage({ params }: { params: Promise<{ locale: string }> }) {
  return <ChoicesView locale={toLocale((await params).locale)} sp={{}} personal={false} />
}
