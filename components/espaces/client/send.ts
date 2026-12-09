import { boardLineAmount, type BoardLine } from '@/lib/board'
import type { Board } from '@/lib/board-queries'
import { defaultQuantity, sumAmounts } from '@/lib/choices'
import { parseWantedStart, wantedStartMonths } from '@/lib/wanted-start'

/**
 * «ابعثلنا» (V4 agent 2, step 5 of the closed loop): what the send page shows before the client sends.
 * Pure helpers, so the page and its tests read the same rules.
 */

/** «وقتاش تحبّ تبدا؟»: the months as the client reads them (month name and year); the value is `YYYY-MM`, as the send actions read it */
export function startOptions(months: readonly string[], now: Date = new Date()): { value: string; label: string }[] {
  return wantedStartMonths(now).map((value) => ({ value, label: `${months[Number(value.slice(5, 7)) - 1]} ${value.slice(0, 4)}` }))
}

/** `?wanted_start=YYYY-MM` from the link (the estimate, the on-plan quote): chosen when in range, else «ما نعرفش توّا» (empty) */
export function startPreset(raw: string | undefined, now: Date = new Date()): string {
  const value = (raw ?? '').trim()
  return parseWantedStart(value, now) ? value : ''
}

export type SendPicks = { lines: BoardLine[]; total: number; left: number }

const NONE: SendPicks = { lines: [], total: 0, left: 0 }

/**
 * The pieces that go with the request, as the send actions take them: the board being prepared, a house (a shop board
 * stays as it is), the pieces still listed (boardSnapshot). A board opened with a suggested area gets its quantities
 * again on the house's area, as sendDraftWithRequest does when the client sends from the estimate.
 */
export function picksToSend(board: Board | null, area: number | null): SendPicks {
  // a cart tied to one of his requests stays with it (finishes per project, 08/12/2026)
  if (!board || board.project.status !== 'draft' || board.project.work_kind === 'amenagement' || board.project.request_id) return NONE
  const resize = !board.project.details_confirmed && area !== null && area > 0
  const lines = board.lines
    .filter((l) => l.available)
    .map((l) => {
      const category = resize ? board.categories.find((c) => c.code === l.category_code) : undefined
      if (!category || area === null) return l
      const quantity = defaultQuantity(category, Math.round(area * 100) / 100)
      return { ...l, quantity, amount: boardLineAmount(l.price, quantity) }
    })
  return { lines, total: sumAmounts(lines.map((l) => l.amount)), left: board.lines.length - lines.length }
}

/** The four forms of «ابعثلنا»: a house, a fence, a shop fit-out, or work on a plan (building, factory, extension, existing) */
export type SendForm = 'construction' | 'cloture' | 'amenagement' | 'plan'

export type SendAsks = { gov: boolean; start: boolean; size: boolean; plan: boolean; architect: boolean }

/**
 * «ابعثلنا», only what's missing (owner, 07/12/2026 23:35: "Yes, only what's missing"): what the page already knows
 * (the file, the estimate, the board, the link) is one line with «بدّل»; only the rest is asked. «عندك بلان؟» is
 * always asked for a house and on a plan, «عندك معماري؟» always for a house (the owner's rule, 23/11/2026: «قولولو:
 * عندك بلان؟ عندك أرشيتكت؟» — the send actions require them, nothing is guessed).
 */
export function sendAsks(form: SendForm, known: { gov: boolean; start: boolean; size: boolean }): SendAsks {
  return { gov: !known.gov, start: !known.start, size: !known.size, plan: form === 'construction' || form === 'plan', architect: form === 'construction' }
}

/** how many questions the first screen asks (each yes/no counts as one) */
export const askCount = (a: SendAsks): number => [a.gov, a.start, a.size, a.plan, a.architect].filter(Boolean).length
