import 'server-only'
import { sb } from '@/lib/supabase'

/**
 * One person = one e-mail for his client, company and architect spaces (owner 10/12/2026). It sits on his client file
 * (citizens.email) and on his company (suppliers.email); either one counts. None on any of them = the «أكمل إيميلك»
 * sheet in every space he opens, until he writes one (then never again).
 */
export async function personEmail(userId: string): Promise<string | null> {
  const [{ data: citizens }, { data: suppliers }] = await Promise.all([
    sb().from('citizens').select('email').eq('user_id', userId).is('deleted_at', null).limit(5),
    sb().from('suppliers').select('email').eq('user_id', userId).limit(5),
  ])
  const all = [...((citizens ?? []) as { email: string | null }[]), ...((suppliers ?? []) as { email: string | null }[])]
  return all.map((r) => (r.email ?? '').trim()).find(Boolean) || null
}

/** Writes it on every file of his that has none; a file that already has one keeps it. False when a write failed. */
export async function fillPersonEmail(userId: string, email: string): Promise<boolean> {
  const empty = 'email.is.null,email.eq.'
  const [a, b] = await Promise.all([
    sb().from('citizens').update({ email }).eq('user_id', userId).is('deleted_at', null).or(empty),
    sb().from('suppliers').update({ email }).eq('user_id', userId).or(empty),
  ])
  if (a.error) console.error('person email citizen', a.error.message)
  if (b.error) console.error('person email supplier', b.error.message)
  return !a.error && !b.error
}
