import IqtirahiCard from '@/components/IqtirahiCard'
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
  // compact (owner 08/12/2026): the title, then the one box; no lede
  return (
    <div className="cx-rq">
      <header className="cx-head cx-rq-head">
        <h1>{t.clientSpace.doors.voice}</h1>
      </header>
      <IqtirahiCard locale={locale} t={t} history={feedback} />
    </div>
  )
}
