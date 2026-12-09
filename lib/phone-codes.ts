import 'server-only'
import { createHash, randomInt, randomUUID, timingSafeEqual } from 'node:crypto'
import { cache } from 'react'
import { headers } from 'next/headers'
import { devLoginEnabled } from '@/lib/dev-login'
import { clientIpHash } from '@/lib/form-limits'
import { CODE_DIGITS, CODE_MAX_ATTEMPTS, RESEND_SECONDS, SMS_DEFAULTS, codeText, isCodeRefusal, parseWinSmsReply, segmentCount, smsEnvAllows, smsNumber, type SmsSettings } from '@/lib/sms'
import { sb } from '@/lib/supabase'

/**
 * كود SMS — الخادم: الإعدادات، الإرسال عبر WinSMS، الحدود، والتثبّت.
 *
 * الكود نفسه لا يُخزَّن: بصمته فقط. أجله دقائق، يُستعمل مرّة، وخمس محاولات تُبطله. وكلّ رسالة
 * بالفلوس: قبل ما يخرج كود نحسبو ما تحجز لهذا الرقم، لهذا العنوان، وللموقع الكلّ في النهار.
 * العدّ والكتابة في القاعدة في نفس اللحظة (السيكيوريتي، 24/11/2026): طلبات في نفس الثانية — لكود جديد
 * ولّا لتخمين كود — ما تتعدّاش الحدّ.
 * المفتاح في WINSMS_API_KEY: لا يُطبع ولا يُسجَّل ولا يظهر في أيّ خطأ.
 */

const API = 'https://www.winsmspro.com/sms/sms/api'

export const getSmsSettings = cache(async (): Promise<SmsSettings> => {
  const { data } = await sb().from('sms_settings').select('enabled, gate_estimate, sender, code_ttl_minutes, per_phone_hour, per_phone_day, per_ip_hour, daily_cap').eq('id', true).maybeSingle()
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
  // السرعة (09/12/2026، تقرير السرعة #9): كي البيئة تسمح بالرسائل (الموقع الحيّ)، عدّ النهار يبدا مع الإعدادات — كان
  // جولة ثانية بعدهم، على «ادخل» و«سجّل» وكلّ باب بالكود. العدّ ما يُستعمل كان كي الإدارة فاتحة الكود.
  const live = smsEnvAllows(process.env)
  const [settings, sent] = await Promise.all([getSmsSettings(), live ? codesToday() : Promise.resolve(0)])
  if (!settings.enabled) return null
  if (live) return sent < settings.daily_cap ? 'live' : null
  return (await onDevMachine()) ? 'dev' : null
})

/**
 * السقف اليومي توصّل: الباب يرجع لكلمة السرّ — لا شاشة تطلب كوداً لن يخرج. نفس العدّ اللي يحجز بيه الكود
 * (reserve_phone_code): الأكواد المحجوزة في 24 ساعة
 */
async function codesToday(): Promise<number> {
  const { count } = await sb().from('phone_codes').select('id', { count: 'exact', head: true }).gte('created_at', new Date(Date.now() - 24 * 3600_000).toISOString())
  return count ?? 0
}

const hashOf = (id: string, code: string): string => createHash('sha256').update(`${id}:${code}`).digest('hex')

const sameHash = (a: string, b: string): boolean => {
  const x = Buffer.from(a, 'hex')
  const y = Buffer.from(b, 'hex')
  return x.length === y.length && timingSafeEqual(x, y)
}

/** بصمة عنوان الشبكة: للحدّ، لا للتعرّف — العنوان نفسه لا يُخزَّن (نفس البصمة متاع حدود الفورمات) */
const ipHash = clientIpHash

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
  const ip = await ipHash()
  const id = randomUUID()
  const code = String(randomInt(0, 10 ** CODE_DIGITS)).padStart(CODE_DIGITS, '0')

  // الحدود تُعدّ والكود يُكتب في نفس اللحظة، طلب بعد طلب (القاعدة: reserve_phone_code). والكود الجديد
  // يُبطل ما قبله لنفس الرقم. يرجع رمز الرفض، أو لا شيء إن تحجز
  const { data: refusal, error } = await sb().rpc('reserve_phone_code', {
    p_id: id,
    p_phone: input.phone,
    p_full_name: input.fullName,
    p_email: input.email,
    p_code_hash: hashOf(id, code),
    p_ttl_minutes: settings.code_ttl_minutes,
    p_ip_hash: ip,
    p_next: input.next,
    p_locale: input.locale === 'fr' ? 'fr' : 'ar',
    p_resend_seconds: RESEND_SECONDS,
    p_per_phone_hour: settings.per_phone_hour,
    p_per_phone_day: settings.per_phone_day,
    p_per_ip_hour: settings.per_ip_hour,
    p_daily_cap: settings.daily_cap,
  })
  if (error) return { ok: false, error: 'code_send_failed' }
  if (refusal !== null) return { ok: false, error: isCodeRefusal(refusal) ? refusal : 'code_send_failed' }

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
 *
 * المحاولة تُحسب في القاعدة **قبل** المقارنة (claim_phone_code_attempt): ألف تخمين في نفس الثانية تاكل
 * خمس محاولات، موش وحدة.
 */
export async function verifyCode(id: string, code: string): Promise<PendingCode | null> {
  const { data: hash } = await sb().rpc('claim_phone_code_attempt', { p_id: id, p_max: CODE_MAX_ATTEMPTS })
  if (typeof hash !== 'string' || !/^\d+$/.test(code) || !sameHash(hash, hashOf(id, code))) return null
  // مرّة واحدة: طلبان في نفس اللحظة، واحد وحده يستهلكه
  const { data: used } = await sb().from('phone_codes').update({ used_at: new Date().toISOString() }).eq('id', id).is('used_at', null).select(PENDING).maybeSingle()
  return (used as PendingCode | null) ?? null
}
