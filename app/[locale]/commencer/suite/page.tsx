import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { getMyBoard } from '@/lib/board-queries'
import { resumeTarget, type ResumeInput } from '@/lib/ds/journey-resume'
import { getDict, toLocale } from '@/lib/i18n'
import { readCarried } from '@/lib/journey-carry'
import { pageSeo } from '@/lib/seo'
import { readBasket } from '@/lib/visitor-basket'
import StartView from '../commencer-view'

/**
 * «ابدأ مشروعك» لمن عندو مشروع بداه (V4، 07/12/2026، «المسار المسكّر»): يرجع للخطوة الجاية اللي ما كمّلهاش، موش من
 * الصفر (lib/ds/journey-resume.ts). ما عندو شيء: البداية العادية، هنا بالجلسة.
 *
 * الـmiddleware يبعث لهنا «/commencer» بلا فرز كي تكون جلسة ولّا سلّة ولّا دار محسوبة (العنوان ما يتبدّلش)؛ الزائر
 * الجديد ياخذ الصفحة المخبّية كيف قبل. «مشروع آخر» = «/commencer?nouveau=1»: البداية ديما.
 */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/commencer', t), title: t.journey.title, robots: { index: false, follow: false } }
}

export default async function StartResume({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const session = await getSession()
  let state: ResumeInput = { who: 'other' }
  if (session?.citizenId) {
    const [board, carried] = await Promise.all([getMyBoard(session.citizenId), readCarried()])
    const draft = board && board.project.status === 'draft' ? board : null
    state = {
      who: 'citizen',
      draft: draft ? { work_kind: draft.project.work_kind, details_confirmed: draft.project.details_confirmed, picks: draft.lines.filter((l) => l.available).length } : null,
      carried: carried !== null,
    }
  } else if (!session) {
    const [carried, ids] = await Promise.all([readCarried(), readBasket()])
    state = { who: 'visitor', carried: carried !== null, picks: ids.length }
  }
  const target = resumeTarget(locale, state)
  if (target) redirect(target)
  return <StartView locale={locale} sp={{}} session={session} />
}
