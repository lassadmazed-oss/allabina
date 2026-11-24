/**
 * الرسائل القصيرة — الجزء النقيّ (بلا قاعدة ولا شبكة): نصّ الكود، كم جزءاً يكلّف، وهل يُسمح بالإرسال.
 *
 * صاحب المشروع (23/11/2026): «نطلبو منه اسمه ورقم التليفون … يولّي عنده كونت … نتبعوه من أوّل لحظة»، ثمّ
 * «حتّى أنا نمشي في الـSMS … يخدم على WinSMS … خلّي يجينا باسم المزاد، ومن بعد ناخذو الـID متاع اللَّبنة».
 * كلّ رسالة بالفلوس: النصّ جزء واحد، والإرسال مسكّر ما لم تفتحه الإدارة والبيئة معاً.
 */

export const CODE_DIGITS = 6
export const CODE_MAX_ATTEMPTS = 5
/** بين كود وكود لنفس الرقم: «عاود ابعث» بعد دقيقة */
export const RESEND_SECONDS = 60

/** الرقم كما يطلبه المزوّد: 216 ثمّ الأرقام الثمانية */
export const smsNumber = (phone: string): string | null => (/^\d{8}$/.test(phone) ? `216${phone}` : null)

/** الحروف التي يقبلها المزوّد في الصيغة العادية؛ ما عداها (العربية) يحوّل الرسالة إلى يونيكود */
const PLAIN_CHARS = /^[A-Za-z0-9èéàù%@"'()_\-./:,;<=>?!&$ \n]*$/
export const isPlain = (text: string): boolean => PLAIN_CHARS.test(text)

/** كم جزءاً يكلّف النصّ: 160 حرفاً للعادي، 70 لليونيكود */
export function segmentCount(text: string): number {
  const len = [...text].length
  if (len === 0) return 0
  if (isPlain(text)) {
    const accented = /[èéàù]/.test(text)
    const first = accented ? 155 : 160
    const next = accented ? 149 : 153
    return len <= first ? 1 : 1 + Math.ceil((len - first) / next)
  }
  return len <= 70 ? 1 : 1 + Math.ceil((len - 70) / 67)
}

/**
 * نصّ الكود: قصير، جزء واحد في اللغتين، ولا معطى شخصي فيه. السطر الثاني (@النطاق #الكود) يخلّي
 * المتصفّح يقترح الكود وحدو في الخانة (WebOTP) على التليفونات التي تعرفه.
 */
export function codeText(code: string, locale: string, host: string): string {
  const head = locale === 'fr' ? `AL LABINA: votre code ${code}` : `اللبنة: الكود متاعك ${code}`
  return host ? `${head}\n@${host} #${code}` : head
}

/**
 * هل يُسمح بالإرسال الفعلي في هذه البيئة؟ قرار صريح وحده: SMS_ENABLED=true ومفتاح المزوّد موجود.
 * بلا قرار لا تخرج رسالة — لا من حاسوب، لا من سكربت، ولا من نسخة معاينة.
 */
export function smsEnvAllows(env: Record<string, string | undefined>): boolean {
  const flag = (env.SMS_ENABLED ?? '').trim().toLowerCase()
  return (flag === 'true' || flag === '1') && !!(env.WINSMS_API_KEY ?? '').trim()
}

export type ProviderReply = { ok: true; reference: string | null } | { ok: false; error: string }

/** ردّ WinSMS: JSON فيه code = ok، وإلّا رسالة الخطأ */
export function parseWinSmsReply(raw: string): ProviderReply {
  let j: Record<string, unknown>
  try {
    j = JSON.parse(raw) as Record<string, unknown>
  } catch {
    return { ok: false, error: `unreadable reply: ${raw.slice(0, 80)}` }
  }
  const code = String(j.code ?? '').toLowerCase()
  if (code !== 'ok') return { ok: false, error: String(j.message ?? j.error ?? `code=${code || '?'}`) }
  return { ok: true, reference: j.reference != null ? String(j.reference) : null }
}

/** الرقم مخبّي للشاشة: أوّل رقمين وآخر ثلاثة */
export const maskPhone = (phone: string): string => (/^\d{8}$/.test(phone) ? `${phone.slice(0, 2)} ••• ${phone.slice(5)}` : '•••')

export type SmsSettings = {
  enabled: boolean
  /**
   * الاسم والرقم قبل التقدير **وقبل الاختيار من الكاتالوج** — مفتاح واحد. الاختيار دخل أوّلاً بمفتاح وحده
   * (gate_choices، 23/11/2026) ثمّ قال صاحب المشروع «اربطو بمفتاح التقدير» (24/11/2026): العمود باقٍ في
   * القاعدة بلا قارئ (النسخة السابقة تقرؤه عند الرجوع إليها).
   */
  gate_estimate: boolean
  sender: string
  code_ttl_minutes: number
  per_phone_hour: number
  per_phone_day: number
  per_ip_hour: number
  daily_cap: number
}

export const SMS_DEFAULTS: SmsSettings = { enabled: false, gate_estimate: false, sender: 'MAZED', code_ttl_minutes: 10, per_phone_hour: 3, per_phone_day: 6, per_ip_hour: 10, daily_cap: 100 }

export const SENDER_PATTERN = /^[A-Za-z0-9 ]{3,11}$/

export type LimitCounts = { phoneLastSeconds: number | null; phoneHour: number; phoneDay: number; ipHour: number; today: number }

/**
 * هل يخرج كود جديد؟ يرجع رمز الرفض، أو null. الترتيب: الانتظار بين كودين، ثمّ حدود الرقم، ثمّ عنوان
 * الشبكة، ثمّ السقف اليومي للموقع — الأخصّ أوّلاً، حتّى يقرأ صاحبه الجواب الذي يخصّه.
 */
export function codeRefusal(counts: LimitCounts, s: SmsSettings): 'code_wait' | 'code_too_many' | 'code_cap' | null {
  if (counts.phoneLastSeconds !== null && counts.phoneLastSeconds < RESEND_SECONDS) return 'code_wait'
  if (counts.phoneHour >= s.per_phone_hour || counts.phoneDay >= s.per_phone_day) return 'code_too_many'
  if (counts.ipHour >= s.per_ip_hour) return 'code_too_many'
  if (counts.today >= s.daily_cap) return 'code_cap'
  return null
}

/**
 * باب الحريف: مع الكود «ادخل برقمك»، وبلاه التسجيل بكلمة السرّ كما كان. الوجهة تمشي معه.
 * نفس الدالّة للمحاكي، لشريط الكاتالوج ولصفحة الدخول.
 */
export const clientDoor = (locale: string, next: string, withCode: boolean): string =>
  `/${locale}/citoyen/${withCode ? 'entrer' : 'inscription'}${next ? `?next=${encodeURIComponent(next)}` : ''}`
