import { getSession } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'
import PartnersView, { type PartnersQuery } from '../partenaires-view'

/**
 * «/partenaires» بالفرز (metier · zone · q · p): الـmiddleware يبعث الطلب لهنا والعنوان في المتصفّح ما يتبدّلش (04/12/2026،
 * «سرعة الصفحات العمومية»، المرحلة 2). تترسم في كلّ طلب، بالجلسة، كيف قبل. البحث يعرفها كـ«/partenaires».
 */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/partenaires', t), title: t.partners.title }
}

export default async function PartnersFiltered({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<PartnersQuery> }) {
  const [{ locale }, sp, session] = await Promise.all([params, searchParams, getSession()])
  return <PartnersView locale={toLocale(locale)} sp={sp} session={session} />
}
