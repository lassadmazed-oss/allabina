import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'
import PacksView from './packs-view'

// تتحضّر مرّة وتتخبّى لكلّ زائر، وتتجدّد كي الإدارة تبدّل (revalidatePublic) ولّا بعد 5 دقايق على أقصى تقدير
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/packs', t), title: t.partners.packsTitle }
}

/** باكات المزوّدين (الجمهور الآخر: ./m/[audience]/page.tsx) */
export default async function PacksPage({ params }: { params: Promise<{ locale: string }> }) {
  return <PacksView locale={toLocale((await params).locale)} audience="catalogue" />
}
