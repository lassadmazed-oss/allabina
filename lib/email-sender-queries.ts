import 'server-only'
import { cache } from 'react'
import type { EmailLocale } from '@/lib/email-templates'
import { SENDER_TOPICS, isSenderTopic, senderFromRole, type ResolvedSender, type RoleSender, type SenderTopic } from '@/lib/email-senders'
import { sb } from '@/lib/supabase'

/** أدوار الموظّفين وإيميل كلّ واحد، بترتيبها */
export const getStaffRoleEmails = cache(async (): Promise<RoleSender[]> => {
  const { data } = await sb().from('roles').select('code, name_ar, name_fr, email').eq('kind', 'staff').order('sort')
  return (data ?? []) as RoleSender[]
})

/** كلّ حالة ← الدور اللي تخرج منو */
export const getEmailSenders = cache(async (): Promise<Record<SenderTopic, string | null>> => {
  const out = Object.fromEntries(SENDER_TOPICS.map((t) => [t, null])) as Record<SenderTopic, string | null>
  const { data } = await sb().from('email_senders').select('topic, role_code')
  for (const r of (data ?? []) as { topic: string; role_code: string | null }[]) if (isSenderTopic(r.topic)) out[r.topic] = r.role_code
  return out
})

/** المرسِل: دور مختار باليد، وإلّا دور الحالة. بلا دور ولا عنوان = null (يخرج من عنوان الصندوق) */
export async function resolveSender(input: { role?: string | null; topic?: SenderTopic | null }, locale: EmailLocale): Promise<ResolvedSender | null> {
  const code = input.role ?? (input.topic ? (await getEmailSenders())[input.topic] : null)
  if (!code) return null
  const role = (await getStaffRoleEmails()).find((r) => r.code === code)
  return senderFromRole(role, locale)
}
