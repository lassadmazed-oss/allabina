import 'server-only'
import { createHash, randomInt, randomUUID, timingSafeEqual } from 'node:crypto'
import { cache } from 'react'
import { headers } from 'next/headers'
import { devLoginEnabled } from '@/lib/dev-login'
import { sendSecretEmail, siteUrl } from '@/lib/emails'
import { accountSecretTopic } from '@/lib/email-senders'
import { fillText } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { clientIpHash } from '@/lib/form-limits'
import { CODE_DIGITS, CODE_MAX_ATTEMPTS, HIDDEN_PHONE_CODE, RESEND_SECONDS, SMS_DEFAULTS, codeText, isCodeChannel, isCodeRefusal, parseWinSmsReply, segmentCount, smsEnvAllows, smsNumber, spacedPhoneCode, type CodeChannel, type SmsSettings } from '@/lib/sms'
import { sb } from '@/lib/supabase'

/**
 * كود SMS — الخادم: الإعدادات، الإرسال عبر WinSMS، الحدود، والتثبّت.
 *
 * الكود نفسه لا يُخزَّن: بصمته فقط. أجله دقائق، يُستعمل مرّة، وخمس محاولات تُبطله. «عاود ابعث» ما يقتلش اللي قبلو
 * (10/12/2026): رسالة تجي متأخّرة تخدم ما دام كودها في وقتو (requestCode → keepEarlierCodes، verifyCode). وكلّ رسالة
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
export const onDevMachine = async (): Promise<boolean> => devLoginEnabled((await headers()).get('host'))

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

/** the one WinSMS call: the codes here, the notices in lib/sms-send.ts (the key never leaves this function) */
export async function sendViaWinSms(to: string, text: string, sender: string): Promise<{ ok: true; reference: string | null } | { ok: false; error: string }> {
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

/**
 * «نفس الطلب»: نفس الرقم، الاسم، الإيميل والوجهة — «عاود ابعث» ينسخهم كما هوما (lib/actions/phone-code.ts،
 * citizen-account.ts، send-estimate.ts). أكواد الطلب الواحد تخدم الكلّ ما دامت في وقتها.
 */
type SameRequest = { phone: string; full_name: string | null; email: string | null; next: string | null }
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- PostgREST builder without generated types
type Query = any
const sameRequest = (q: Query, r: SameRequest): Query => {
  let out: Query = q.eq('phone', r.phone)
  for (const k of ['full_name', 'email', 'next'] as const) {
    const v = r[k]
    out = v === null ? out.is(k, null) : out.eq(k, v)
  }
  return out
}

/** أكواد الطلب الواحد اللي ما زالت حيّة معاً: per_phone_hour يحدّهم، وهذا سقف ثاني */
const LIVE_MAX = 10

/**
 * رسالة متأخّرة تخدم (صاحب المشروع، 10/12/2026: «ما وصلت الكود» — WinSMS بطيء، وكلّ «عاود ابعث» كان يقتل الكود
 * اللي في الطريق). reserve_phone_code يحطّ used_at = now() على أكواد الرقم اللي ما استُعملتش، في نفس اللحظة
 * اللي يكتب فيها الجديد (created_at = now()، نفس المعاملة): هاذوما بالضبط — من نفس الطلب، وفي وقتهم — يرجعو
 * حيّين. كود استُعمل، فات وقتو، ولّا تقتل بعد دخول ناجح، عندو وقت آخر: ما يرجعش.
 */
async function keepEarlierCodes(id: string, input: CodeRequest): Promise<void> {
  const { data } = await sb().from('phone_codes').select('created_at').eq('id', id).maybeSingle()
  const at = (data?.created_at as string | undefined) ?? null
  if (!at) return
  await sameRequest(sb().from('phone_codes').update({ used_at: null }), { phone: input.phone, full_name: input.fullName, email: input.email, next: input.next })
    .eq('used_at', at)
    .neq('id', id)
    .gt('expires_at', new Date().toISOString())
}
export type CodeError = 'code_wait' | 'code_too_many' | 'code_cap' | 'code_unavailable' | 'code_send_failed'

/**
 * يطلب كوداً لرقم: يفحص الحدود، يكتب بصمته، ويبعثه. يرجع معرّف الطلب — الرقم لا يمشي في العنوان.
 * `email` (Saif 14/12/2026): the same code, on the e-mail typed with a NEW number, when the SMS does not arrive. The caller
 * checks the number is new (lib/phone-login.ts phoneKnown); here: no wait after the SMS (an e-mail costs nothing), the same
 * hourly and daily limits, the code marked `email`, and the outbox keeps the message without the code.
 */
export async function requestCode(input: CodeRequest, channel: CodeChannel = 'sms'): Promise<{ ok: true; id: string } | { ok: false; error: CodeError }> {
  if (channel === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email ?? '')) return { ok: false, error: 'code_send_failed' }
  const flow = await codeFlow()
  if (!flow) return { ok: false, error: 'code_unavailable' }
  const settings = await getSmsSettings()
  const ip = await ipHash()
  const id = randomUUID()
  const code = String(randomInt(0, 10 ** CODE_DIGITS)).padStart(CODE_DIGITS, '0')

  // الحدود تُعدّ والكود يُكتب في نفس اللحظة، طلب بعد طلب (القاعدة: reserve_phone_code). يرجع رمز الرفض، أو لا
  // شيء إن تحجز. القاعدة تُبطل أكواد الرقم اللي قبلو، وأكواد نفس الطلب ترجع (keepEarlierCodes)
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
    p_resend_seconds: channel === 'email' ? 0 : RESEND_SECONDS,
    p_per_phone_hour: settings.per_phone_hour,
    p_per_phone_day: settings.per_phone_day,
    p_per_ip_hour: settings.per_ip_hour,
    p_daily_cap: settings.daily_cap,
  })
  if (error) return { ok: false, error: 'code_send_failed' }
  if (refusal !== null) return { ok: false, error: isCodeRefusal(refusal) ? refusal : 'code_send_failed' }
  await keepEarlierCodes(id, input)
  if (channel === 'email') return mailCode(id, code, input, settings.code_ttl_minutes, flow)

  // نفس عنوان الموقع الذي تكتبه الإيميلات (lib/emails.ts → siteUrl)، بلا بروتوكول
  const host = siteUrl().replace(/^https?:\/\//, '')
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

export type PendingCode = { id: string; phone: string; full_name: string | null; email: string | null; next: string | null; locale: string; expires_at: string; used_at: string | null; attempts: number; created_at: string; channel: CodeChannel }

const PENDING = 'id, phone, full_name, email, next, locale, expires_at, used_at, attempts, created_at, channel'

/** طلب الكود كما هو — لشاشة الإدخال (الرقم يُعرض مخبّياً) ولـ«عاود ابعث» */
export async function getPendingCode(id: string): Promise<PendingCode | null> {
  const { data } = await sb().from('phone_codes').select(PENDING).eq('id', id).maybeSingle()
  if (!data) return null
  const row = data as Omit<PendingCode, 'channel'> & { channel: unknown }
  return { ...row, channel: isCodeChannel(row.channel) ? row.channel : 'sms' }
}

/**
 * The e-mailed code (14/12/2026): marked `email` before it leaves, then sent with sendSecretEmail (the outbox keeps the
 * message with «••• •••»). On the dev machine nothing leaves: the code is written to the local log and shown on the screen,
 * as for an SMS («التجارب ما تبعث حتّى رسالة»). Not sent: the code dies, and the screen says so.
 */
async function mailCode(id: string, code: string, input: CodeRequest, ttlMinutes: number, flow: 'live' | 'dev'): Promise<{ ok: true; id: string } | { ok: false; error: CodeError }> {
  const kill = async () => {
    await sb().from('phone_codes').update({ used_at: new Date().toISOString() }).eq('id', id)
  }
  const { error: marked } = await sb().from('phone_codes').update({ channel: 'email' }).eq('id', id)
  if (marked) {
    await kill()
    return { ok: false, error: 'code_send_failed' }
  }
  if (flow === 'dev') {
    await sb().from('sms_log').insert({ phone: input.phone, template: 'code', segments: 0, sender: 'email', status: 'dev', provider_ref: code })
    return { ok: true, id }
  }
  const locale = toLocale(input.locale)
  const s = getDict(locale).sms
  const notice = (shown: string) => ({
    subject: s.mailSubject,
    intro: [s.mailIntro],
    recap: [
      [s.mailCode, shown],
      [s.mailValid, fillText(s.mailValidFor, { n: ttlMinutes })],
    ] as [string, string][],
    next: [s.mailNext, s.mailNotYou],
    link: null,
  })
  const outcome = await sendSecretEmail({
    kind: 'notify.client',
    topic: accountSecretTopic('notify.client'),
    to: input.email,
    toName: input.fullName,
    locale,
    actorId: null,
    data: { company: input.fullName ?? '', notice: notice(HIDDEN_PHONE_CODE) },
    secretData: { company: input.fullName ?? '', notice: notice(spacedPhoneCode(code)) },
  })
  if (outcome !== 'sent') {
    await kill()
    return { ok: false, error: 'code_send_failed' }
  }
  return { ok: true, id }
}

/** جهاز التطوير وحده: الكود كما كُتب في السجلّ المحلّي، ليُعرض على الشاشة */
export async function devCodeFor(pending: PendingCode): Promise<string | null> {
  if ((await codeFlow()) !== 'dev') return null
  // a code's own line: a payment notice logged on the dev machine for the same phone is not a code (lib/sms-send.ts)
  const { data } = await sb().from('sms_log').select('provider_ref').eq('phone', pending.phone).eq('template', 'code').eq('status', 'dev').gte('created_at', pending.created_at).order('created_at').limit(1).maybeSingle()
  return (data?.provider_ref as string | null) ?? null
}

/**
 * يتثبّت من كود ويستهلكه. نفس الجواب («غير صالح») لطلب غير معروف، لكود خاطئ، لكود منتهٍ، ولكود
 * استُنفدت محاولاته: الشاشة لا تقول أيّها.
 *
 * الكود المكتوب يتقارن بكلّ كود حيّ من نفس الطلب (اللي على الشاشة واللي تبعثو قبلو وما زالو في وقتهم، 10/12/2026):
 * رسالة وصلت متأخّرة تخدم. والمحاولة تُحسب في القاعدة **قبل** المقارنة، على كلّ كود منهم (claim_phone_code_attempt):
 * كلّ كود يتجرّب خمس مرّات على الأكثر، كيف قبل — خمس غلطات تسكّرهم الكلّ، وألف تخمين في نفس الثانية تاكل خمسة.
 * كي يصحّ، الكود يُستهلك والباقين يموتو معاه: رسالة توصل من بعد ما تحلّ شيء.
 */
export async function verifyCode(id: string, code: string): Promise<PendingCode | null> {
  const asked = await getPendingCode(id)
  if (!asked || asked.used_at) return null
  const { data: rows } = await sameRequest(sb().from('phone_codes').select('id, channel'), asked)
    .is('used_at', null)
    .gt('expires_at', new Date().toISOString())
    .lt('attempts', CODE_MAX_ATTEMPTS)
    .order('created_at', { ascending: false })
    .limit(LIVE_MAX)
  const liveRows = (rows ?? []) as { id: string; channel: string }[]
  const live = liveRows.map((r) => r.id)
  const claimed = await Promise.all(live.map(async (cid) => ({ id: cid, hash: (await sb().rpc('claim_phone_code_attempt', { p_id: cid, p_max: CODE_MAX_ATTEMPTS })).data as unknown })))
  if (!/^\d+$/.test(code)) return null
  const hit = claimed.find((c) => typeof c.hash === 'string' && sameHash(c.hash, hashOf(c.id, code)))
  if (!hit) return null
  // مرّة واحدة: طلبان في نفس اللحظة، واحد وحده يستهلكه
  const at = new Date().toISOString()
  const { data: used } = await sb().from('phone_codes').update({ used_at: at }).eq('id', hit.id).is('used_at', null).select('id').maybeSingle()
  if (!used) return null
  // الباقين من نفس الطلب يموتو معاه (اللي على الشاشة زادة)
  const others = [...new Set([...live, id])].filter((x) => x !== hit.id)
  if (others.length > 0) await sb().from('phone_codes').update({ used_at: at }).in('id', others).is('used_at', null)
  // the code that matched says what it proved: an SMS code the phone, an e-mailed one only the mailbox
  const hitChannel = liveRows.find((r) => r.id === hit.id)?.channel
  return { ...asked, used_at: at, channel: isCodeChannel(hitChannel) ? hitChannel : 'sms' }
}
