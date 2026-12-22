import { notFound, redirect } from 'next/navigation'
import PublicHeader from '@/components/PublicHeader'
import ArchitectDs from '@/components/ds/architecte/ArchitectDs'
import PartnerDs from '@/components/ds/partenaire/PartnerDs'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { taglineOf } from '@/lib/partner-profile'
import { partnerSlug, refFromSlug } from '@/lib/partners'
import { pageSeo, partnerDescription } from '@/lib/seo'
import { publicGovernorates, publicHouseRef, publicPartner } from '@/lib/public-cache'
import { frenchMeta, partnerIn, partnerReadyInFrench } from '@/lib/french-text'

/**
 * صفحة عمومية مخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2): ما تقراش الجلسة ولا الطلب، فتتحضّر مرّة
 * وتتبعث جاهزة؛ تتجدّد كي الإدارة تبدّل (revalidatePublic) وإلّا كلّ خمس دقايق. الحساب واللي اختارو (القطع،
 * المعماري) يجيو في المتصفّح (components/PublicPicks.tsx)، و`?ok=` و`?modele=` و`?tous=` يتقراو فيه
 * (components/UrlFlash.tsx).
 */
export const revalidate = 300

/** ولا شريك يتحضّر في البناء: كلّ واحد يتحضّر أوّل ما يتطلب، ويقعد */
export function generateStaticParams(): { ref: string }[] {
  return []
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; ref: string }> }) {
  const { locale: rawLocale, ref } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  const raw = refFromSlug(ref) ? await publicPartner(refFromSlug(ref) as string) : null
  if (!raw) return { ...pageSeo(locale, `/partenaires/${ref}`, t), title: t.partners.title }
  // النصوص بالفرنسية (04/12/2026): الاسم والسطر بالفرنسية كي يكونو، والنسخة اللي مازالت بالعربي ما تتفهرسش
  const partner = partnerIn(locale, raw)
  // وصفها هي (أوديت 04/12/2026): الاسم، المهنة، الولاية، وسطرها
  const governorates = await publicGovernorates()
  const governorate = governorates.find((g) => g.code === partner.governorate_code)
  const description = partnerDescription(t.seo.detail, {
    company: partner.company_name,
    trade: t.partners.trades[partner.trade],
    place: governorate ? nameOf(locale, governorate) : null,
    tagline: taglineOf(partner),
  })
  // frenchMeta بعد pageSeo: كي الفرنسية مازالت بالعربي، قاعدتها (noindex، بلا hreflang fr) هي اللي تغلب
  return { ...pageSeo(locale, `/partenaires/${partnerSlug(raw.ref)}`, t), title: partner.company_name, description, ...frenchMeta(locale, `/partenaires/${partnerSlug(raw.ref)}`, partnerReadyInFrench(raw)) }
}

/**
 * صفحة شريك (07/12/2026، إعادة التصميم الكاملة): التصميم عندو صفحتين — architecte.html للمعماري
 * (components/ds/architecte/ArchitectDs.tsx) وpartenaire.html للباقي: المزوّد، المصنع، البنك…
 * (components/ds/partenaire/PartnerDs.tsx). نفس الرابط «/partenaires/<ref>» للزوز، كيف قبل.
 * الشركة ما تبانش كان بباك جارٍ: غير الظاهر = صفحة غير موجودة.
 */
export default async function PartnerPage({ params }: { params: Promise<{ locale: string; ref: string }> }) {
  const { locale: rawLocale, ref: slug } = await params
  const locale = toLocale(rawLocale)
  const ref = refFromSlug(slug)
  if (!ref) notFound()
  const raw = await publicPartner(ref)
  // منتوجات الإدارة (22/12/2026): ما فمّاش صفحة شركة، الروابط تمشي لمنتوجاتها في الكاتالوج
  if (!raw && ref === (await publicHouseRef())) redirect(`/${locale}/choix?partenaire=${partnerSlug(ref)}`)
  if (!raw) notFound()
  const t = getDict(locale)
  // الرأس الطافي فوق الصفحتين (التصميم: body.hdr-solid)
  return (
    <>
      <PublicHeader locale={locale} t={t} path={`/partenaires/${partnerSlug(raw.ref)}`} overlay solid />
      {raw.trade === 'architecte' ? <ArchitectDs locale={locale} slug={slug} /> : <PartnerDs locale={locale} slug={slug} />}
    </>
  )
}
