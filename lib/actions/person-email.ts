'use server'

import { audit } from '@/lib/audit'
import { requireSession } from '@/lib/auth'
import { cleanEmail, emailProblem, emailSuggestion, type EmailProblem } from '@/lib/email-check'
import { toLocale } from '@/lib/i18n'
import { fillPersonEmail, personEmail } from '@/lib/person-email'

export type PersonEmailState = { ok?: boolean; error?: EmailProblem | 'generic'; email?: string; suggestion?: string }

/**
 * «أكمل إيميلك» (owner 10/12/2026: «a FORCED popup to fill the email, cannot get past it; once filled, never show it
 * again»): the e-mail goes on every file of the person that has none (client, company). The team never sees the sheet.
 */
export async function savePersonEmailAction(_prev: PersonEmailState, form: FormData): Promise<PersonEmailState> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSession(locale)
  if (session.kind === 'staff') return { error: 'generic' }
  const email = cleanEmail(form.get('email'))
  const problem = emailProblem(email)
  if (problem) return { error: problem, email, suggestion: emailSuggestion(email) ?? undefined }
  // written meanwhile (another tab, the team): nothing to do
  if (await personEmail(session.userId)) return { ok: true }
  if (!(await fillPersonEmail(session.userId, email))) return { error: 'generic', email }
  await audit(session, 'person.email', 'user', session.userId, { after: { email } })
  return { ok: true }
}
