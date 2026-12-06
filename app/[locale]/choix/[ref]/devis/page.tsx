import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'
import QuoteView from './quote-view'

/**
 * «اطلب ديفي من الشركة» — النموذج الفارغ، مخبّي (السرعة، 06/12/2026). بلا جلسة وبلا «?…»: يتحضّر أوّل مرّة يتطلب
 * ويتخبّى لكلّ زائر. «?demande=…» و«?err=…» (بعد البعث) يمشيو لـ./suite (الـmiddleware).
 */
export const revalidate = 300

export function generateStaticParams(): { ref: string }[] {
  return []
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; ref: string }> }) {
  const { locale: rawLocale, ref } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  return { ...pageSeo(locale, `/choix/${ref}/devis`, t), title: t.cat.quote }
}

export default async function QuotePage({ params }: { params: Promise<{ locale: string; ref: string }> }) {
  const { locale, ref } = await params
  return <QuoteView locale={toLocale(locale)} slug={ref} sp={{}} />
}
