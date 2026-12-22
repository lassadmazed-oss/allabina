import 'server-only'
import { buildRequest, emailConfig, failureText, isEmail, providerMessageId, refusalLog, refusedBeforeSending, smtpFailure, smtpMail, smtpOptions, type ApiEmailConfig, type EmailConfig, type EmailMessage, type EmailProvider, type SmtpEmailConfig } from '@/lib/email-core'
import { resolveSender } from '@/lib/email-sender-queries'
import { topicOfKind, type SenderTopic } from '@/lib/email-senders'
import { renderEmail, type EmailData, type EmailKind, type EmailLocale } from '@/lib/email-templates'
import { todayIso } from '@/lib/form'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { getPackSettings, getPacks, getRunningPack } from '@/lib/partner-queries'
import { TRIAL_NOTICE_DAYS, daysBetween, isTrialCode, isTrade, packFits, periodPrice, renewalOf, type Period } from '@/lib/partners'
import type { PaymentPref } from '@/lib/partner-page'
import { withholdingOf } from '@/lib/retenue'
import { SITE_URL, siteBase } from '@/lib/seo'
import { sb } from '@/lib/supabase'

/**
 * الإيميل — البعث. «الميل يجيه من اللَّبنة، وبطبيعة احنا نكلّموه زادة» (صاحب المشروع، 19/11/2026).
 *
 * ثلاث قواعد:
 *   1. كلّ رسالة تُكتب في `email_outbox` قبل أن تُبعث: ما لم يُبعث يراه الفريق فيتّصل بالهاتف.
 *   2. لا عملية تنكسر بسبب رسالة: الخطأ يُحفظ في السطر، والعملية (اشتراك، تفعيل…) تمضي.
 *   3. رسالة واحدة لكلّ حدث (`dedupe_key`).
 * غير مهيّأ أو موقوف ← السطر «skipped» ولا يُعاد لاحقاً: من يهيّئ المزوّد بعد أسبوع لا يُغرق
 * الشركاء برسائل قديمة. الفاشل وحده يُعاد (ثلاث محاولات، ثلاثة أيّام).
 */

export const siteUrl = (): string => siteBase(process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || SITE_URL)

export const emailReady = (): EmailConfig | null => emailConfig(process.env)

export type SendOutcome = 'sent' | 'skipped' | 'failed' | 'duplicate' | 'no_address'

const TIMEOUT_MS = 8000
const RETRY_ATTEMPTS = 3

/** `final`: لا تُعاد المحاولة وحدها — البعث قد يكون وصل (انقطاع بعد بدئه) */
type Delivery = { ok: true; id: string | null } | { ok: false; error: string; final?: boolean; status?: number }

/** من صندوق البريد (SMTP): الدخول بكلمة سرّه، على اتّصال مشفَّر. المكتبة تُحمَّل عند أوّل بعث فقط */
async function deliverSmtp(config: SmtpEmailConfig, message: EmailMessage): Promise<Delivery> {
  try {
    const { createTransport } = await import('nodemailer')
    const info = await createTransport(smtpOptions(config)).sendMail(smtpMail(config, message))
    const id = (info as { messageId?: unknown }).messageId
    return { ok: true, id: typeof id === 'string' ? id.slice(0, 200) : null }
  } catch (cause) {
    return { ok: false, ...smtpFailure(cause) }
  }
}

