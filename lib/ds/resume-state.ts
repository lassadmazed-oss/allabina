import 'server-only'
import type { Session } from '@/lib/auth'
import { getMyBoard } from '@/lib/board-queries'
import { resumeTarget, type ResumeInput } from '@/lib/ds/journey-resume'
import { readCarried } from '@/lib/journey-carry'
import { readBasket } from '@/lib/visitor-basket'

/**
 * وين يرجع «ابدأ مشروعك» (lib/ds/journey-resume.ts → resumeTarget): نفس القراية في /commencer/suite و/commencer/maison
 * (أمر F: «ابدأ مشروعك» يمشي للحاسبة، ويكمّل من وين وقف كيما قبل). null = ما عندو شيء: البداية.
 */
export async function resumeFor(locale: string, session: Session | null): Promise<string | null> {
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
  return resumeTarget(locale, state)
}
