import 'server-only'
import { createHash, randomInt, randomUUID, timingSafeEqual } from 'node:crypto'
import { cache } from 'react'
import { headers } from 'next/headers'
import { devLoginEnabled } from '@/lib/dev-login'
import { CODE_DIGITS, CODE_MAX_ATTEMPTS, SMS_DEFAULTS, codeRefusal, codeText, parseWinSmsReply, segmentCount, smsEnvAllows, smsNumber, type SmsSettings } from '@/lib/sms'
import { sb } from '@/lib/supabase'

/**
 * كود SMS — الخادم: الإعدادات، الإرسال عبر WinSMS، الحدود، والتثبّت.
 *
 * الكود نفسه لا يُخزَّن: بصمته فقط. أجله دقائق، يُستعمل مرّة، وخمس محاولات خاطئة تُبطله. وكلّ رسالة
 * بالفلوس: قبل ما يخرج كود نحسبو ما خرج لهذا الرقم، لهذا العنوان، وللموقع الكلّ في النهار.
 * المفتاح في WINSMS_API_KEY: لا يُطبع ولا يُسجَّل ولا يظهر في أيّ خطأ.
 */

const API = 'https://www.winsmspro.com/sms/sms/api'

export const getSmsSettings = cache(async (): Promise<SmsSettings> => {
  const { data } = await sb().from('sms_settings').select('enabled, gate_estimate, gate_choices, sender, code_ttl_minutes, per_phone_hour, per_phone_day, per_ip_hour, daily_cap').eq('id', true).maybeSingle()
  return data ? (data as SmsSettings) : SMS_DEFAULTS
})

/**
 * جهاز التطوير (نفس أقفال الدخول السريع: وضع التطوير، قاعدة محلّية، وطلب جاء على localhost): الكود يبان
 * على الشاشة ولا تخرج رسالة — «التجارب ما تبعث حتّى رسالة».
 */
const onDevMachine = async (): Promise<boolean> => devLoginEnabled((await headers()).get('host'))

/**
 * هل الدخول بالكود متاح الآن؟ live: الإدارة فتحته والبيئة تسمح (رسالة حقيقية) · dev: مفتوح على جهاز
 * التطوير (بلا رسالة) · null: مسكّر — الباب يرجع للتسجيل بكلمة السرّ كما كان.
 */
export const codeFlow = cache(async (): Promise<'live' | 'dev' | null> => {
  const settings = await getSmsSettings()
  if (!settings.enabled) return null
  if (smsEnvAllows(process.env)) {
    // السقف اليومي توصّل: الباب يرجع لكلمة السرّ — لا شاشة تطلب كوداً لن يخرج
    const { count } = await sb().from('sms_log').select('id', { count: 'exact', head: true }).eq('status', 'sent').gte('created_at', new Date(Date.now() - 24 * 3600_000).toISOString())
    return (count ?? 0) < settings.daily_cap ? 'live' : null
  }
  return (await onDevMachine()) ? 'dev' : null
})

const hashOf = (id: string, code: string): string => createHash('sha256').update(`${id}:${code}`).digest('hex')

const sameHash = (a: string, b: string): boolean => {
  const x = Buffer.from(a, 'hex')
  const y = Buffer.from(b, 'hex')
  return x.length === y.length && timingSafeEqual(x, y)
}

/** بصمة عنوان الشبكة: للحدّ، لا للتعرّف — العنوان نفسه لا يُخزَّن */
async function ipHash(): Promise<string | null> {
  const forwarded = (await headers()).get('x-forwarded-for') ?? ''
  const ip = forwarded.split(',')[0]?.trim()
  return ip ? createHash('sha256').update(`${ip}:${process.env.SUPABASE_SECRET_KEY ?? ''}`).digest('hex') : null
}

const scrub = (text: string, key: string): string => (key ? text.split(key).join('[api_key]') : text)