/** عبر واجهة مزوّد (Brevo أو Resend) */
async function deliverApi(config: ApiEmailConfig, message: EmailMessage): Promise<Delivery> {
  const { url, init } = buildRequest(config, message)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const response = await fetch(url, { ...init, signal: controller.signal, cache: 'no-store' })
    const body = await response.text()
    if (!response.ok) return { ok: false, error: failureText(response.status, body), status: response.status }
    let json: unknown = null
    try {
      json = JSON.parse(body)
    } catch {
      json = null
    }
    return { ok: true, id: providerMessageId(config.provider, json) }
  } catch (cause) {
    return { ok: false, error: cause instanceof Error ? cause.name : 'network' }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * `via`: شكون بعث فعلاً. المزوّد رفض قبل ما يبعث (حدّ النهار، مفتاح، دومين) والصندوق مهيّأ ← تخرج من الصندوق في
 * بلاصتها (Saif، 11/12/2026: خير توصل ولو في الـspam من كود يوصل غدوة)، و`note` يحفظ علاش.
 */
async function deliver(config: EmailConfig, message: EmailMessage): Promise<Delivery & { via: EmailProvider; note: string | null }> {
  if (config.provider === 'smtp') return { ...(await deliverSmtp(config, message)), via: 'smtp', note: null }
  const first = await deliverApi(config, message)
  if (first.ok) return { ...first, via: config.provider, note: null }
  const refused = refusedBeforeSending(first.status)
  if (refused) console.error(refusalLog(config.provider, first.error, !!config.fallback))
  if (!refused || !config.fallback) return { ...first, via: config.provider, note: null }
  const second = await deliverSmtp(config.fallback, message)
  return { ...second, via: 'smtp', note: `${config.provider} → SMTP · ${first.error}`.slice(0, 300) }
}

/**
 * بريد الفريق: المكتوب في إعدادات الباكات، وإلّا عنوان المرسِل نفسه — الصندوق الذي تُبعث منه
 * الرسائل هو صندوق الفريق ما لم يُقَل غير ذلك. غير مهيّأ وغير مكتوب = لا عنوان.
 */
export async function teamAddress(): Promise<string | null> {
  const settings = await getPackSettings()
  return settings.team_email ?? emailReady()?.from.email ?? null
}

type OutboxRow = { id: string; to_email: string; to_name: string | null; subject: string; body_text: string; body_html: string; attempts: number; from_email: string | null; from_name: string | null }
const OUTBOX_ROW = 'id, to_email, to_name, subject, body_text, body_html, attempts, from_email, from_name'

/** يبعث سطراً مكتوباً ويحفظ ما صار له */
async function dispatch(row: OutboxRow): Promise<Exclude<SendOutcome, 'duplicate' | 'no_address'>> {
  const settings = await getPackSettings()
  const config = emailReady()
  const reason = !settings.emails_enabled ? 'disabled' : !config ? 'not_configured' : null
  if (reason || !config) {
    await sb().from('email_outbox').update({ status: 'skipped', error: reason }).eq('id', row.id)
    return 'skipped'
  }
  // من دور بعينه: يخرج من عنوانه، والجواب يرجع لنفس العنوان. وإلّا: عنوان الصندوق، والجواب لبريد الفريق
  const from = row.from_email ? { name: row.from_name ?? config.from.name, email: row.from_email } : null
  const result = await deliver(config, { to: { email: row.to_email, name: row.to_name }, subject: row.subject, text: row.body_text, html: row.body_html, from, replyTo: row.from_email ?? settings.team_email })
  if (result.ok) {
    await sb().from('email_outbox').update({ status: 'sent', sent_at: new Date().toISOString(), provider: result.via, provider_id: result.id, error: result.note, attempts: row.attempts + 1 }).eq('id', row.id)
    return 'sent'
  }
  // انقطاع بعد بدء البعث: الرسالة قد تكون وصلت — تُحسب محاولاتها كاملة فلا تُعاد وحدها
  await sb().from('email_outbox').update({ status: 'failed', provider: result.via, error: result.error, attempts: result.final ? RETRY_ATTEMPTS : row.attempts + 1 }).eq('id', row.id)
  return 'failed'
}

export type EmailInput = {
  kind: EmailKind
  to: string | null | undefined
  toName?: string | null
  supplierId?: string | null
  locale: EmailLocale
  data: EmailData
  /** نفس المفتاح لا يُكتب مرّتين: الحدث الواحد رسالة واحدة */
  dedupeKey?: string | null
  actorId?: string | null
  /** الحريف المعني (الإيميل المكتوب باليد وإشعارات الحريف): لتاريخ ملفّه */
  citizenId?: string | null
  /** الحالة (من أنا دور تخرج). غائبة = حسب النوع */
  topic?: SenderTopic | null
  /** دور مختار باليد: يغلب الحالة */
  role?: string | null
}

/** يكتب الرسالة ثمّ يحاول بعثها. لا يرمي خطأً أبداً: ما صار يرجع قيمةً ويُحفظ في السطر */
export async function sendEmail(input: EmailInput): Promise<SendOutcome> {
  return (await sendEmailRow(input)).outcome
}

/** نفس الشيء، ومعرّف السطر: للشاشة اللي تورّي «شنوّة صار» فوق، بالتفاصيل */
export async function sendEmailRow(input: EmailInput): Promise<{ outcome: SendOutcome; id: string | null }> {
  try {
    const to = (input.to ?? '').trim().toLowerCase()
    if (!isEmail(to)) return { outcome: 'no_address', id: null }
    const sender = await resolveSender({ role: input.role, topic: input.topic ?? topicOfKind(input.kind) }, input.locale)
    const content: EmailData = sender && !input.data.signature ? { ...input.data, signature: sender.signature } : input.data
    const rendered = renderEmail(input.kind, input.locale, content, siteUrl())
    const { data, error } = await sb()
      .from('email_outbox')
      .insert({
        kind: input.kind,
        to_email: to,
        to_name: input.toName?.slice(0, 120) ?? null,
        supplier_id: input.supplierId ?? null,
        citizen_id: input.citizenId ?? null,
        from_email: sender?.email ?? null,
        from_name: sender?.name ?? null,
        locale: input.locale,
        subject: rendered.subject.slice(0, 200),
        body_text: rendered.text,
        body_html: rendered.html,
        dedupe_key: input.dedupeKey ?? null,
        created_by: input.actorId ?? null,
      })
      .select(OUTBOX_ROW)
      .single()
    if (error) return { outcome: error.code === '23505' ? 'duplicate' : 'failed', id: null }
    const row = data as unknown as OutboxRow
    return { outcome: await dispatch(row), id: row.id }
  } catch {
    return { outcome: 'failed', id: null }
  }
}

/**
 * رسالة تحمل سرّاً (رمز استرجاع كلمة السرّ، 23/11/2026): ما يُحفظ في سجلّ الإيميلات نسخة **بلا** السرّ
 * (`data`) — من يقرأ «الإيميلات» في الإدارة أو تاريخ ملفّ الحريف لا يقرأ الرمز — وما يُبعث هو النسخة
 * الكاملة (`secretData`). لا تُعاد وحدها أبداً (محاولاتها تُكتب كاملة): الرمز قصير الأجل، والمحفوظ بلا رمز.
 */
export async function sendSecretEmail(input: EmailInput & { secretData: EmailData }): Promise<SendOutcome> {
  try {
    const to = (input.to ?? '').trim().toLowerCase()
    if (!isEmail(to)) return 'no_address'
    const sender = await resolveSender({ role: input.role, topic: input.topic ?? topicOfKind(input.kind) }, input.locale)
    const signed = (d: EmailData): EmailData => (sender && !d.signature ? { ...d, signature: sender.signature } : d)
    const stored = renderEmail(input.kind, input.locale, signed(input.data), siteUrl())
    const real = renderEmail(input.kind, input.locale, signed(input.secretData), siteUrl())
    const { data, error } = await sb()
      .from('email_outbox')
      .insert({
        kind: input.kind,
        to_email: to,
        to_name: input.toName?.slice(0, 120) ?? null,
        supplier_id: input.supplierId ?? null,
        citizen_id: input.citizenId ?? null,
        from_email: sender?.email ?? null,
        from_name: sender?.name ?? null,
        locale: input.locale,
        subject: stored.subject.slice(0, 200),
        body_text: stored.text,
        body_html: stored.html,
        attempts: RETRY_ATTEMPTS,
        created_by: input.actorId ?? null,
      })
      .select('id')
      .single()
    if (error || !data) return 'failed'
    const id = (data as { id: string }).id
    const settings = await getPackSettings()
    const config = emailReady()
    const reason = !settings.emails_enabled ? 'disabled' : !config ? 'not_configured' : null
    if (reason || !config) {
      await sb().from('email_outbox').update({ status: 'skipped', error: reason }).eq('id', id)
      return 'skipped'
    }
    const from = sender?.email ? { name: sender.name ?? config.from.name, email: sender.email } : null
    const result = await deliver(config, { to: { email: to, name: input.toName ?? null }, subject: real.subject, text: real.text, html: real.html, from, replyTo: sender?.email ?? settings.team_email })
    if (result.ok) {
      await sb().from('email_outbox').update({ status: 'sent', sent_at: new Date().toISOString(), provider: result.via, provider_id: result.id, error: result.note }).eq('id', id)
      return 'sent'
    }
    await sb().from('email_outbox').update({ status: 'failed', provider: result.via, error: result.error }).eq('id', id)
    return 'failed'
  } catch {
    return 'failed'
  }
}

// ───────────────────────────────────────────────── من يُراسَل، وبأيّ لغة

export type PartnerContact = {
  supplierId: string
  ref: string
  company: string
  trade: string
  email: string | null
  phone: string | null
  locale: EmailLocale
  requestedPack: string | null
}

/** معطيات شريك للمراسلة: بريد شركته (وإلّا بريد حسابه)، ولغة حسابه */
export async function getPartnerContact(supplierId: string): Promise<PartnerContact | null> {
  // الشريك يشير إلى «users» مرّتين (حسابه، ومن تثبّت من إحداثياته): العلاقة تُسمّى باسم قيدها
  const { data } = await sb().from('suppliers').select('id, ref, company_name, trade, email, phone, requested_pack, users!suppliers_user_id_fkey(email, locale)').eq('id', supplierId).maybeSingle()
  if (!data) return null
  const row = data as unknown as { id: string; ref: string; company_name: string; trade: string; email: string | null; phone: string | null; requested_pack: string | null; users: { email: string | null; locale: string | null } | null }
  return {
    supplierId: row.id,
    ref: row.ref,
    company: row.company_name,
    trade: row.trade,
    email: row.email || row.users?.email || null,
    phone: row.phone,
    locale: row.users?.locale === 'fr' ? 'fr' : 'ar',
    requestedPack: row.requested_pack,
  }
}

const tradeName = (trade: string, locale: EmailLocale): string => (isTrade(trade) ? (locale === 'fr' ? fr : ar).partners.trades[trade] : trade)
const packLabel = (pack: { name_ar: string; name_fr: string } | undefined, locale: EmailLocale): string | undefined => (pack ? (locale === 'fr' ? pack.name_fr : pack.name_ar) : undefined)

/** ما يُكتب عن الشريك في كلّ رسالة تخصّه */
const identity = (c: PartnerContact, locale: EmailLocale): EmailData => ({ company: c.company, supplierId: c.supplierId, ref: c.ref, trade: tradeName(c.trade, locale), email: c.email ?? undefined, phone: c.phone })

/** للفريق: تنبيه بلغة واحدة (العربية)، إلى البريد المكتوب في إعدادات الباكات — إن كُتب */
async function notifyTeam(kind: 'team.partner_signup' | 'team.pack_request', c: PartnerContact, extra: Partial<EmailData>, dedupeKey: string): Promise<void> {
  const to = await teamAddress()
  if (!to) return
  await sendEmail({ kind, to, supplierId: c.supplierId, locale: 'ar', data: { ...identity(c, 'ar'), ...extra }, dedupeKey })
}

// ───────────────────────────────────────────────── الأحداث

/** سجّل شريك جديد: ترحيبٌ له بملخّص ما سجّل، وتنبيهٌ للفريق */
export async function emailPartnerSignup(supplierId: string, opts: { welcome?: boolean } = {}): Promise<void> {
  const c = await getPartnerContact(supplierId)
  if (!c) return
  // التسجيل بالرقم (الحساب الواحد، 26/11/2026): الإيميل المكتوب ما ثبتش متاع شكون — تنبيه الفريق برك
  if (opts.welcome !== false) await sendEmail({ kind: 'partner.welcome', to: c.email, toName: c.company, supplierId, locale: c.locale, data: identity(c, c.locale), dedupeKey: `partner.welcome:${supplierId}` })
  await notifyTeam('team.partner_signup', c, {}, `team.partner_signup:${supplierId}`)
}

/** فُعّل حسابه: ما الخطوتان الباقيتان ليظهر */
export async function emailPartnerActivated(supplierId: string, actorId: string): Promise<void> {
  const c = await getPartnerContact(supplierId)
  if (!c) return
  await sendEmail({ kind: 'partner.activated', to: c.email, toName: c.company, supplierId, locale: c.locale, data: identity(c, c.locale), dedupeKey: `partner.activated:${supplierId}`, actorId })
}

/** طلب باكاً (أو تجديداً) من فضائه: وصلٌ له، وتنبيهٌ للفريق — مرّة في اليوم لكلّ باك */
export async function emailPackRequested(supplierId: string, packCode: string, period: Period = 'month', payment: PaymentPref | null = null): Promise<void> {
  const [c, packs, settings] = await Promise.all([getPartnerContact(supplierId), getPacks(false), getPackSettings()])
  if (!c) return
  const pack = packs.find((x) => x.code === packCode)
  // بالعام: الثمن اللي باش يدفعو للعام دون أداء، قبل عرض الانطلاق
  const yearly = pack && period === 'year' ? periodPrice(pack, 'year', settings.annual_discount_rate) : undefined
  const key = `${supplierId}:${packCode}:${period}:${todayIso()}`
  await sendEmail({
    kind: 'pack.requested',
    to: c.email,
    toName: c.company,
    supplierId,
    locale: c.locale,
    data: { ...identity(c, c.locale), pack: packLabel(pack, c.locale), period, ...(payment ? { payment } : {}), ...(yearly !== undefined ? { annualPrice: yearly } : { monthlyPrice: pack?.monthly_price }) },
    dedupeKey: `pack.requested:${key}`,
  })
  await notifyTeam('team.pack_request', c, { pack: packLabel(pack, 'ar'), period, ...(payment ? { payment } : {}) }, `team.pack_request:${key}`)
}

/** اشتُرك له وخرجت فاتورته: الملخّص الكامل — الباك، المدّة، الفاتورة، والمبالغ الثلاثة */
export async function emailPackSubscribed(invoiceId: string, actorId: string): Promise<void> {
  const { data } = await sb()
    .from('pack_invoices')
    .select('id, ref, supplier_id, pack_name_ar, pack_name_fr, months, free_months, discount_amount, amount_ht, amount_vat, amount_ttc, partner_subscriptions(starts_on, ends_on)')
    .eq('id', invoiceId)
    .maybeSingle()
  if (!data) return
  const invoice = data as unknown as {
    id: string
    ref: string
    supplier_id: string
    pack_name_ar: string
    pack_name_fr: string
    months: number
    free_months: number | null
    discount_amount: number | string
    amount_ht: number | string
    amount_vat: number | string
    amount_ttc: number | string
    partner_subscriptions: { starts_on: string; ends_on: string } | null
  }
  const [c, settings] = await Promise.all([getPartnerContact(invoice.supplier_id), getPackSettings()])
  if (!c) return
  // الخصم من المورد والصافي (04/12/2026، «زيد الخصم والصافي في الإيميل زادة»): بنفس حساب الفاتورة
  const rs = withholdingOf(Number(invoice.amount_ttc), settings.withholding_rate, settings.withholding_threshold)
  await sendEmail({
    kind: 'pack.subscribed',
    to: c.email,
    toName: c.company,
    supplierId: c.supplierId,
    locale: c.locale,
    data: {
      ...identity(c, c.locale),
      pack: c.locale === 'fr' ? invoice.pack_name_fr : invoice.pack_name_ar,
      startsOn: invoice.partner_subscriptions?.starts_on,
      endsOn: invoice.partner_subscriptions?.ends_on,
      months: invoice.months,
      ...(Number(invoice.free_months ?? 0) > 0 ? { freeMonths: Number(invoice.free_months) } : {}),
      invoiceRef: invoice.ref,
      discount: Number(invoice.discount_amount),
      amountHt: Number(invoice.amount_ht),
      amountVat: Number(invoice.amount_vat),
      amountTtc: Number(invoice.amount_ttc),
      ...(rs ? { withholdingRate: rs.rate, withholding: rs.amount, net: rs.net } : {}),
    },
    dedupeKey: `pack.subscribed:${invoice.id}`,
    actorId,
  })
}

/** تذكيرٌ يبعثه الفريق من لوحة المتابعة — مرّة في اليوم لكلّ شريك */
export async function emailPartnerReminder(supplierId: string, state: { kind: 'never' | 'ended' | 'ending'; date: string | null; packCode: string | null }, actorId: string): Promise<SendOutcome> {
  const [c, packs] = await Promise.all([getPartnerContact(supplierId), getPacks(false)])
  if (!c) return 'no_address'
  return sendEmail({
    kind: 'pack.reminder',
    to: c.email,
    toName: c.company,
    supplierId,
    locale: c.locale,
    data: { ...identity(c, c.locale), reminder: state.kind, endsOn: state.date ?? undefined, pack: packLabel(packs.find((x) => x.code === state.packCode), c.locale) },
    dedupeKey: `pack.reminder:${supplierId}:${todayIso()}`,
    actorId,
  })
}

/** مهني بعث طلبه («مهني تحبّ تخدم؟»): تنبيهٌ للفريق بملخّص ما كتب — صاحب الطلب نفسه لا يُراسَل */
export async function emailProApplication(applicationId: string): Promise<void> {
  const to = await teamAddress()
  if (!to) return
  const { data } = await sb().from('pro_applications').select('id, ref, full_name, phone, email, craft, craft_other, experience_years, about').eq('id', applicationId).maybeSingle()
  if (!data) return
  const row = data as { id: string; ref: string; full_name: string; phone: string; email: string | null; craft: string; craft_other: string | null; experience_years: number | null; about: string }
  const crafts = ar.pros.crafts as Record<string, string>
  await sendEmail({
    kind: 'team.pro_application',
    to,
    locale: 'ar',
    data: { company: row.full_name, ref: row.ref, trade: row.craft === 'autre' && row.craft_other ? row.craft_other : (crafts[row.craft] ?? row.craft), phone: row.phone, email: row.email ?? undefined, experience: row.experience_years, about: row.about.slice(0, 600) },
    dedupeKey: `team.pro_application:${row.id}`,
  })
}

/** رسالة تجربة إلى بريد الفريق: «هل الإيميل يخدم؟» */
export async function emailTest(actorId: string): Promise<SendOutcome> {
  return sendEmail({ kind: 'team.test', to: await teamAddress(), locale: 'ar', data: { company: '' }, actorId })
}

/**
 * تجربة من شاشة «الإيميلات»: لأيّ عنوان يكتبو (الـGmail متاعو مثلاً)، ومن عنوان الدور اللي يختارو.
 * الرسالة نفسها تقول من أنا عنوان خرجت وإلى من.
 */
export async function emailTestTo(input: { to: string; role: string | null; locale: EmailLocale; actorId: string }): Promise<{ outcome: SendOutcome; id: string | null }> {
  const sender = await resolveSender({ role: input.role }, input.locale)
  const config = emailReady()
  const fromEmail = sender?.email ?? config?.from.email ?? null
  return sendEmailRow({ kind: 'team.test', to: input.to, locale: input.locale, role: input.role, data: { company: '', sentFrom: fromEmail ?? undefined, sentTo: input.to }, actorId: input.actorId })
}

// ───────────────────────────────────────────────── التذكير اليومي

/** كم يوماً بعد النهاية يُبعث «انتهى اشتراكك»: من فاتته الأيّام الأولى لا يُراسَل بعد شهر */
export const ENDED_WINDOW_DAYS = 7
const RUN_GAP_MINUTES = 30
const RETRY_DAYS = 3

export type DailyRun = { ran: boolean; ending: number; ended: number; retried: number }

/**
 * يُنادى مرّة في اليوم (Vercel Cron): لكلّ شريك مفعَّل، «يقرب من نهايته» داخل المهلة و«انتهى»
 * في أيّامه الأولى — كلٌّ مرّة واحدة لكلّ نهاية اشتراك. ثمّ يعيد ما فشل بعثه.
 * لا يشتغل مرّتين في نصف ساعة: من ينادي العنوان عبثاً لا يكلّف شيئاً ولا يبعث شيئاً مرّتين.
 */
export async function runDailyEmails(): Promise<DailyRun> {
  const now = new Date()
  const gap = new Date(now.getTime() - RUN_GAP_MINUTES * 60_000).toISOString()
  const { data: claimed } = await sb().from('pack_settings').update({ emails_last_run_at: now.toISOString() }).eq('id', true).or(`emails_last_run_at.is.null,emails_last_run_at.lt.${gap}`).select('id')
  if (!claimed || claimed.length === 0) return { ran: false, ending: 0, ended: 0, retried: 0 }

  const settings = await getPackSettings()
  const today = todayIso()
  const [{ data: supplierData }, { data: subData }, packs] = await Promise.all([
    sb().from('suppliers').select('id, requested_pack').eq('status', 'active').eq('is_house', false).limit(2000),
    sb().from('partner_subscriptions').select('supplier_id, pack_code, status, starts_on, ends_on').limit(10000),
    getPacks(false),
  ])
  type Sub = { supplier_id: string; pack_code: string; status: string; starts_on: string; ends_on: string }
  const subs = new Map<string, Sub[]>()
  for (const x of (subData ?? []) as Sub[]) subs.set(x.supplier_id, [...(subs.get(x.supplier_id) ?? []), x])

  let ending = 0
  let ended = 0
  for (const supplier of (supplierData ?? []) as { id: string; requested_pack: string | null }[]) {
    const renewal = renewalOf(subs.get(supplier.id) ?? [], today, settings.renewal_notice_days)
    if (!renewal) continue
    // من طلب التجديد يعرف: لا يُذكَّر بما طلبه
    if (renewal.kind === 'soon' && supplier.requested_pack) continue
    // «التجربة 3 شهور» (14/12/2026): الإيميل يستنّى نفس الـ15 يوم متاع الجرس
    if (renewal.kind === 'soon' && isTrialCode(renewal.pack_code) && renewal.daysLeft > TRIAL_NOTICE_DAYS) continue
    if (renewal.kind === 'ended' && daysBetween(renewal.date, today) > ENDED_WINDOW_DAYS) continue
    const c = await getPartnerContact(supplier.id)
    if (!c) continue
    const pack = packs.find((x) => x.code === renewal.pack_code)
    const base = { ...identity(c, c.locale), pack: packLabel(pack, c.locale), endsOn: renewal.date }
    if (renewal.kind === 'soon') {
      const outcome = await sendEmail({ kind: 'pack.ending', to: c.email, toName: c.company, supplierId: c.supplierId, locale: c.locale, data: { ...base, daysLeft: renewal.daysLeft }, dedupeKey: `pack.ending:${c.supplierId}:${renewal.date}` })
      if (outcome !== 'duplicate' && outcome !== 'no_address') ending++
    } else {
      const free = packs.find((x) => x.is_free && x.is_active && packFits(x, c.trade))
      const running = free ? await getRunningPack(c.supplierId) : null
      const outcome = await sendEmail({ kind: 'pack.ended', to: c.email, toName: c.company, supplierId: c.supplierId, locale: c.locale, data: { ...base, onFree: !!running?.is_free }, dedupeKey: `pack.ended:${c.supplierId}:${renewal.date}` })
      if (outcome !== 'duplicate' && outcome !== 'no_address') ended++
    }
  }

  // ما فشل بعثه في الأيّام الأخيرة: محاولة أخرى
  const since = new Date(now.getTime() - RETRY_DAYS * 86_400_000).toISOString()
  const { data: failed } = await sb().from('email_outbox').select(OUTBOX_ROW).eq('status', 'failed').lt('attempts', RETRY_ATTEMPTS).gte('created_at', since).order('created_at').limit(50)
  let retried = 0
  for (const row of (failed ?? []) as OutboxRow[]) {
    await dispatch(row)
    retried++
  }
  return { ran: true, ending, ended, retried }
}

// ───────────────────────────────────────────────── ما يراه الفريق

export type OutboxLine = { id: string; kind: string; to_email: string; to_name: string | null; subject: string; status: string; error: string | null; created_at: string; sent_at: string | null; supplier_id: string | null; citizen_id: string | null; from_email: string | null; company_name: string | null }

export async function getOutbox(filter: { supplierId?: string; citizenId?: string; limit?: number } = {}): Promise<OutboxLine[]> {
  let query = sb().from('email_outbox').select('id, kind, to_email, to_name, subject, status, error, created_at, sent_at, supplier_id, citizen_id, from_email, suppliers(company_name)')
  if (filter.supplierId) query = query.eq('supplier_id', filter.supplierId)
  if (filter.citizenId) query = query.eq('citizen_id', filter.citizenId)
  const { data } = await query.order('created_at', { ascending: false }).limit(filter.limit ?? 30)
  type Row = Omit<OutboxLine, 'company_name'> & { suppliers: { company_name: string } | null }
  return ((data ?? []) as unknown as Row[]).map(({ suppliers, ...r }) => ({ ...r, company_name: suppliers?.company_name ?? null }))
}

/** سطر واحد بالتفاصيل: «شنوّة صار» فوق الشاشة بعد البعث */
export async function getOutboxLine(id: string): Promise<OutboxLine | null> {
  const { data } = await sb().from('email_outbox').select('id, kind, to_email, to_name, subject, status, error, created_at, sent_at, supplier_id, citizen_id, from_email, suppliers(company_name)').eq('id', id).maybeSingle()
  if (!data) return null
  const { suppliers, ...r } = data as unknown as Omit<OutboxLine, 'company_name'> & { suppliers: { company_name: string } | null }
  return { ...r, company_name: suppliers?.company_name ?? null }
}

/** آخر رسالة لكلّ شريك — لسطره في لوحة المتابعة */
export async function getLastEmails(): Promise<Map<string, { kind: string; status: string; created_at: string }>> {
  const { data } = await sb().from('email_outbox').select('supplier_id, kind, status, created_at').not('supplier_id', 'is', null).not('kind', 'like', 'team.%').order('created_at', { ascending: false }).limit(2000)
  const out = new Map<string, { kind: string; status: string; created_at: string }>()
  for (const r of (data ?? []) as { supplier_id: string; kind: string; status: string; created_at: string }[]) if (!out.has(r.supplier_id)) out.set(r.supplier_id, { kind: r.kind, status: r.status, created_at: r.created_at })
  return out
}
