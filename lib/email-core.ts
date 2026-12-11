/**
 * الإيميل — النقل: من أين يُبعث، وبأيّ طلب. دوالّ صافية تُختبر بلا شبكة.
 *
 * «اعمل الايميل … مهمّ جدّاً: كلّهم نورمالمون عندهم لي ايميل خاطر نتعاملو مع البروفيسيونال»
 * (صاحب المشروع، 19/11/2026). ثمّ أعطى العنوان: contact@allabina.site — صندوق بريد النطاق نفسه.
 *
 * ثلاث طرق، تُختار بمتغيّرات البيئة. السرّ (كلمة سرّ الصندوق أو مفتاح المزوّد) لا يُكتب في
 * الشفرة ولا في القاعدة، ويكتبه صاحب المشروع بنفسه:
 *
 *   EMAIL_PROVIDER=smtp   البعث من صندوق بريد موجود (SMTP) — لا حساب جديد ولا سجلّات DNS:
 *     SMTP_HOST · SMTP_PORT (465 افتراضياً) · SMTP_USER · SMTP_PASSWORD
 *   EMAIL_PROVIDER=brevo | resend   مزوّد بعث عبر واجهته:
 *     EMAIL_API_KEY
 *   EMAIL_FROM   «اللَّبنة <contact@allabina.site>» — وفي SMTP، إن لم يُكتب فهو عنوان الصندوق
 *
 * ما دام شيء ناقصاً فالإيميل «غير مهيّأ»: الرسائل تُسجَّل ولا تُبعث، ولا شيء ينكسر.
 */

export const EMAIL_PROVIDERS = ['smtp', 'brevo', 'resend'] as const
export type EmailProvider = (typeof EMAIL_PROVIDERS)[number]

export type EmailAddress = { name: string; email: string }
/** `fallback`: الصندوق (SMTP) كي المزوّد يرفض قبل ما يبعث — حدّ النهار، مفتاح غالط (Resend، 11/12/2026) */
export type ApiEmailConfig = { provider: 'brevo' | 'resend'; apiKey: string; from: EmailAddress; fallback?: SmtpEmailConfig }
export type SmtpEmailConfig = { provider: 'smtp'; host: string; port: number; user: string; password: string; from: EmailAddress }
export type EmailConfig = ApiEmailConfig | SmtpEmailConfig
/** `from`: عنوان الدور الذي يبعث (commercial@، finance@…)؛ غائب = عنوان الصندوق نفسه */
export type EmailMessage = { to: { email: string; name?: string | null }; subject: string; text: string; html: string; replyTo?: string | null; from?: EmailAddress | null }

const ADDRESS = /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/
export const isEmail = (v: string | null | undefined): v is string => typeof v === 'string' && v.length <= 254 && ADDRESS.test(v)

const domainOf = (email: string): string => email.slice(email.lastIndexOf('@') + 1).toLowerCase()

/**
 * المرسِل الفعلي: عنوان الدور إن كان من نفس نطاق الصندوق، وإلّا عنوان الصندوق. عنوان من نطاق آخر
 * يُرفض عند المزوّد أو يطيح في الـspam، فلا يُجرَّب أصلاً.
 */
export function senderOf(config: { from: EmailAddress }, message: Pick<EmailMessage, 'from'>): EmailAddress {
  const from = message.from
  return from && isEmail(from.email) && domainOf(from.email) === domainOf(config.from.email) ? { name: from.name || config.from.name, email: from.email } : config.from
}

/** نفس نطاق عنوان الصندوق؟ للشاشة: تنبّه قبل ما يُحفظ عنوان ما يخرجش */
export const sameDomain = (a: string, b: string): boolean => isEmail(a) && isEmail(b) && domainOf(a) === domainOf(b)

/** رأس List-Unsubscribe (RFC 2369): يرفع الثقة عند Gmail/Outlook ويقلّل الـspam. mailto للصندوق المُرسِل، بلا مسار جديد. */
export const listUnsubscribe = (sender: EmailAddress): string => `<mailto:${sender.email}?subject=unsubscribe>`

/** الاسم الذي يراه الشريك بجانب العنوان حين لا يُكتب اسم في EMAIL_FROM: «الميل يجيه من اللَّبنة» */
export const DEFAULT_SENDER_NAME = 'اللَّبنة — AL LABINA'

