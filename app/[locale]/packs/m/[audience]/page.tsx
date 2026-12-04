import { notFound } from 'next/navigation'
import { getDict, toLocale } from '@/lib/i18n'
import { PACK_AUDIENCES, type PackAudience } from '@/lib/partners'
import { pageSeo } from '@/lib/seo'
import PacksView from '../../packs-view'

/**
 * الباكات لجمهور (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2). الزائر يشوف /packs?metier=banque، والـmiddleware
 * يبعث الطلب لهنا باش كلّ جمهور يتحضّر مرّة ويتخبّى. البحث يعرفها كـ/packs (نفس الـcanonical اللي كان).
 */
export const revalidate = 300
export const dynamicParams = false

export function generateStaticParams() {
  return PACK_AUDIENCES.map((audience) => ({ audience }))
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; audience: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/packs', t), title: t.partners.packsTitle }
}

export default async function PacksAudiencePage({ params }: { params: Promise<{ locale: string; audience: string }> }) {
  const { locale, audience } = await params
  if (!(PACK_AUDIENCES as readonly string[]).includes(audience)) notFound()
  return <PacksView locale={toLocale(locale)} audience={audience as PackAudience} />
}
