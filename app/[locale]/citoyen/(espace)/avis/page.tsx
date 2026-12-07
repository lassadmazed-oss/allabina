import IqtirahiCard from '@/components/IqtirahiCard'
import { PageHeader } from '@/components/ui'
import { requireCitizen } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { getCitizenFeedback } from '@/lib/iqtirahi-queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).clientSpace.doors.voice }
}

/**
 * الباب الخامس «اقتراحي وتجربتي» (07/12/2026، «استوديو التصميم» C1): النجوم، الاقتراح للإدارة، والفيديو اللي يُصغَّر
 * وحدو قبل الرفع ويمشي للمونتاج والنشر (T2). نفس البطاقة اللي في أوّل شاشة، وتحتها كلّ ما بعثو الحريف.
 */
export default async function ClientVoicePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const session = await requireCitizen(locale)
  const feedback = await getCitizenFeedback(session.citizenId)
  return (
    <>
      <PageHeader title={t.clientSpace.doors.voice} lede={t.clientSpace.voiceLede} />
      <IqtirahiCard locale={locale} t={t} history={feedback} />
    </>
  )
}
