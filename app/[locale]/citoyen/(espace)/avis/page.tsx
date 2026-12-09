import { redirect } from 'next/navigation'
import { requireCitizen } from '@/lib/auth'
import { toLocale } from '@/lib/i18n'

/**
 * «اقتراحي وتجربتي» is gone from the client space (owner 08/12/2026, on the card's screenshot: «remove this»). Old links
 * land on «مشروعي» instead of a 404. Reviews and videos already sent stay stored; the admin pages that read them stay.
 */
export default async function ClientVoicePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  await requireCitizen(locale)
  redirect(`/${locale}/citoyen`)
}