/** «الاسم <عنوان>» أو العنوان وحده ← اسم وعنوان. غير الصالح = null */
export function parseFrom(raw: string | null | undefined): EmailAddress | null {
  const text = (raw ?? '').trim()
  const named = text.match(/^(.*)<([^<>]+)>$/)
  const email = (named ? named[2] : text).trim()
  if (!isEmail(email)) return null
  const name = named ? named[1].trim().replace(/^"|"$/g, '') : ''
  return { name: name || DEFAULT_SENDER_NAME, email }
}

const HOSTNAME = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i
/** المنفذان المشفَّران وحدهما: 465 (TLS من أوّل لحظة) أو 587 (STARTTLS). لا بعث بلا تشفير */
export const SMTP_PORTS = [465, 587] as const

/** الصندوق (SMTP) من البيئة؛ null = ناقص */
function smtpConfig(env: Record<string, string | undefined>): SmtpEmailConfig | null {
  const host = (env.SMTP_HOST ?? '').trim()
  const port = Number.parseInt((env.SMTP_PORT ?? '465').trim(), 10)
  const user = (env.SMTP_USER ?? '').trim()
  const password = env.SMTP_PASSWORD ?? ''
  const from = parseFrom(env.EMAIL_FROM) ?? parseFrom(user)
  if (!HOSTNAME.test(host) || !(SMTP_PORTS as readonly number[]).includes(port) || !user || !password || !from) return null
  return { provider: 'smtp', host, port, user, password, from }
}

/**
 * الإعداد من البيئة؛ null = غير مهيّأ.
 * مزوّد بواجهته (Resend، 11/12/2026: الإيميلات من صندوق Hostinger تطيح في الـspam): المرسِل EMAIL_FROM، وإلّا
 * عنوان الصندوق. ما دام المفتاح ما تحطّش، الصندوق يكمّل يبعث؛ وكي يكون، الصندوق يقعد بديل كي المزوّد يرفض.
 */
export function emailConfig(env: Record<string, string | undefined>): EmailConfig | null {
  const provider = (env.EMAIL_PROVIDER ?? 'brevo').trim().toLowerCase()
  const smtp = smtpConfig(env)
  if (provider === 'smtp') return smtp
  if (provider !== 'brevo' && provider !== 'resend') return null
  const apiKey = (env.EMAIL_API_KEY ?? '').trim()
  const from = parseFrom(env.EMAIL_FROM) ?? smtp?.from ?? null
  if (!apiKey || !from) return smtp
  return { provider, apiKey, from, ...(smtp ? { fallback: smtp } : {}) }
}

/**
 * المزوّد رفض الرسالة قبل ما يبعثها (المفتاح، الدومين، حدّ النهار ولّا الثانية): تنجم تخرج من الصندوق بلا خوف
 * من رسالة مكرّرة. انقطاع ولّا 5xx: موش هنا — الرسالة تنجم تكون خرجت.
 */
export const refusedBeforeSending = (status: number | undefined): boolean => status === 401 || status === 403 || status === 429

/** سطر واضح في logs متاع Vercel كي المزوّد يرفض (بلا مفتاح، بلا عنوان) */
export function refusalLog(provider: 'brevo' | 'resend', error: string, fallback: boolean): string {
  const why = error.startsWith('HTTP 429') ? 'limit reached (free plan: 100/day)' : error.startsWith('HTTP 401') || error.startsWith('HTTP 403') ? 'key or domain refused' : 'refused'
  return `[email] ${provider} ${why}: ${error.slice(0, 160)}${fallback ? ' — sent through SMTP instead' : ''}`
}

// ── SMTP: ما يُعطى لمكتبة البعث ──

/** مهلة كلّ مرحلة من الاتّصال: الصفحة لا تنتظر صندوق بريد لا يجيب */
export const SMTP_TIMEOUT_MS = 8000

