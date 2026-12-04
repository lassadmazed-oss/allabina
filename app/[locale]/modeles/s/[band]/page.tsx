import { notFound } from 'next/navigation'
import { getDict, toLocale } from '@/lib/i18n'
import { AREA_BANDS, isAreaBand } from '@/lib/models'
import { pageSeo } from '@/lib/seo'
import ModelsList from '../../models-list'

/**
 * النماذج مفروزة بالمساحة (04/12/2026، «سرعة الصفحات العمومية»). الزائر يشوف /modeles?s=small، والـmiddleware يبعث
 * الطلب لهنا باش كلّ فرز يتحضّر مرّة ويتخبّى. البحث يعرفها كـ/modeles (نفس الـcanonical اللي كان).
 */
export const revalidate = 300
export const dynamicParams = false

export function generateStaticParams() {
  return AREA_BANDS.map((band) => ({ band }))
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; band: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/modeles', t), title: t.models.title }
}

export default async function ModelsBandPage({ params }: { params: Promise<{ locale: string; band: string }> }) {
  const { locale, band } = await params
  if (!isAreaBand(band)) notFound()
  return <ModelsList locale={toLocale(locale)} band={band} />
}
