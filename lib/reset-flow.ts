import 'server-only'
import { cancelCodes, cancelUserCodes, issueCode, issueUserCode, recentUserCodes } from '@/lib/account-codes'
import { companyPhoneLabel } from '@/lib/company'
import { sendSecretEmail, siteUrl, type SendOutcome } from '@/lib/emails'
import { accountSecretTopic } from '@/lib/email-senders'
import type { EmailData } from '@/lib/email-templates'
import { ltr } from '@/lib/format'
import { getDict, type Locale } from '@/lib/i18n'
import { EMAIL_CODE_TTL_MINUTES, HIDDEN_CODE, accountResetPath, decideAccountCode, sameEmail, spacedCode } from '@/lib/password-reset'
import { resetAccountForEmail, type ResetAccount } from '@/lib/reset-accounts'
import { sb } from '@/lib/supabase'

/**
 * استرجاع كلمة السرّ — ما يمسّ القاعدة والإيميل (القواعد في lib/password-reset.ts).
 *
 * الطلب يُقرأ بمعرّفه (عشوائي، يُعطى لمن كتب الرقم وحده): الصفحات لا تحمل رقماً ولا إيميلاً في عنوانها.
 */

export type ResetRequest = {
  id: string
  phone: string
  status: 'pending' | 'handled'
  channel: 'agent' | 'email'
  email: string | null
  code_sent_at: string | null
  code_sends: number
  agent_asked_at: string | null
  created_at: string
  citizen: { id: string; userId: string | null; full_name: string; email: string | null; locale: Locale } | null
}

const REQUEST = 'id, phone, status, channel, email, code_sent_at, code_sends, agent_asked_at, created_at, citizens(id, user_id, full_name, email, users!citizens_user_id_fkey(locale))'

export async function getResetRequest(id: string): Promise<ResetRequest | null> {
  const { data } = await sb().from('password_reset_requests').select(REQUEST).eq('id', id).maybeSingle()
  if (!data) return null
  const row = data as unknown as Omit<ResetRequest, 'citizen'> & { citizens: { id: string; user_id: string | null; full_name: string; email: string | null; users: { locale?: string } | null } | null }
  const c = row.citizens
  return {
    id: row.id,
    phone: row.phone,
    status: row.status,
    channel: row.channel,
    email: row.email,
    code_sent_at: row.code_sent_at,
    code_sends: Number(row.code_sends),
    agent_asked_at: row.agent_asked_at,
    created_at: row.created_at,
    citizen: c ? { id: c.id, userId: c.user_id ?? null, full_name: c.full_name, email: c.email, locale: c.users?.locale === 'fr' ? 'fr' : 'ar' } : null,
  }
}

/**
 * يولّد رمزاً قصير الأجل ويبعثه بالإيميل. الرمز لا يُكتب في سجلّ الإيميلات (نسخة بلا أرقام)، وإن لم
 * يخرج الإيميل يُبطَل الرمز: لا رمز صالح بلا رسالة وصلت. العنوان يُحفظ مع الرمز: هو وحدو اللي يتسجّل في
 * ملفّ الحريف كي يستعمل الرمز (السيكيوريتي، 24/11/2026).
 */
export async function emailResetCode(citizen: { id: string; full_name: string }, to: string, locale: Locale, actorId: string | null): Promise<SendOutcome> {
  const issued = await issueCode(citizen.id, 'reset', actorId, EMAIL_CODE_TTL_MINUTES, to)
  if (!issued) return 'failed'
  const t = getDict(locale)
  const s = t.space
  const notice = (code: string): EmailData['notice'] => ({
    subject: s.resetMailSubject,
    intro: [s.resetMailIntro],
    recap: [
      [s.resetMailCode, ltr(code)],
      [s.resetMailValid, s.resetMailValidFor],
    ],
    next: [s.resetMailNext, `${s.resetMailNotYou} ${ltr(companyPhoneLabel())}`],
    link: [s.resetMailLink, `${siteUrl()}/${locale}/citoyen/mot-de-passe`],
  })
  const outcome = await sendSecretEmail({
    kind: 'notify.client',
    topic: accountSecretTopic('notify.client'),
    to,
    toName: citizen.full_name,
    citizenId: citizen.id,
    locale,
    actorId,
    data: { company: citizen.full_name, notice: notice(HIDDEN_CODE) },
    secretData: { company: citizen.full_name, notice: notice(spacedCode(issued.code)) },
  })
  if (outcome !== 'sent') await cancelCodes(citizen.id)
  return outcome
}

/**
 * رمز لحساب — حريف، شركة، مهندس ولّا فريق — على إيميل **حقيقي مكتوب على الحساب** (الدخول، ملفّ الحريف، ملفّ الشركة):
 * `typed` لازم يكون واحد منهم، والرمز يمشي للإيميل كيما هو مكتوب في الملفّ، لا المكتوب، وعمرو ما يمشي للاسم المستعار
 * متاع الرقم (lib/reset-accounts.ts → realEmail). ثلاثة رموز في الساعة وبينها دقيقة. الإيميل اللي ما خرجش يُبطل رمزه.
 * `via`: كتب إيميلو في الخطوة الأولى (الرمز يتكتب مع الإيميل)، ولّا رقمو (الرمز يتكتب مع الرقم).
 */
