import { getSession } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'
import StartView, { type StartQuery } from '../commencer-view'

/**
 * «/commencer» بالفرز (type · gov · ville · surface · etages · budget · plan · etape): الـmiddleware يبعث الطلب لهنا والعنوان في المتصفّح ما يتبدّلش (04/12/2026،
 * «سرعة الصفحات العمومية»، المرحلة 2). تترسم في كلّ طلب، بالجلسة، كيف قبل. البحث يعرفها كـ«/commencer».
 */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/commencer', t), title: t.journey.title }
}

export default async function StartFiltered({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<StartQuery> }) {
  const [{ locale }, sp, session] = await Promise.all([params, searchParams, getSession()])
  return <StartView locale={toLocale(locale)} sp={sp} session={session} />
}
