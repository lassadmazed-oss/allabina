import 'server-only'
import { cancelCodes, cancelUserCodes, issueCode, issueUserCode, recentUserCodes } from '@/lib/account-codes'
import { companyPhoneLabel } from '@/lib/company'
import { sendSecretEmail, siteUrl, type SendOutcome } from '@/lib/emails'
import type { EmailData } from '@/lib/email-templates'
import { ltr } from '@/lib/format'
import { getDict, type Locale } from '@/lib/i18n'
import { EMAIL_CODE_TTL_MINUTES, HIDDEN_CODE, decideAccountCode, spacedCode } from '@/lib/password-reset'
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
  citizen: { id: string; full_name: string; email: string | null; locale: Locale } | null
}

const REQUEST = 'id, phone, status, channel, email, code_sent_at, code_sends, agent_asked_at, created_at, citizens(id, full_name, email, users!citizens_user_id_fkey(locale))'

export async function getResetRequest(id: string): Promise<ResetRequest | null> {
  const { data } = await sb().from('password_reset_requests').select(REQUEST).eq('id', id).maybeSingle()
  if (!data) return null
  const row = data as unknown as Omit<ResetRequest, 'citizen'> & { citizens: { id: string; full_name: string; email: string | null; users: { locale?: string } | null } | null }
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
    citizen: c ? { id: c.id, full_name: c.full_name, email: c.email, locale: c.users?.locale === 'fr' ? 'fr' : 'ar' } : null,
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
 * الشركاء والفريق («إيه، زيدهم»، 23/11/2026): حساب **مفعَّل** من نوع شريك أو فريق، إيميل دخوله هو اللي
 * تكتب، يوصله رمز قصير الأجل على نفس الإيميل — لا عنوان آخر أبداً. إيميل بلا حساب، حساب موقوف، ولّا
 * حريف (الحرفاء يدخلو بالتليفون): لا شيء يُبعث، والصفحة جاوبت نفس الجواب. يُنادى بعد الردّ (`after`).
 */
export async function emailAccountCode(typedEmail: string): Promise<SendOutcome | 'none' | 'wait' | 'limit'> {
  const { data } = await sb().from('users').select('id, kind, full_name, email, locale').eq('email', typedEmail).in('kind', ['staff', 'supplier']).eq('status', 'active').limit(2)
  const rows = (data ?? []) as { id: string; kind: 'staff' | 'supplier'; full_name: string; email: string; locale: string }[]
  if (rows.length !== 1) return 'none'
  const user = rows[0]
  const recent = await recentUserCodes(user.id)
  const decision = decideAccountCode({ sentInHour: recent.count, lastSentAt: recent.last, now: Date.now() })
  if (decision !== 'send') return decision

  const issued = await issueUserCode(user.id, EMAIL_CODE_TTL_MINUTES)
  if (!issued) return 'failed'
  const locale: Locale = user.locale === 'fr' ? 'fr' : 'ar'
  const s = getDict(locale).space
  const notice = (code: string): EmailData['notice'] => ({
    subject: s.resetMailSubject,
    intro: [s.resetMailIntro],
    recap: [
      [s.resetMailCode, ltr(code)],
      [s.resetMailValid, s.resetMailValidFor],
    ],
    next: [s.resetMailNextAccount, `${s.resetMailNotYou} ${ltr(companyPhoneLabel())}`],
    link: [s.resetMailLink, `${siteUrl()}/${locale}/citoyen/mot-de-passe`],
  })
  const { data: supplier } = user.kind === 'supplier' ? await sb().from('suppliers').select('id').eq('user_id', user.id).maybeSingle() : { data: null }
  const outcome = await sendSecretEmail({
    kind: user.kind === 'staff' ? 'notify.team' : 'notify.partner',
    // إيميل الدخول المسجَّل نفسه، لا المكتوب
    to: user.email,
    toName: user.full_name,
    supplierId: (supplier?.id as string | undefined) ?? null,
    locale,
    actorId: null,
    data: { company: user.full_name, notice: notice(HIDDEN_CODE) },
    secretData: { company: user.full_name, notice: notice(spacedCode(issued.code)) },
  })
  if (outcome !== 'sent') await cancelUserCodes(user.id)
  return outcome
}

/**
 * يبلّغ الفريق أنّ حريفاً يستنّى اتّصالاً باش يرجّع كلمة سرّه: إشعار داخل المنصّة وإيميل للفريق.
 * مرّة واحدة لكلّ طلب. رقم بلا ملفّ: لا أحد يُبلَّغ (الصفحة جاوبت نفس الجواب).
 */
export async function askAgent(request: ResetRequest): Promise<void> {
  if (!request.citizen || request.agent_asked_at) return
  const { data: claimed } = await sb().from('password_reset_requests').update({ agent_asked_at: new Date().toISOString() }).eq('id', request.id).is('agent_asked_at', null).select('id').maybeSingle()
  if (!claimed) return
  const payload = { name: request.citizen.full_name, client: request.citizen.full_name, phone: request.phone, ...(request.email ? { email: request.email } : {}) }
  const link = `/admin/citoyens/${request.citizen.id}#account`
  await sb().rpc('notify_staff', { p_permission: 'citizens.access', p_kind: 'staff.password_reset', p_payload: payload, p_link: link })
  await sb().rpc('queue_email', { p_audience: 'team', p_kind: 'password_reset', p_citizen: null, p_supplier: null, p_payload: payload, p_link: link })
}
