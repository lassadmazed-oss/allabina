/**
 * «آخر الرسائل» in /admin/sms (manager 10/12/2026, live «ما وصلت الكود»): the team SEES a delivery problem — for each SMS
 * that went out, what became of its code. sms_log does not name its code: the code is the one written for the same
 * phone just before the SMS (requestCode: reserve_phone_code, then the SMS, then the log line; WinSMS waits 8 s at most).
 *
 * - in: the person got in, with this code or one sent with it (lib/phone-codes.ts verifyCode: the others die with it)
 * - waiting: still in its time, not typed yet
 * - unused: its time passed and nobody typed it — the SMS may not have arrived
 * - locked: 5 wrong tries
 * - replaced: a newer code for the same phone, of another request, put it aside (reserve_phone_code marks it used at the
 *   instant it writes the new one; the codes of the same request come back, lib/phone-codes.ts keepEarlierCodes)
 */
export type LoggedCode = { phone: string; created_at: string; used_at: string | null; expires_at: string; attempts: number }
export type CodeFate = 'in' | 'waiting' | 'unused' | 'locked' | 'replaced'

/** how long before its SMS a code can have been written (reserve, then WinSMS at most 8 s, then the log line) */
export const LOG_LAG_MS = 60_000

const at = (v: string) => Date.parse(v)

/** the code an SMS carried: the newest one written for its phone at most LOG_LAG_MS before it */
export function codeOfLog(log: { phone: string; created_at: string }, codes: readonly LoggedCode[]): LoggedCode | null {
  const sent = at(log.created_at)
  let best: LoggedCode | null = null
  for (const c of codes) {
    const t = at(c.created_at)
    if (c.phone !== log.phone || t > sent || t < sent - LOG_LAG_MS) continue
    if (!best || t > at(best.created_at)) best = c
  }
  return best
}

export function fateOf(code: LoggedCode, codes: readonly LoggedCode[], now: number, maxAttempts: number): CodeFate {
  if (code.used_at) {
    // put aside at the very instant a newer code of the same phone was written (the same transaction: the same text)
    return codes.some((c) => c !== code && c.phone === code.phone && c.created_at === code.used_at) ? 'replaced' : 'in'
  }
  if (code.attempts >= maxAttempts) return 'locked'
  return at(code.expires_at) <= now ? 'unused' : 'waiting'
}
