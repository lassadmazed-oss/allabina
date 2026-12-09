import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'
import FamiliesView from './families-view'

// تتحضّر مرّة وتتخبّى لكلّ زائر، وتتجدّد كي الإدارة تبدّل (revalidatePublic) ولّا بعد 5 دقايق على أقصى تقدير
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/partenaires', t), title: t.partners.title }
}

/**
 * بلا فرز: «شركاؤنا» بالعائلات (صاحب المشروع 09/12/2026، ./families-view.tsx). الدليل بالفرز والخريطة كيف قبل في
 * ./filtre/page.tsx و./f/[key]/page.tsx (./partenaires-view.tsx)، يتحلّ بزرّ «فرز» ولّا بأيّ رابط فيه فرز.
 */
export default async function PartnersPage({ params }: { params: Promise<{ locale: string }> }) {
  return <FamiliesView locale={toLocale((await params).locale)} />
}
