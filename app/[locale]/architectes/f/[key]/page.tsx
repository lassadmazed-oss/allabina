import { notFound } from 'next/navigation'
import { filterKey, readFilterKey } from '@/lib/filter-key'
import { SPECIALTIES } from '@/lib/partners'
import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'
import ArchitectsView, { type ArchitectsQuery } from '../../architectes-view'

/**
 * «/architectes» بالفرز، مخبّية (السرعة، 06/12/2026): الـmiddleware يبعث «?…» لهنا (lib/filter-key.ts) والعنوان في المتصفّح
 * ما يتبدّلش. كلّ فرز يتحضّر أوّل مرّة ويتخبّى لكلّ زائر، ويتجدّد كيف الصفحة بلا فرز (revalidatePublic ولّا 5 دقايق).
 * بلا جلسة: الرأس يجيب الحساب في المتصفّح. البحث يعرفها كـ«/architectes».
 */
export const revalidate = 300

/**
 * الفروز اللي عندها رابط في الموقع تتحضّر في البناء (والا next start يرسمها في كلّ طلب كي تجي من «?…»: الـmiddleware يبدّل
 * المسار لصفحة ما تحضّرتش، فما يعرفهاش مخبّية). الفروز الأخرى (بالنموذج) تتحضّر أوّل مرّة تتطلب.
 */
export function generateStaticParams() {
  return [new URLSearchParams({ type: 'interieur' }), ...SPECIALTIES.map((specialite) => new URLSearchParams({ specialite }))].map((q) => ({ key: filterKey('architectes', q) as string }))
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/architectes', t), title: t.archi.title }
}

export default async function Filtered({ params }: { params: Promise<{ locale: string; key: string }> }) {
  const { locale, key } = await params
  const sp = readFilterKey('architectes', key)
  if (!sp) notFound()
  return <ArchitectsView locale={toLocale(locale)} sp={sp as ArchitectsQuery} />
}
