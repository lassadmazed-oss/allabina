import { EMAIL_MAX, isEmailAddress } from '@/lib/form'

/**
 * The e-mail rules every form and the «أكمل إيميلك» sheet share (owner 10/12/2026: «for any user who did not enter his
 * email, make it NECESSARY, even at the account creation phase»). Pure: the browser and the server say the same.
 * One person = one e-mail for his client, company and architect spaces (owner), so no «already used» check.
 */

/** what a form sends, as it is kept: trimmed, lowercase, capped */
export const cleanEmail = (v: unknown): string => String(v ?? '').trim().toLowerCase().slice(0, EMAIL_MAX + 1)

/** the slips seen in a domain, and the one meant */
const DOMAIN_FIXES: Record<string, string> = {
  'gmial.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmaill.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.cm': 'gmail.com',
  'gmail.om': 'gmail.com',
  'hotmial.com': 'hotmail.com',
  'hotmal.com': 'hotmail.com',
  'hotmai.com': 'hotmail.com',
  'hotmail.co': 'hotmail.com',
  'hotmail.con': 'hotmail.com',
  'yahooo.com': 'yahoo.com',
  'yaho.com': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'outlok.com': 'outlook.com',
  'outlook.con': 'outlook.com',
  'topnet.tm': 'topnet.tn',
}

/** «ali@gmial.com» → «ali@gmail.com»: the address meant, or null when the domain looks right */
export function emailSuggestion(v: string): string | null {
  const at = v.lastIndexOf('@')
  if (at < 1) return null
  const fix = DOMAIN_FIXES[v.slice(at + 1).toLowerCase()]
  return fix ? `${v.slice(0, at + 1)}${fix}` : null
}

export type EmailProblem = 'email_required' | 'email_invalid' | 'email_typo'

/** what is wrong with a cleaned e-mail, or null: empty, not an address, or a known slip in its domain */
export const emailProblem = (v: string): EmailProblem | null =>
  !v ? 'email_required' : !isEmailAddress(v) ? 'email_invalid' : emailSuggestion(v) ? 'email_typo' : null

/** a sign-up's server answer (t.err words): empty → email_required; malformed or a slip the form already pointed at → email_invalid */
export const signupEmailError = (v: string): 'email_required' | 'email_invalid' | null => {
  const p = emailProblem(v)
  return p === 'email_typo' ? 'email_invalid' : p
}
