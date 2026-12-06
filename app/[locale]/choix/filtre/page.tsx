import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'
import ChoicesView, { type ChoicesQuery } from '../choix-view'

/**
 * الكاتالوج الشخصي: صاحب الحساب، ولّا اللي عندو سلّة ولّا مشروع محمول، ولّا البحث بالكلام ولّا «?ok=…» بعد
 * «زيد لمشروعي». الـmiddleware يبعث «/choix?…» لهنا والعنوان في المتصفّح ما يتبدّلش. يترسم في كلّ طلب.
 */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/choix', t), title: t.choices.title }
}

export default async function PersonalChoices({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<ChoicesQuery> }) {
  const [{ locale }, sp] = await Promise.all([params, searchParams])
  return <ChoicesView locale={toLocale(locale)} sp={sp} personal />
}