export function smtpOptions(config: SmtpEmailConfig) {
  return {
    host: config.host,
    port: config.port,
    // 465: مشفَّر من أوّل لحظة؛ 587: يبدأ عادياً ثمّ يُلزَم بالتشفير قبل أيّ دخول
    secure: config.port === 465,
    requireTLS: config.port !== 465,
    auth: { user: config.user, pass: config.password },
    connectionTimeout: SMTP_TIMEOUT_MS,
    greetingTimeout: SMTP_TIMEOUT_MS,
    socketTimeout: SMTP_TIMEOUT_MS,
  }
}

export function smtpMail(config: SmtpEmailConfig, message: EmailMessage) {
  const replyTo = isEmail(message.replyTo) ? message.replyTo : null
  const from = senderOf(config, message)
  return {
    from: { name: from.name, address: from.email },
    to: message.to.name ? { name: message.to.name, address: message.to.email } : message.to.email,
    subject: message.subject,
    text: message.text,
    html: message.html,
    headers: { 'List-Unsubscribe': listUnsubscribe(from) },
    ...(replyTo ? { replyTo } : {}),
  }
}

// ── المزوّدان بواجهتهما ──

export type EmailRequest = { url: string; init: { method: 'POST'; headers: Record<string, string>; body: string } }

/** الطلب كما يريده كلّ مزوّد. المفتاح في الرأس وحده: لا يُكتب في عنوان ولا في جسم */
export function buildRequest(config: ApiEmailConfig, message: EmailMessage): EmailRequest {
  const replyTo = isEmail(message.replyTo) ? message.replyTo : null
  const sender = senderOf(config, message)
  if (config.provider === 'resend') {
    return {
      url: 'https://api.resend.com/emails',
      init: {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: `${sender.name} <${sender.email}>`,
          to: [message.to.email],
          subject: message.subject,
          html: message.html,
          text: message.text,
          headers: { 'List-Unsubscribe': listUnsubscribe(sender) },
          ...(replyTo ? { reply_to: replyTo } : {}),
        }),
      },
    }
  }
  return {
    url: 'https://api.brevo.com/v3/smtp/email',
    init: {
      method: 'POST',
      headers: { 'api-key': config.apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: sender.name, email: sender.email },
        to: [{ email: message.to.email, ...(message.to.name ? { name: message.to.name } : {}) }],
        subject: message.subject,
        htmlContent: message.html,
        textContent: message.text,
        headers: { 'List-Unsubscribe': listUnsubscribe(sender) },
        ...(replyTo ? { replyTo: { email: replyTo } } : {}),
      }),
    },
  }
}

/** معرّف الرسالة في جواب المزوّد (للتتبّع عنده)، إن وُجد */
export function providerMessageId(provider: 'brevo' | 'resend', json: unknown): string | null {
  if (!json || typeof json !== 'object') return null
  const value = (json as Record<string, unknown>)[provider === 'resend' ? 'id' : 'messageId']
  return typeof value === 'string' && value ? value.slice(0, 200) : null
}

/** سبب الفشل كما يُحفظ: رقم الحالة وأوّل الجواب، بلا مفتاح ولا رأس */
export const failureText = (status: number, body: string): string => `HTTP ${status}: ${body.replace(/\s+/g, ' ').trim().slice(0, 240)}`

/**
 * سبب فشل SMTP كما يُحفظ: رمز الخطأ وجواب الخادم — لا الأمر الذي أُرسل (قد يحمل الدخول).
 * `final`: انقطاع أو مهلة بعد بدء البعث — الخادم قد يكون قبل الرسالة، فلا تُعاد وحدها
 * (إعادتها قد توصل نفس الرسالة مرّتين).
 */
export function smtpFailure(cause: unknown): { error: string; final: boolean } {
  const e = (cause && typeof cause === 'object' ? cause : {}) as { code?: unknown; responseCode?: unknown; response?: unknown; name?: unknown }
  const code = typeof e.code === 'string' ? e.code : typeof e.name === 'string' ? e.name : 'SMTP'
  const status = typeof e.responseCode === 'number' ? ` ${e.responseCode}` : ''
  const reply = typeof e.response === 'string' ? `: ${e.response.replace(/\s+/g, ' ').trim().slice(0, 200)}` : ''
  const final = ['ETIMEDOUT', 'ESOCKET', 'ECONNECTION', 'ECONNRESET', 'AbortError', 'TimeoutError'].includes(code) && status === ''
  return { error: `SMTP ${code}${status}${reply}`, final }
}
