import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'
import ModelsList from './models-list'

// تتحضّر مرّة وتتخبّى لكلّ زائر، وتتجدّد كي يتبدّل نموذج (revalidatePublic) ولّا بعد 5 دقايق على أقصى تقدير
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/modeles', t), title: t.models.title }
}

/** النماذج الكلّ، بلا فرز (الفرز: ./s/[band]/page.tsx) */
export default async function ModelsPage({ params }: { params: Promise<{ locale: string }> }) {
  return <ModelsList locale={toLocale((await params).locale)} band={null} />
}
