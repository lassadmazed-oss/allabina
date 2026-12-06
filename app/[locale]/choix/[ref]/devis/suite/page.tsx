import { getSession } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'
import QuoteView, { type QuoteQuery } from '../quote-view'

/**
 * «اطلب ديفي» بعد البعث (?demande=… ملخّص الطلب، ?err=… الغلطة): الـmiddleware يبعث «/choix/<ref>/devis?…» لهنا
 * والعنوان في المتصفّح ما يتبدّلش. يترسم في كلّ طلب: يقرا الجلسة والطلب اللي تبعث توّا.
 */
export async function generateMetadata({ params }: { params: Promise<{ locale: string; ref: string }> }) {
  const { locale: rawLocale, ref } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  return { ...pageSeo(locale, `/choix/${ref}/devis`, t), title: t.cat.quote, robots: { index: false } }
}

export default async function QuoteAfterSend({ params, searchParams }: { params: Promise<{ locale: string; ref: string }>; searchParams: Promise<QuoteQuery> }) {
  const [{ locale, ref }, sp, session] = await Promise.all([params, searchParams, getSession()])
  return <QuoteView locale={toLocale(locale)} slug={ref} sp={sp} session={session} />
}
