import ProDs from '@/components/ds/pro/ProDs'
import PublicHeader from '@/components/PublicHeader'
import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'
import '@/styles/ds/pro.css'
import '@/styles/ds-b2/pro.css'

/**
 * صفحة عمومية مخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2): ما تقراش الجلسة ولا الطلب، فتتحضّر مرّة
 * وتتبعث جاهزة؛ تتجدّد كي الإدارة تبدّل (revalidatePublic) وإلّا كلّ خمس دقايق. الحساب يجي في المتصفّح.
 */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/pro', t), title: t.proSpace.title }
}

/**
 * «اللّبنة للشركاء» = pro.html متاع التصميم (07/12/2026، إعادة التصميم الكاملة) — components/ds/pro/ProDs.tsx.
 * «افتح شركتك» (ولّا «فضاء شركتي» للّي عندو شركة، في المتصفّح)، الباكات، التليفون متاع اللَّبنة، وعرض الانطلاق.
 */
export default async function ProPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return (
    <>
      {/* الرأس غامق فوق الواجهة الفاتحة (التصميم: body.hdr-solid)، والواجهة تاخذ بلاصتو بروحها */}
      <PublicHeader locale={locale} t={t} path="/pro" overlay solid />
      <ProDs locale={locale} />
    </>
  )
}
