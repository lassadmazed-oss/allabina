/**
 * A database refusal, said in words (owner 09/12/2026, «adding expenses doesn't work at all»; manager: «every flash
 * message after an action must say clearly what happened — no silent failure, no "generic" without a hint»).
 *
 * The Postgres error code becomes a flash code whose text says what went wrong and what to do; the raw error goes
 * to the server log with where it happened, so the team can find it. Every code here has a text in lib/i18n (t.err).
 */
export type DbError = { code?: string | null; message?: string | null } | null | undefined

export const DB_FLASH_CODES = ['db_duplicate', 'db_missing', 'db_invalid', 'db_locked', 'db_failed'] as const

export function dbFlash(where: string, error: DbError): (typeof DB_FLASH_CODES)[number] {
  console.error(`[${where}] database refused:`, error?.code ?? 'no-code', error?.message ?? 'no row came back')
  switch (error?.code) {
    case '23505': // unique: the same number or reference twice
      return 'db_duplicate'
    case '23503': // foreign key: a linked project, lot, supplier… is gone
      return 'db_missing'
    case '23502': // not null
    case '23514': // check: an amount, a date or a kind the rules refuse
    case '22P02': // a value that is not a number, a date, an id…
    case '22003': // a number out of range
    case '22007':
    case '22008': // a date out of range
      return 'db_invalid'
    case 'P0001': // a guard trigger: already cancelled, closed, immutable money
      return 'db_locked'
    default:
      return 'db_failed'
  }
}
