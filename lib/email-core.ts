/**
 * الإيميل — النقل: من أين يُبعث، وبأيّ طلب. دوالّ صافية تُختبر بلا شبكة.
 *
 * «اعمل الايميل … مهمّ جدّاً: كلّهم نورمالمون عندهم لي ايميل خاطر نتعاملو مع البروفيسيونال»
 * (صاحب المشروع، 19/11/2026).
 *
 * المزوّد يُختار بمتغيّرات البيئة، ومفتاحه لا يُكتب في الشفرة ولا في القاعدة:
 *   EMAIL_PROVIDER   brevo (الافتراضي) أو resend
 *   EMAIL_API_KEY    مفتاح المزوّد — يكتبه صاحب المشروع بنفسه
 *   EMAIL_FROM       «اللَّبنة <contact@allabina.site>» — عنوان من نطاق موثَّق عند المزوّد
 * ما دام أحدها ناقصاً فالإيميل «غير مهيّأ»: الرسائل تُسجَّل ولا تُبعث، ولا شيء ينكسر.
 */

export const EMAIL_PROVIDERS = ['brevo', 'resend'] as const
export type EmailProvider = (typeof EMAIL_PROVIDERS)[number]

export type EmailAddress = { name: string; email: string }
export type EmailConfig = { provider: EmailProvider; apiKey: string; from: EmailAddress }
export type EmailMessage = { to: { email: string; name?: string | null }; subject: string; text: string; html: string; replyTo?: string | null }

const ADDRESS = /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/
export const isEmail = (v: string | null | undefined): v is string => typeof v === 'string' && v.length <= 254 && ADDRESS.test(v)

/** «الاسم <عنوان>» أو العنوان وحده ← اسم وعنوان. غير الصالح = null */
export function parseFrom(raw: string | null | undefined): EmailAddress | null {
  const text = (raw ?? '').trim()
  const named = text.match(/^(.*)<([^<>]+)>$/)
  const email = (named ? named[2] : text).trim()
  if (!isEmail(email)) return null
  const name = named ? named[1].trim().replace(/^"|"$/g, '') : ''
  return { name: name || 'AL LABINA', email }
}

/** الإعداد من البيئة؛ null = غير مهيّأ */
export function emailConfig(env: Record<string, string | undefined>): EmailConfig | null {
  const apiKey = (env.EMAIL_API_KEY ?? '').trim()
  const from = parseFrom(env.EMAIL_FROM)
  const provider = (env.EMAIL_PROVIDER ?? 'brevo').trim().toLowerCase()
  if (!apiKey || !from || !(EMAIL_PROVIDERS as readonly string[]).includes(provider)) return null
  return { provider: provider as EmailProvider, apiKey, from }
}

export type EmailRequest = { url: string; init: { method: 'POST'; headers: Record<string, string>; body: string } }

/** الطلب كما يريده كلّ مزوّد. المفتاح في الرأس وحده: لا يُكتب في عنوان ولا في جسم */
export function buildRequest(config: EmailConfig, message: EmailMessage): EmailRequest {
  const replyTo = isEmail(message.replyTo) ? message.replyTo : null
  if (config.provider === 'resend') {
    return {
      url: 'https://api.resend.com/emails',
      init: {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: `${config.from.name} <${config.from.email}>`,
          to: [message.to.email],
          subject: message.subject,
          html: message.html,
          text: message.text,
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
        sender: { name: config.from.name, email: config.from.email },
        to: [{ email: message.to.email, ...(message.to.name ? { name: message.to.name } : {}) }],
        subject: message.subject,
        htmlContent: message.html,
        textContent: message.text,
        ...(replyTo ? { replyTo: { email: replyTo } } : {}),
      }),
    },
  }
}

/** معرّف الرسالة في جواب المزوّد (للتتبّع عنده)، إن وُجد */
export function providerMessageId(provider: EmailProvider, json: unknown): string | null {
  if (!json || typeof json !== 'object') return null
  const value = (json as Record<string, unknown>)[provider === 'resend' ? 'id' : 'messageId']
  return typeof value === 'string' && value ? value.slice(0, 200) : null
}

/** سبب الفشل كما يُحفظ: رقم الحالة وأوّل الجواب، بلا مفتاح ولا رأس */
export const failureText = (status: number, body: string): string => `HTTP ${status}: ${body.replace(/\s+/g, ' ').trim().slice(0, 240)}`
