import PartnerLegacy from '@/components/ds/partenaire/PartnerLegacy'
import type { Locale } from '@/lib/i18n'

/** صفحة الشريك = partenaire.html (مؤقّتاً: الصفحة القديمة) */
export default async function PartnerDs({ locale, slug }: { locale: Locale; slug: string }) {
  return <PartnerLegacy locale={locale} slug={slug} />
}
