import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'
import StartView from './commencer-view'

// تتحضّر مرّة وتتخبّى لكلّ زائر، وتتجدّد كي الإدارة تبدّل (revalidatePublic) ولّا بعد 5 دقايق على أقصى تقدير
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/commencer', t), title: t.journey.title }
}

/** بلا فرز، كيف الزائر (بالفرز: ./filtre/page.tsx) */
export default async function StartPage({ params }: { params: Promise<{ locale: string }> }) {
  return <StartView locale={toLocale((await params).locale)} sp={{}} />
}
