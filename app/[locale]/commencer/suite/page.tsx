import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { resumeFor } from '@/lib/ds/resume-state'
import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'
import StartView from '../commencer-view'

/**
 * «ابدأ مشروعك» لمن عندو مشروع بداه (V4، 07/12/2026، «المسار المسكّر»): يرجع للخطوة الجاية اللي ما كمّلهاش، موش من
 * الصفر (lib/ds/journey-resume.ts). ما عندو شيء: البداية العادية، هنا بالجلسة.
 *
 * الـmiddleware يبعث لهنا «/commencer» بلا فرز كي تكون جلسة ولّا سلّة ولّا دار محسوبة (العنوان ما يتبدّلش)؛ الزائر
 * الجديد ياخذ الصفحة المخبّية كيف قبل. «مشروع آخر» = «/commencer?nouveau=1»: البداية ديما.
 */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/commencer', t), title: t.journey.title, robots: { index: false, follow: false } }
}

export default async function StartResume({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const session = await getSession()
  const target = await resumeFor(locale, session)
  if (target) redirect(target)
  return <StartView locale={locale} sp={{}} session={session} />
}
