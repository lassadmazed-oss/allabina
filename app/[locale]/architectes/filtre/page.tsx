import { getSession } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'
import ArchitectsView, { type ArchitectsQuery } from '../architectes-view'

/**
 * «/architectes» بالفرز (type · specialite · zone): الـmiddleware يبعث الطلب لهنا والعنوان في المتصفّح ما يتبدّلش (04/12/2026،
 * «سرعة الصفحات العمومية»، المرحلة 2). تترسم في كلّ طلب، بالجلسة، كيف قبل. البحث يعرفها كـ«/architectes».
 */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/architectes', t), title: t.archi.title }
}

export default async function ArchitectsFiltered({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<ArchitectsQuery> }) {
  const [{ locale }, sp, session] = await Promise.all([params, searchParams, getSession()])
  return <ArchitectsView locale={toLocale(locale)} sp={sp} session={session} />
}