export async function emailUserCode(account: ResetAccount, typed: string, via: 'email' | 'phone'): Promise<SendOutcome | 'none' | 'wait' | 'limit'> {
  const to = account.emails.find((e) => sameEmail(e, typed))
  if (!to) return 'none'
  const recent = await recentUserCodes(account.userId)
  const decision = decideAccountCode({ sentInHour: recent.count, lastSentAt: recent.last, now: Date.now() })
  if (decision !== 'send') return decision

  const issued = await issueUserCode(account.userId, EMAIL_CODE_TTL_MINUTES)
  if (!issued) return 'failed'
  const locale = account.locale
  const s = getDict(locale).space
  const notice = (code: string): EmailData['notice'] => ({
    subject: s.resetMailSubject,
    intro: [s.resetMailIntro],
    recap: [
      [s.resetMailCode, ltr(code)],
      [s.resetMailValid, s.resetMailValidFor],
    ],
    next: [via === 'email' ? s.resetMailNextAccount : s.resetMailNext, `${s.resetMailNotYou} ${ltr(companyPhoneLabel())}`],
    link: [s.resetMailLink, `${siteUrl()}${accountResetPath(locale, via)}`],
  })
  const kind = account.kind === 'staff' ? 'notify.team' : account.kind === 'supplier' ? 'notify.partner' : 'notify.client'
  const outcome = await sendSecretEmail({
    kind,
    topic: accountSecretTopic(kind),
    to,
    toName: account.fullName,
    supplierId: account.kind === 'supplier' ? account.supplierId : null,
    citizenId: account.kind === 'citizen' ? account.citizenId : null,
    locale,
    actorId: null,
    data: { company: account.fullName, notice: notice(HIDDEN_CODE) },
    secretData: { company: account.fullName, notice: notice(spacedCode(issued.code)) },
  })
  if (outcome !== 'sent') await cancelUserCodes(account.userId)
  return outcome
}

/**
 * كتب إيميل في الخطوة الأولى (المدير، 10/12/2026: «the person can type his phone OR his Gmail»): الحساب اللي الإيميل
 * هذا مكتوب عليه — إيميل الدخول، ولّا ملفّ الحريف، ولّا ملفّ الشركة/المهندس — يوصلو الرمز عليه. إيميل بلا حساب ولّا
 * حساب موقوف: لا شيء يُبعث، والصفحة جاوبت نفس الجواب. يُنادى بعد الردّ (`after`).
 */
export async function emailAccountCode(typedEmail: string): Promise<SendOutcome | 'none' | 'wait' | 'limit'> {
  const account = await resetAccountForEmail(typedEmail)
  if (!account) return 'none'
  return emailUserCode(account, typedEmail, 'email')
}

/** صيغتا الرقم كما تُكتب في ملفّات الشركات: «74000000» و«74 000 000» (تُطابق resetAccountForPhone) */
const phoneForms = (phone: string): string[] => [phone, `${phone.slice(0, 2)} ${phone.slice(2, 5)} ${phone.slice(5)}`]

/**
 * يبلّغ الفريق أنّ صاحبَ حسابٍ يستنّى اتّصالاً باش يرجّع كلمة سرّه: إشعار داخل المنصّة وإيميل للفريق، مرّة واحدة لكلّ طلب.
 * - حريف (له ملفّ): فريق الحرفاء (citizens.access)، والرابط لملفّ الحريف.
 * - شركة/مهندس يدخل بالإيميل بلا ملفّ حريف (المدير، 11/12/2026: «agent calls me»): فريق الشركاء (suppliers.approve)،
 *   والرابط لملفّ الشركة — عونٌ يتثبّت منه بالتليفون ثمّ يبعث رمزاً بضغطة (issuePartnerCodeAction).
 * رقم بلا ملفّ حريف ولا حساب شركة واحدٍ معروف: لا أحد يُبلَّغ (الصفحة جاوبت نفس الجواب).
 */
export async function askAgent(request: ResetRequest): Promise<void> {
  if (request.agent_asked_at) return
  let supplier: { id: string; company_name: string } | null = null
  if (!request.citizen) {
    const { data: companies } = await sb().from('suppliers').select('id, company_name').in('phone', phoneForms(request.phone)).not('user_id', 'is', null).limit(2)
    // شركة واحدة برك بالرقم هذا (كيما resetAccountForPhone): مبهم = لا أحد
    supplier = (companies ?? []).length === 1 ? ((companies as { id: string; company_name: string }[])[0]) : null
    if (!supplier) return
  }
  const { data: claimed } = await sb().from('password_reset_requests').update({ agent_asked_at: new Date().toISOString() }).eq('id', request.id).is('agent_asked_at', null).select('id').maybeSingle()
  if (!claimed) return
  if (request.citizen) {
    const payload = { name: request.citizen.full_name, client: request.citizen.full_name, phone: request.phone, ...(request.email ? { email: request.email } : {}) }
    const link = `/admin/citoyens/${request.citizen.id}#account`
    await sb().rpc('notify_staff', { p_permission: 'citizens.access', p_kind: 'staff.password_reset', p_payload: payload, p_link: link })
    await sb().rpc('queue_email', { p_audience: 'team', p_kind: 'password_reset', p_citizen: null, p_supplier: null, p_payload: payload, p_link: link })
    return
  }
  const s = supplier as { id: string; company_name: string }
  const payload = { name: s.company_name, company: s.company_name, phone: request.phone, ...(request.email ? { email: request.email } : {}) }
  const link = `/admin/fournisseurs/${s.id}#account-reset`
  await sb().rpc('notify_staff', { p_permission: 'suppliers.approve', p_kind: 'staff.password_reset', p_payload: payload, p_link: link })
  await sb().rpc('queue_email', { p_audience: 'team', p_kind: 'password_reset', p_citizen: null, p_supplier: s.id, p_payload: payload, p_link: link })
}
