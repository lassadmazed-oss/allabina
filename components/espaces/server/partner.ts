import 'server-only'
import { normalizePhone } from '@/lib/citizens'
import { notifyUser } from '@/lib/notify-user'
import { sb } from '@/lib/supabase'

/**
 * Server-only helpers for the partner space's actions (V4, agent 2). The partner space never reads the clients'
 * tables (§10.3, tests/citizens.test.ts): what it needs from that side is done here and gives nothing back.
 */

/** A Tunisian number (8 digits) from what the partner typed, or null */
export function phoneOf(input: string): string | null {
  return normalizePhone(input)
}

/**
 * The client hears that a partner answered their request in the platform (`lead_replied`). Looks up the client's
 * account from the request's client id and sends the notification; returns nothing, so no client data reaches the
 * partner. The notification itself never fails the reply (notifyUser swallows its errors).
 */
export async function notifyLeadReplied(lead: { citizen_id: string | null }, supplierId: string, reply: { price: number | null; delay: number | null }): Promise<void> {
  if (!lead.citizen_id) return
  const [{ data: client }, { data: company }] = await Promise.all([
    sb().from('citizens').select('user_id').eq('id', lead.citizen_id).maybeSingle(),
    sb().from('suppliers').select('company_name').eq('id', supplierId).maybeSingle(),
  ])
  if (!client?.user_id) return
  await notifyUser(
    client.user_id as string,
    'lead_replied',
    { company: company?.company_name ?? null, ...(reply.price !== null ? { price: reply.price } : {}), ...(reply.delay !== null ? { delay_days: reply.delay } : {}) },
    '/citoyen/projet',
  )
}
