import type { EmailKind, EmailLocale } from '@/lib/email-templates'

/**
 * من أنا عنوان يخرج الإيميل للحريف ولا للشريك (صاحب المشروع، 21/11/2026: «every role fill its own email …
 * its to the clients from us»). كلّ دور موظّف عندو عنوانو (commercial@، finance@…)، وكلّ حالة تخرج من دور.
 *
 * التنبيهات الداخلية (للفريق) ما تدخلش هنا: تقعد على بريد الفريق. والـ10 عناوين الكلّ يصبّو في نفس
 * الصندوق contact@، فالحريف كي يجاوب يرجع الجواب لنفس العنوان اللي جاه منو.
 *
 * دوالّ صافية: لا قاعدة ولا شبكة.
 */

export const SENDER_TOPICS = ['client.offer', 'client.request', 'partner.account', 'partner.packs', 'partner.leads'] as const
export type SenderTopic = (typeof SENDER_TOPICS)[number]
export const isSenderTopic = (v: string): v is SenderTopic => (SENDER_TOPICS as readonly string[]).includes(v)

/** الحالات اللي تمشي للحريف، ثمّ اللي تمشي للشريك: نفس الترتيب في الشاشة */
export const CLIENT_TOPICS: readonly SenderTopic[] = ['client.offer', 'client.request']
export const PARTNER_TOPICS: readonly SenderTopic[] = ['partner.account', 'partner.packs', 'partner.leads']

/**
 * حالة كلّ نوع إيميل. `notify.client` يتقسم حسب الحدث (عرض ولّا متابعة مطلب) فيُعطى من عند من ينادي؛
 * إيميلات الفريق والتجربة والمكتوب باليد: null (المكتوب باليد يختار دورو بيدّو).
 */
export function topicOfKind(kind: EmailKind, notice?: string | null): SenderTopic | null {
  switch (kind) {
    case 'partner.welcome':
    case 'partner.activated':
      return 'partner.account'
    case 'pack.requested':
    case 'pack.subscribed':
    case 'pack.ending':
    case 'pack.ended':
    case 'pack.reminder':
    case 'payment.pack':
      return 'partner.packs'
    // a client's payment on his project: from whoever follows his file
    case 'payment.client':
      return 'client.request'
    case 'notify.partner':
      return 'partner.leads'
    case 'notify.client':
      return notice === 'offer_sent' ? 'client.offer' : 'client.request'
    default:
      return null
  }
}

/**
 * رموز الحساب (استرجاع كلمة السرّ، تأكيد الإيميل، تبديل الإيميل — 12/12/2026): `notify.partner` وحدها تعطي
 * «partner.leads» (عون تجاري)، والرمز حاجة حساب: الشريك من «الترحيب وتفعيل الحساب»، الحريف من «متابعة المطلب»
 * (ما فمّاش حالة حساب للحريف)، والفريق من العنوان الرئيسي.
 */
export type AccountMailKind = 'notify.partner' | 'notify.client' | 'notify.team'
export function accountSecretTopic(kind: AccountMailKind): SenderTopic | null {
  return kind === 'notify.partner' ? 'partner.account' : kind === 'notify.client' ? 'client.request' : null
}

export type RoleSender = { code: string; name_ar: string; name_fr: string; email: string | null }
export type ResolvedSender = { roleCode: string; email: string; name: string; signature: string }

const BRAND: Record<EmailLocale, string> = { ar: 'اللَّبنة', fr: 'AL LABINA' }
const TEAM: Record<EmailLocale, string> = { ar: 'فريق اللَّبنة', fr: 'L’équipe AL LABINA' }

/** «اللَّبنة — عون تجاري» بجانب العنوان، و«عون تجاري — فريق اللَّبنة» تحت الرسالة، بلغة الرسالة */
export function senderFromRole(role: RoleSender | null | undefined, locale: EmailLocale): ResolvedSender | null {
  if (!role?.email) return null
  const roleName = (locale === 'fr' ? role.name_fr : role.name_ar).trim()
  return { roleCode: role.code, email: role.email, name: `${BRAND[locale]} — ${roleName}`, signature: `${roleName} — ${TEAM[locale]}` }
}

const ADDRESS = /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/
/** ما يُحفظ من خانة «إيميل الدور»: فارغ = بلا عنوان؛ غير صالح = خطأ */
export function cleanRoleEmail(raw: string | null | undefined): { ok: true; email: string | null } | { ok: false } {
  const v = (raw ?? '').trim().toLowerCase()
  if (!v) return { ok: true, email: null }
  return v.length <= 254 && ADDRESS.test(v) ? { ok: true, email: v } : { ok: false }
}
