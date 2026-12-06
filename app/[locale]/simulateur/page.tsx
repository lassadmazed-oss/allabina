import { getSession } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'
import SimulatorView, { type SimulatorQuery } from './simulateur-view'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/simulateur', t), title: t.sim.title }
}

/** المحاكي بالجلسة، في كلّ طلب. الزائر بمعطيات روابط النماذج: ./r/[key] المخبّية (الـmiddleware). شوف ./simulateur-view.tsx */
export default async function SimulatorPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<SimulatorQuery> }) {
  const [{ locale }, sp, session] = await Promise.all([params, searchParams, getSession()])
  return <SimulatorView locale={toLocale(locale)} sp={sp} known={session} />
}
