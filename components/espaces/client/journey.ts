/**
 * The client's journey, ONE story everywhere in his space (owner 09/12/2026: «the internal process of the espace client
 * is messed up, it doesn't match what he did at first»). The card and the popup of «مشروعي», the request page, the
 * project chooser and «الديفي والعقد» all read the same steps, the same word per state, the same «who holds the next
 * move» and the same next step from here, never from the team's file stages or the request's admin status directly.
 *
 * The steps are the public «كيفاش تمشي الحكاية» (t.journey.how), in its order and words: what he did in the wizard
 * (his project, his budget, the plan and the architect, sending) is done the day he sends, and only the steps he really
 * went through are shown: no budget step without a budget, no plan step for a kind that never asks it (a fence, a
 * fit-out). Then «ندرسو ونعطيوك عرض واضح», «تابع ورشتك», «التسليم والضمان». A step the project passed without him
 * seeing it (a site started with no offer or contract in his space) is «skipped», never ticked.
 *
 * Plain TS (no JSX, no server) so the tests call it.
 */
import type { FileStage } from '@/lib/project-file'

/** the public steps, in the order of t.journey.how */
export const JOURNEY_STEPS = ['project', 'budget', 'plan', 'send', 'offer', 'site', 'handover'] as const
export type JourneyStep = (typeof JOURNEY_STEPS)[number]

/** where the project is, in his words: one word per state, the same on every page */
export type JourneyState = 'received' | 'study' | 'offer' | 'rework' | 'contract' | 'signed' | 'site' | 'delivered' | 'refused'

export type StepState = 'done' | 'now' | 'next' | 'skip'

export type JourneyInput = {
  /** housing_requests.status */
  status: string
  /** the team's file stage; null before the team opens the project file */
  stage: FileStage | null
  /** what he answered at the start: shown as done steps only when he answered */
  budget: number | null
  hasPlan: boolean | null
  hasArchitect: boolean | null
  architectId: string | null
  /** the newest offer that still counts (not withdrawn) */
  offer: { status: string } | null
  /** a contract signed on the project */
  signed: boolean
  /** papers the team asks for and he has not sent */
  missing: number
}

export type Journey = {
  state: JourneyState
  steps: { key: JourneyStep; state: StepState }[]
  /** 1-based position of the current step in `steps` (the last one when delivered) */
  at: number
  /** his move: papers to send, or an offer to answer */
  mine: boolean
  /** why it is his move */
  reason: 'papers' | 'answer' | null
  /** the next step for HIM (a key of the dictionary's `next`) */
  next: JourneyState | 'papers' | 'architect'
}

/** the plan question was asked and answered (a fence or a fit-out never asks it) */
const answeredPlan = (i: Pick<JourneyInput, 'hasPlan' | 'hasArchitect' | 'architectId'>) => i.hasPlan !== null || i.hasArchitect !== null || !!i.architectId

/** the state, from the most advanced fact back */
export function journeyState(i: JourneyInput): JourneyState {
  if (i.status === 'refused') return 'refused'
  if (i.stage === 'livre' || i.stage === 'archive' || i.status === 'completed') return 'delivered'
  if (i.stage === 'chantier' || i.status === 'in_progress') return 'site'
  if (i.signed) return 'signed'
  if (i.stage === 'contrat' || i.offer?.status === 'accepted') return 'contract'
  if (i.offer?.status === 'sent') return 'offer'
  if (i.offer?.status === 'declined') return 'rework'
  if (i.stage === 'etude' || i.stage === 'devis' || i.stage === 'offre') return 'study'
  if (i.status === 'under_study' || i.status === 'pending_decision' || i.status === 'accepted_conditional') return 'study'
  return 'received'
}

export function journeyOf(i: JourneyInput): Journey {
  const state = journeyState(i)
  const keys = JOURNEY_STEPS.filter((k) => (k === 'budget' ? i.budget !== null : k === 'plan' ? answeredPlan(i) : true))
  // an offer he saw in his space (a contract signed with no offer there leaves «الدراسة والعرض» skipped, not ticked)
  const offerSeen = !!i.offer
  const stepOf = (k: JourneyStep): StepState => {
    if (k === 'project' || k === 'budget' || k === 'plan' || k === 'send') return 'done'
    if (state === 'refused') return 'next'
    if (k === 'offer') {
      if (state === 'site' || state === 'delivered') return offerSeen ? 'done' : 'skip'
      return 'now'
    }
    if (k === 'site') return state === 'site' ? 'now' : state === 'delivered' ? 'done' : 'next'
    return state === 'delivered' ? 'now' : 'next'
  }
  const steps = keys.map((key) => ({ key, state: stepOf(key) }))
  const now = steps.findIndex((s) => s.state === 'now')
  // refused: the line stops after «sent»
  const at = now >= 0 ? now + 1 : steps.findIndex((s) => s.key === 'send') + 1
  const papers = i.missing > 0 && state !== 'refused' && state !== 'delivered'
  const answer = state === 'offer'
  const next: Journey['next'] = papers ? 'papers' : state === 'received' && !!i.architectId && i.hasPlan !== true ? 'architect' : state
  return { state, steps, at, mine: papers || answer, reason: papers ? 'papers' : answer ? 'answer' : null, next }
}
