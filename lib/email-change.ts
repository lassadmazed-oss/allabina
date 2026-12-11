import 'server-only'
import { cancelUserCodes, issueUserEmailCode, recentUserCodes } from '@/lib/account-codes'
import { companyPhoneLabel } from '@/lib/company'
import { accountSecretTopic } from '@/lib/email-senders'
import type { EmailData } from '@/lib/email-templates'
import { sendEmail, sendSecretEmail, siteUrl, type SendOutcome } from '@/lib/emails'
import { ltr } from '@/lib/format'
import { getDict, type Locale } from '@/lib/i18n'
import { EMAIL_CODE_TTL_MINUTES, HIDDEN_CODE, decideAccountCode, spacedCode } from '@/lib/password-reset'

/**
 * تبديل إيميل الدخول للشركة/المهندس — ما يمسّ القاعدة والإيميل. الرمز يمشي للإيميل **الجديد** (يثبت أنّه يملكه قبل ما
 * نبدّلو مفتاح الدخول)؛ وكي يتبدّل، تنبيهٌ يمشي للإيميل **القديم** (أمان). الأفعال في lib/actions/my-account.ts.
 */

export type EmailChangeAccount = { userId: string; supplierId: string | null; fullName: string; locale: Locale }

const emailKind = (account: EmailChangeAccount) => (account.supplierId ? ('notify.partner' as const) : ('notify.team' as const))

/**
 * يبعث رمز تبديل الإيميل للإيميل الجديد. الرمز لا يُكتب في سجلّ الإيميلات (نسخة بلا أرقام)، وإن لم يخرج يُبطَل: لا رمز
 * صالح بلا رسالة وصلت. ثلاثة رموز في الساعة وبينها دقيقة (decideAccountCode، نفس حدّ الاسترجاع).
 */
export async function emailChangeCode(account: EmailChangeAccount, newEmail: string): Promise<SendOutcome | 'wait' | 'limit'> {
  const recent = await recentUserCodes(account.userId)
  const decision = decideAccountCode({ sentInHour: recent.count, lastSentAt: recent.last, now: Date.now() })
  if (decision !== 'send') return decision

  const issued = await issueUserEmailCode(account.userId, newEmail, EMAIL_CODE_TTL_MINUTES)
  if (!issued) return 'failed'
  const s = getDict(account.locale).space
  const notice = (code: string): EmailData['notice'] => ({
    subject: s.emailChangeSubject,
    intro: [s.emailChangeIntro],
    recap: [
      [s.resetMailCode, ltr(code)],
      [s.resetMailValid, s.resetMailValidFor],
    ],
    next: [s.emailChangeNext, `${s.resetMailNotYou} ${ltr(companyPhoneLabel())}`],
    link: [s.emailChangeLink, `${siteUrl()}/${account.locale}/fournisseur/compte`],
  })
  const outcome = await sendSecretEmail({
    kind: emailKind(account),
    topic: accountSecretTopic(emailKind(account)),
    to: newEmail,
    toName: account.fullName,
    supplierId: account.supplierId,
    locale: account.locale,
    actorId: null,
    data: { company: account.fullName, notice: notice(HIDDEN_CODE) },
    secretData: { company: account.fullName, notice: notice(spacedCode(issued.code)) },
  })
  if (outcome !== 'sent') await cancelUserCodes(account.userId)
  return outcome
}

/** تنبيه للإيميل القديم أنّ مفتاح الدخول تبدّل — أمان، بذل جهد (ما يوقفش العملية إن فشل) */
export async function emailChangeAlertOld(account: EmailChangeAccount, oldEmail: string): Promise<void> {
  const s = getDict(account.locale).space
  const notice: EmailData['notice'] = {
    subject: s.emailChangeAlertSubject,
    intro: [s.emailChangeAlertIntro],
    recap: [],
    next: [`${s.emailChangeAlertNotYou} ${ltr(companyPhoneLabel())}`],
    link: null,
  }
  await sendEmail({
    kind: emailKind(account),
    topic: accountSecretTopic(emailKind(account)),
    to: oldEmail,
    toName: account.fullName,
    supplierId: account.supplierId,
    locale: account.locale,
    actorId: null,
    data: { company: account.fullName, notice },
  })
}