async function sendViaWinSms(to: string, text: string, sender: string): Promise<{ ok: true; reference: string | null } | { ok: false; error: string }> {
  const key = process.env.WINSMS_API_KEY ?? ''
  const url = new URL(API)
  url.searchParams.set('action', 'send-sms')
  url.searchParams.set('api_key', key)
  url.searchParams.set('to', to)
  url.searchParams.set('from', sender)
  url.searchParams.set('sms', text)
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000), cache: 'no-store' })
    const raw = (await res.text()).slice(0, 500)
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` }
    const reply = parseWinSmsReply(raw)
    return reply.ok ? reply : { ok: false, error: scrub(reply.error, key).slice(0, 200) }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? scrub(e.message, key).slice(0, 200) : 'network' }
  }
}

export type CodeRequest = { phone: string; fullName: string | null; email: string | null; next: string | null; locale: string }
export type CodeError = 'code_wait' | 'code_too_many' | 'code_cap' | 'code_unavailable' | 'code_send_failed'

/** يطلب كوداً لرقم: يفحص الحدود، يكتب بصمته، ويبعثه. يرجع معرّف الطلب — الرقم لا يمشي في العنوان */
export async function requestCode(input: CodeRequest): Promise<{ ok: true; id: string } | { ok: false; error: CodeError }> {
  const flow = await codeFlow()
  if (!flow) return { ok: false, error: 'code_unavailable' }
  const settings = await getSmsSettings()
  const now = Date.now()
  const hourAgo = new Date(now - 3600_000).toISOString()
  const dayAgo = new Date(now - 24 * 3600_000).toISOString()
  const ip = await ipHash()

  const [{ data: mine }, { count: ipHour }, { count: today }] = await Promise.all([
    sb().from('phone_codes').select('created_at').eq('phone', input.phone).gte('created_at', dayAgo).order('created_at', { ascending: false }),
    ip ? sb().from('phone_codes').select('id', { count: 'exact', head: true }).eq('ip_hash', ip).gte('created_at', hourAgo) : Promise.resolve({ count: 0 }),
    sb().from('sms_log').select('id', { count: 'exact', head: true }).eq('status', 'sent').gte('created_at', dayAgo),
  ])
  const stamps = ((mine ?? []) as { created_at: string }[]).map((r) => new Date(r.created_at).getTime())
  const refusal = codeRefusal(
    { phoneLastSeconds: stamps.length ? Math.floor((now - stamps[0]) / 1000) : null, phoneHour: stamps.filter((s) => s >= now - 3600_000).length, phoneDay: stamps.length, ipHour: ipHour ?? 0, today: today ?? 0 },
    settings
  )
  if (refusal) return { ok: false, error: refusal }

  const id = randomUUID()
  const code = String(randomInt(0, 10 ** CODE_DIGITS)).padStart(CODE_DIGITS, '0')
  // كود جديد يُبطل ما قبله لنفس الرقم
  await sb().from('phone_codes').update({ used_at: new Date(now).toISOString() }).eq('phone', input.phone).is('used_at', null)
  const { error } = await sb().from('phone_codes').insert({
    id,
    phone: input.phone,
    full_name: input.fullName,
    email: input.email,
    code_hash: hashOf(id, code),
    expires_at: new Date(now + settings.code_ttl_minutes * 60_000).toISOString(),
    ip_hash: ip,
    next: input.next,
    locale: input.locale === 'fr' ? 'fr' : 'ar',
  })
  if (error) return { ok: false, error: 'code_send_failed' }

  // نفس عنوان الموقع الذي تكتبه الإيميلات (lib/emails.ts → siteUrl)، بلا بروتوكول
  const host = (process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || 'https://www.allabina.site').replace(/^https?:\/\//, '').replace(/\/+$/, '')
  const text = codeText(code, input.locale, host)
  const log = { phone: input.phone, template: 'code', segments: segmentCount(text), sender: settings.sender }
  if (flow === 'dev') {
    // جهاز التطوير: لا رسالة. الكود يُكتب في سجلّ القاعدة المحلّية ليُعرض على شاشة الكود
    await sb().from('sms_log').insert({ ...log, status: 'dev', provider_ref: code })
    return { ok: true, id }
  }
  const to = smsNumber(input.phone)
  const sent = to ? await sendViaWinSms(to, text, settings.sender) : ({ ok: false, error: 'bad number' } as const)
  await sb().from('sms_log').insert(sent.ok ? { ...log, status: 'sent', provider_ref: sent.reference } : { ...log, status: 'failed', error: sent.error })
  if (!sent.ok) {
    // ما خرجتش: الكود لا يبقى صالحاً، وصاحبه يعاود
    await sb().from('phone_codes').update({ used_at: new Date().toISOString() }).eq('id', id)
    return { ok: false, error: 'code_send_failed' }
  }
  return { ok: true, id }
}

export type PendingCode = { id: string; phone: string; full_name: string | null; email: string | null; next: string | null; locale: string; expires_at: string; used_at: string | null; attempts: number; created_at: string }

const PENDING = 'id, phone, full_name, email, next, locale, expires_at, used_at, attempts, created_at'

/** طلب الكود كما هو — لشاشة الإدخال (الرقم يُعرض مخبّياً) ولـ«عاود ابعث» */
export async function getPendingCode(id: string): Promise<PendingCode | null> {
  const { data } = await sb().from('phone_codes').select(PENDING).eq('id', id).maybeSingle()
  return (data as PendingCode | null) ?? null
}

/** جهاز التطوير وحده: الكود كما كُتب في السجلّ المحلّي، ليُعرض على الشاشة */
export async function devCodeFor(pending: PendingCode): Promise<string | null> {
  if ((await codeFlow()) !== 'dev') return null
  const { data } = await sb().from('sms_log').select('provider_ref').eq('phone', pending.phone).eq('status', 'dev').gte('created_at', pending.created_at).order('created_at').limit(1).maybeSingle()
  return (data?.provider_ref as string | null) ?? null
}

/**
 * يتثبّت من كود ويستهلكه. نفس الجواب («غير صالح») لطلب غير معروف، لكود خاطئ، لكود منتهٍ، ولكود
 * استُنفدت محاولاته: الشاشة لا تقول أيّها.
 */
export async function verifyCode(id: string, code: string): Promise<PendingCode | null> {
  const pending = await getPendingCode(id)
  if (!pending || pending.used_at || new Date(pending.expires_at).getTime() < Date.now() || pending.attempts >= CODE_MAX_ATTEMPTS) return null
  const { data: secret } = await sb().from('phone_codes').select('code_hash').eq('id', id).maybeSingle()
  if (!secret || !/^\d+$/.test(code) || !sameHash(secret.code_hash as string, hashOf(id, code))) {
    await sb().from('phone_codes').update({ attempts: pending.attempts + 1 }).eq('id', id)
    return null
  }
  // مرّة واحدة: طلبان في نفس اللحظة، واحد وحده يستهلكه
  const { data: used } = await sb().from('phone_codes').update({ used_at: new Date().toISOString() }).eq('id', id).is('used_at', null).select('id').maybeSingle()
  return used ? pending : null
}
