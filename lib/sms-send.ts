import 'server-only'
import { normalizePhone } from '@/lib/citizens'
import { getSmsSettings, onDevMachine, sendViaWinSms } from '@/lib/phone-codes'
import { segmentCount, smsEnvAllows, smsNumber } from '@/lib/sms'
import { sb } from '@/lib/supabase'

/**
 * A notice by SMS (owner 10/12/2026: «after payment they should get SMS and the email»). The same rules as the codes
 * (lib/phone-codes.ts), the same sender:
 * - sms_settings.enabled off → no SMS at all;
 * - the site may really send (SMS_ENABLED and the provider key, lib/sms.ts smsEnvAllows) → one WinSMS call, the one the
 *   codes use (sendViaWinSms), from the sender name in the settings;
 * - the dev machine (quick-login locks: dev mode, local database, localhost) → nothing leaves, one «dev» line in the log;
 * - anything else (a preview, a script) → nothing.
 * Every message sent or failed is one line in sms_log, so /admin/sms shows it. One event, one message: `dedupeKey`
 * (a unique column, 20270417110000) — the same payment never texts twice.
 * Never throws: a payment is recorded before this runs, and an SMS that fails says so in the log, nothing more.
 */

export const NOTICE_TEMPLATES = ['payment_client', 'payment_pack', 'payment_partner'] as const
export type NoticeTemplate = (typeof NOTICE_TEMPLATES)[number]
export type NoticeOutcome = 'sent' | 'failed' | 'dev' | 'off' | 'no_phone' | 'duplicate'

/** how a notice goes out now: a real SMS, a log line on the dev machine, or none (SMS off) */
export async function noticeFlow(): Promise<'live' | 'dev' | null> {
  const settings = await getSmsSettings()
  if (!settings.enabled) return null
  if (smsEnvAllows(process.env)) return 'live'
  return (await onDevMachine()) ? 'dev' : null
}

export async function sendNoticeSms(input: { phone: string | null | undefined; text: string; template: NoticeTemplate; dedupeKey: string }): Promise<NoticeOutcome> {
  try {
    const flow = await noticeFlow()
    if (!flow) return 'off'
    const phone = input.phone ? normalizePhone(input.phone) : null
    if (!phone) return 'no_phone'
    const { data: seen } = await sb().from('sms_log').select('id').eq('dedupe_key', input.dedupeKey).limit(1).maybeSingle()
    if (seen) return 'duplicate'
    const settings = await getSmsSettings()
    const log = { phone, template: input.template, segments: segmentCount(input.text), sender: settings.sender, dedupe_key: input.dedupeKey }
    if (flow === 'dev') {
      const { error } = await sb().from('sms_log').insert({ ...log, status: 'dev' })
      return error ? (error.code === '23505' ? 'duplicate' : 'failed') : 'dev'
    }
    const to = smsNumber(phone)
    const sent = to ? await sendViaWinSms(to, input.text, settings.sender) : ({ ok: false, error: 'bad number' } as const)
    await sb().from('sms_log').insert(sent.ok ? { ...log, status: 'sent', provider_ref: sent.reference } : { ...log, status: 'failed', error: sent.error })
    return sent.ok ? 'sent' : 'failed'
  } catch {
    return 'failed'
  }
}
