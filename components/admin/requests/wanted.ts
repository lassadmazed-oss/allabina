/**
 * «يحبّ يبدا» (V4, manager 07/12): the month the client wants to start, as the team reads it.
 * `housing_requests.wanted_start` is the first day of a month (migration 20270408090000); null = «ما نعرفش توّا», and then
 * nothing is shown at all. Plain TS (no JSX) so the tests can call it.
 */
import type { Locale } from '@/lib/i18n'

const MONTH = /^(\d{4})-(\d{2})-01$/

/** `2027-03-01` → «مارس 2027» / «mars 2027» (Tunisian month names, Latin digits); empty or broken → null */
export function wantedStartLabel(value: string | null | undefined, locale: Locale): string | null {
  const m = MONTH.exec(typeof value === 'string' ? value.trim() : '')
  if (!m) return null
  const month = Number(m[2])
  if (month < 1 || month > 12) return null
  const date = new Date(Date.UTC(Number(m[1]), month - 1, 1))
  return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'ar-TN-u-nu-latn', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date)
}

/** months from this month (Tunis time) to the wanted one: 0 = this month, negative = already passed; null when unknown */
export function monthsUntil(value: string | null | undefined, now: Date = new Date()): number | null {
  const m = MONTH.exec(typeof value === 'string' ? value.trim() : '')
  if (!m) return null
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Tunis', year: 'numeric', month: 'numeric' }).formatToParts(now)
  const year = Number(parts.find((p) => p.type === 'year')?.value)
  const month = Number(parts.find((p) => p.type === 'month')?.value)
  return (Number(m[1]) - year) * 12 + (Number(m[2]) - month)
}

/** «قريب»: the start is at most 3 months away (this month, the next three, or a month already passed) */
export const SOON_MONTHS = 3
export function startsSoon(value: string | null | undefined, now: Date = new Date()): boolean {
  const n = monthsUntil(value, now)
  return n !== null && n <= SOON_MONTHS
}
