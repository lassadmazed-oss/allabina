import { nextStatuses, type HousingStatus } from '@/lib/citizens'

/**
 * One request = one file (order F, F6.2, step 4b): what the dark band says and what its one gold button does. Pure, so the
 * tests call it. The buttons only open what the page already had (the decision form, the status form, «اعمل مشروع»).
 */

/** the bold line of the band */
export type RequestNextKey =
  | 'deleted'
  | 'project'
  | 'decide'
  | 'decisionWait'
  | 'make'
  | 'new'
  | 'under_study'
  | 'missing_documents'
  | 'accepted_conditional'
  | 'in_progress'
  | 'refused'
  | 'completed'
  | 'wait'

/**
 * what the gold button does: open the project file · open the decision sheet · make the project (the form the path card
 * had) · open the status sheet · nothing
 */
export type RequestAct = 'project' | 'decide' | 'make' | 'move' | null

export type RequestNextInput = {
  status: string
  deleted: boolean
  hasProject: boolean
  /** citizens.requests */
  canManage: boolean
  /** citizens.decide */
  canDecide: boolean
  /** projects.file + citizens.requests (the path card's rule) */
  canCreate: boolean
  /** projects.read */
  seesProjects: boolean
}

/** the status a move goes to first: forward when there is a choice (under study → for decision, not «missing documents») */
export function preferredMove(status: string): HousingStatus | null {
  const steps = nextStatuses(status).filter((s) => s !== 'accepted_conditional' && s !== 'refused')
  if (steps.length === 0) return null
  if (steps.includes('pending_decision')) return 'pending_decision'
  return steps[0]
}

export function requestNext(x: RequestNextInput): { key: RequestNextKey; act: RequestAct; to: HousingStatus | null } {
  if (x.deleted) return { key: 'deleted', act: null, to: null }
  // a request with a project is the project's file now: the band sends there
  if (x.hasProject) return { key: 'project', act: x.seesProjects ? 'project' : null, to: null }
  if (x.status === 'refused' || x.status === 'completed') return { key: x.status, act: null, to: null }
  if (x.status === 'pending_decision') return x.canDecide ? { key: 'decide', act: 'decide', to: null } : { key: 'decisionWait', act: null, to: null }
  // no project yet: making it is the way forward (metre, quote, offer live in the project)
  if (x.canCreate) return { key: 'make', act: 'make', to: null }
  const to = preferredMove(x.status)
  if (x.canManage && to) return { key: x.status as RequestNextKey, act: 'move', to }
  return { key: 'wait', act: null, to: null }
}

/** «شنوّة صار» for a request: its history (status, note, call, documents, offers…), newest first, then «المطلب وصل» */
export type RequestHistoryRow = { kind: string; to_status: string | null; note: string | null; created_at: string }
export type RequestStoryLine = { kind: string; at: string; status: string | null; note: string | null }

export const REQUEST_STORY_LINES = 5

export function requestStory(createdAt: string, history: readonly RequestHistoryRow[], max = REQUEST_STORY_LINES): RequestStoryLine[] {
  const lines: RequestStoryLine[] = history.map((h) => ({ kind: h.kind, at: h.created_at, status: h.kind === 'status' ? h.to_status : null, note: h.note?.trim() || null }))
  lines.push({ kind: 'request', at: createdAt, status: null, note: null })
  return lines
    .map((x, i) => ({ x, i }))
    .sort((a, b) => b.x.at.localeCompare(a.x.at) || a.i - b.i)
    .slice(0, max)
    .map(({ x }) => x)
}

/** a note in the story: its first words (the whole note stays in the history, under «كلّ التفاصيل») */
export function firstWords(text: string, n = 6): string {
  const words = text.trim().split(/\s+/)
  return words.length <= n ? words.join(' ') : `${words.slice(0, n).join(' ')}…`
}

/** one story line in words: a status says the new status, a note or a call its first words, anything else its kind */
export function storyText(x: RequestStoryLine, w: { request: string; status: Record<string, string>; kinds: Record<string, string> }): string {
  if (x.kind === 'request') return w.request
  if (x.kind === 'status') return (x.status && w.status[x.status]) || w.kinds.status || x.kind
  const kind = w.kinds[x.kind] ?? x.kind
  return (x.kind === 'note' || x.kind === 'contact') && x.note ? `${kind}: ${firstWords(x.note)}` : kind
}
