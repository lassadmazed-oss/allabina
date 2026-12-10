import type { Bucket, Team, TodayTask } from '@/lib/today-queue'
import { fillText } from '@/lib/format'

/**
 * «توّا» (order F, owner 07/12/2026: "10 or 100 times easier"): how one line of the work list reads. Pure, so tests call it.
 * A line = who or what it is about (bold) + what to do (≤ 3 words) + since when + one verb. No sentences, no amounts.
 */

/** the 3D icon of a line, by the team that does it */
export const TEAM_AI: Record<Team, string> = {
  clients: 'addressbook',
  study: 'calculator',
  field: 'hardhat',
  finance: 'coins',
  partners: 'handshake',
  media: 'megaphone',
  admin: 'medal',
}

/** the kind of a line: a file's next step, a site line (`validate-<id>` → `validate`), or a count (`purchases`) */
export function lineKind(x: Pick<TodayTask, 'key' | 'step'>): string {
  return x.step ?? x.key.split('-')[0]
}

type Words = { what: Record<string, string>; go: Record<string, string> }

/**
 * bold = the project / site / person (the part before « · »), small = what it is in ≤ 3 words; a count line has only its
 * short name. The shared titles (sentences) are the fallback for a kind without a short name.
 */
export function lineText(x: Pick<TodayTask, 'key' | 'step' | 'title' | 'reason'>, w?: Words): { main: string; sub: string | null } {
  // a partner due today (origin/v1, A1): its title is the company, its reason «stage · next step»
  if (lineKind(x) === 'prospect') return { main: x.title, sub: x.reason?.split(' · ')[0]?.trim() || (w?.what.prospect ?? null) }
  const name = x.reason?.split(' · ')[0]?.trim()
  const what = w?.what[lineKind(x)] ?? x.title
  return name ? { main: name, sub: what } : { main: what, sub: null }
}

/** the one verb: a file step keeps its own (projectFile.go); a count or site line gets its short verb */
export function lineVerb(x: Pick<TodayTask, 'key' | 'step' | 'cta'>, w: Words): string {
  return x.step ? x.cta : (w.go[lineKind(x)] ?? x.cta)
}

/** whole days from `since` (YYYY-MM-DD or an ISO time) to `today` (YYYY-MM-DD, Tunis); null when unknown */
export function daysSince(since: string | null, today: string): number | null {
  if (!since) return null
  const a = Date.parse(`${since.slice(0, 10)}T00:00:00Z`)
  const b = Date.parse(`${today.slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(a) || Number.isNaN(b)) return null
  return Math.max(0, Math.round((b - a) / 86_400_000))
}

/** a line waits too long from this many days: its «since» turns red */
export const LATE_DAYS = 3

export function sinceLabel(days: number | null, w: { today: string; yesterday: string; days: string }): string | null {
  if (days === null) return null
  if (days === 0) return w.today
  if (days === 1) return w.yesterday
  return fillText(w.days, { n: String(days) })
}

/** what is mine to do now (for approval first, then to do), and what waits on someone else (folded) */
export function splitNow<T extends { bucket: Bucket }>(tasks: readonly T[]): { now: T[]; wait: T[] } {
  return { now: tasks.filter((x) => x.bucket !== 'wait'), wait: tasks.filter((x) => x.bucket === 'wait') }
}
