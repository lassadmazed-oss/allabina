import { notFound } from 'next/navigation'
import { filterKey, readFilterKey } from '@/lib/filter-key'
import { PLAN_WORK_KINDS } from '@/lib/work-kinds'
import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'
import StartView, { type StartQuery } from '../../commencer-view'

/**
 * «/commencer» بالفرز، مخبّية (السرعة، 06/12/2026): الـmiddleware يبعث «?…» لهنا (lib/filter-key.ts) والعنوان في المتصفّح
 * ما يتبدّلش. كلّ فرز يتحضّر أوّل مرّة ويتخبّى لكلّ زائر، ويتجدّد كيف الصفحة بلا فرز (revalidatePublic ولّا 5 دقايق).
 * بلا جلسة: الرأس يجيب الحساب في المتصفّح. البحث يعرفها كـ«/commencer».
 */
export const revalidate = 300

/**
 * الفروز اللي عندها رابط في الموقع تتحضّر في البناء (والا next start يرسمها في كلّ طلب كي تجي من «?…»: الـmiddleware يبدّل
 * المسار لصفحة ما تحضّرتش، فما يعرفهاش مخبّية). الفروز الأخرى (بالنموذج) تتحضّر أوّل مرّة تتطلب.
 */
export function generateStaticParams() {
  return PLAN_WORK_KINDS.map((type) => new URLSearchParams({ type })).map((q) => ({ key: filterKey('commencer', q) as string }))
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/commencer', t), title: t.journey.title }
}

export default async function Filtered({ params }: { params: Promise<{ locale: string; key: string }> }) {
  const { locale, key } = await params
  const sp = readFilterKey('commencer', key)
  if (!sp) notFound()
  return <StartView locale={toLocale(locale)} sp={sp as StartQuery} />
}
