import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'
import ArchitectsView from './architectes-view'

// تتحضّر مرّة وتتخبّى لكلّ زائر، وتتجدّد كي الإدارة تبدّل (revalidatePublic) ولّا بعد 5 دقايق على أقصى تقدير
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/architectes', t), title: t.archi.title }
}

/** بلا فرز، كيف الزائر (بالفرز: ./filtre/page.tsx) */
export default async function ArchitectsPage({ params }: { params: Promise<{ locale: string }> }) {
  return <ArchitectsView locale={toLocale((await params).locale)} sp={{}} />
}
