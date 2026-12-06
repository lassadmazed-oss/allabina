import { notFound } from 'next/navigation'
import { filterKey, readFilterKey } from '@/lib/filter-key'
import { TRADES } from '@/lib/partners'
import { PARTNER_GROUPS, groupOf } from '@/lib/shuraka'
import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'
import PartnersView, { type PartnersQuery } from '../../partenaires-view'

/**
 * «/partenaires» بالفرز، مخبّية (السرعة، 06/12/2026): الـmiddleware يبعث «?…» لهنا (lib/filter-key.ts) والعنوان في المتصفّح
 * ما يتبدّلش. كلّ فرز يتحضّر أوّل مرّة ويتخبّى لكلّ زائر، ويتجدّد كيف الصفحة بلا فرز (revalidatePublic ولّا 5 دقايق).
 * بلا جلسة: الرأس يجيب الحساب في المتصفّح. البحث يعرفها كـ«/partenaires».
 */
export const revalidate = 300

/**
 * الفروز اللي عندها رابط في الموقع تتحضّر في البناء (والا next start يرسمها في كلّ طلب كي تجي من «?…»: الـmiddleware يبدّل
 * المسار لصفحة ما تحضّرتش، فما يعرفهاش مخبّية). الفروز الأخرى (بالنموذج) تتحضّر أوّل مرّة تتطلب.
 */
export function generateStaticParams() {
  return [
    ...PARTNER_GROUPS.map((groupe) => new URLSearchParams({ groupe })),
    ...TRADES.map((metier) => new URLSearchParams({ metier })),
    ...TRADES.map((metier) => new URLSearchParams({ groupe: groupOf(metier), metier })),
    new URLSearchParams({ p: '2' }),
  ].map((q) => ({ key: filterKey('partenaires', q) as string }))
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/partenaires', t), title: t.partners.title }
}

export default async function Filtered({ params }: { params: Promise<{ locale: string; key: string }> }) {
  const { locale, key } = await params
  const sp = readFilterKey('partenaires', key)
  if (!sp) notFound()
  return <PartnersView locale={toLocale(locale)} sp={sp as PartnersQuery} />
}
