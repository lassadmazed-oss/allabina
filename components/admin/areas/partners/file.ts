import { FLOW_STEPS, stepNumber, type FlowExit, type FlowStep } from './flow'

/**
 * V4 (agent 4), screen 2: the partner file's rules, pure. One file serves two addresses (/admin/fournisseurs/[id] for
 * an account, /admin/prospection/[ref] for a CRM card): what it shows depends on what the company has (a card, an
 * account, or both), never on the address.
 */

/** the rare sections, each opened in a sheet from "more" (`?open=<section>`), so the file renders only the one asked */
export const OPEN_SECTIONS = ['log', 'pack', 'identity', 'card', 'scope', 'showcase', 'products', 'prices', 'branches', 'emails', 'quotes', 'directory', 'link'] as const
export type OpenSection = (typeof OPEN_SECTIONS)[number]
export const isOpenSection = (v: string | undefined): v is OpenSection => !!v && (OPEN_SECTIONS as readonly string[]).includes(v)

export type FileHas = { card: boolean; account: boolean }

/** which sections exist for this company: the CRM ones need a card, the account ones an account */
export function sectionsFor(has: FileHas, extra: { branches: boolean; quotes: boolean; prices: boolean; directory: boolean }): OpenSection[] {
  const out: OpenSection[] = []
  if (has.card) out.push('log')
  if (has.account) out.push('pack', 'identity')
  if (has.card) out.push('card')
  if (has.account) out.push('scope', 'showcase', 'products')
  if (has.account && extra.prices) out.push('prices')
  if (has.card && extra.branches) out.push('branches')
  if (has.account) out.push('emails')
  if (has.account && extra.quotes) out.push('quotes')
  if (has.card && extra.directory) out.push('directory')
  if (has.card) out.push('link')
  return out
}

export type MainAction = 'call' | 'invite' | 'approve' | 'activate' | 'paid' | 'renew' | 'resume-account' | 'resume-card'

export type FileState = {
  step: FlowStep | null
  exit: FlowExit | null
  waiting: 'pack_request' | 'invoice' | null
  renewal: boolean
  accountStatus: string | null
}

export type FileRights = { follow: boolean; approve: boolean; subscribe: boolean; invoices: boolean }

/**
 * The one main action for where the company stands; null when this person can't do it (the file still reads).
 * Order: out of the flow → its way back; a pack request → approve it; an account waiting → open it; an unpaid invoice →
 * mark it paid; a pack ending → renew; a card not signed up at "pack shown" → invite; else → log a call.
 */
export function mainActionOf(s: FileState, has: FileHas, r: FileRights): MainAction | null {
  if (s.exit === 'suspended' || s.exit === 'rejected') return r.approve ? 'resume-account' : null
  if (s.exit === 'postponed' || s.exit === 'refused') return r.follow && has.card ? 'resume-card' : null
  if (s.waiting === 'pack_request' && r.subscribe) return 'approve'
  if (s.accountStatus === 'pending' && r.approve) return 'activate'
  if (s.waiting === 'invoice' && r.invoices) return 'paid'
  if (s.renewal && r.subscribe) return 'renew'
  if (!has.account && s.step === 'shown' && r.follow && has.card) return 'invite'
  return r.follow && has.card ? 'call' : null
}

export type StepState = 'done' | 'now' | 'next'

/** the 5 steps of the strip: done before the current one, the current one, next after; all "next" when out of the flow */
export function stepStates(step: FlowStep | null, exit: FlowExit | null): { step: FlowStep; state: StepState }[] {
  const n = exit || !step ? 0 : stepNumber(step)
  return FLOW_STEPS.map((x, i) => ({ step: x, state: i + 1 < n ? 'done' : i + 1 === n ? 'now' : 'next' }))
}

/** "no answer" attempts since the last time the company answered (the CRM card's counter) */
export function attemptsOf(contacts: readonly { kind: string; outcome: string | null }[]): number {
  let n = 0
  for (const c of contacts) {
    if (c.kind === 'stage') continue
    if (c.outcome === 'reached') break
    if (c.outcome === 'no_answer') n++
  }
  return n
}

/** the board, both addresses' way back */
export const boardHref = (locale: string): string => `/${locale}/admin/fournisseurs`
