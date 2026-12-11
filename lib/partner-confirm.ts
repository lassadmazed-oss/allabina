import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import { headers } from 'next/headers'
import { companyPhoneLabel } from '@/lib/company'
import { devLoginEnabled } from '@/lib/dev-login'
import { accountSecretTopic } from '@/lib/email-senders'
import type { EmailData } from '@/lib/email-templates'
import { emailPartnerSignup, sendSecretEmail, siteUrl, type SendOutcome } from '@/lib/emails'
import { ltr } from '@/lib/format'
import { getDict, nameOf, type Locale } from '@/lib/i18n'
import { isTrade } from '@/lib/partners'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'

/**
 * تأكيد إيميل الشريك (24/11/2026، «إيه، ابدا بتأكيد الإيميل للشريك»).
 *
 * «سجّل شركتك» يفتح الحساب «يستنّى تأكيد الإيميل»: ما يدخل بيه حدّ، الفريق ما يتنبّهش، والترحيب ما
 * يتبعثش. يوصلو رابط على الإيميل اللي كتبو (مع ملخّص تسجيلو كامل)؛ كي يحلّو ويضغط «أكّد إيميلي»
 * الحساب يتأكّد، يدخل لفضائو، ويوصلو الترحيب والفريق يتنبّه.
 *
 * الرابط: 32 بايت عشوائية، بصمتو وحدها في القاعدة، صالح يومين، مرّة واحدة، ورابط جديد يبطل اللي قبلو.
 * في سجلّ الإيميلات تتحفظ نسخة بلا الرابط (sendSecretEmail).
 */

export const CONFIRM_TTL_HOURS = 48
/** «ابعثلي رابط جديد»: ثلاثة في الساعة لنفس الحساب، ودقيقة بين واحد وواحد */
export const RESENDS_PER_HOUR = 3
export const RESEND_GAP_SECONDS = 60

const tokenHash = (token: string): string => createHash('sha256').update(token).digest('hex')
const isToken = (v: string): boolean => /^[A-Za-z0-9_-]{43}$/.test(v)

/** صفحة التأكيد بالرابط: الزرّ فيها، والضغطة (موش الحلّان) هي اللي تأكّد — برامج الإيميل تحلّ الروابط وحدها */
export const confirmPage = (locale: string, token: string): string => `/${locale}/fournisseur/confirmer?t=${token}`
export const verifyPage = (locale: string): string => `/${locale}/fournisseur/inscription/verifier`

/** جهاز التطوير (نفس أقفال الدخول السريع): ما يخرج حتّى إيميل، والرابط يتحلّ على الشاشة */
export const onDevMachine = async (): Promise<boolean> => devLoginEnabled((await headers()).get('host'))

type Account = { userId: string; supplierId: string; email: string; locale: Locale }

/** حساب شريك ما تأكّدش إيميلو، بإيميل دخولو — ولّا لا شيء */
export async function unconfirmedPartnerByEmail(email: string): Promise<Account | null> {
  const { data: users } = await sb().from('users').select('id, email, locale').eq('email', email).eq('kind', 'supplier').eq('status', 'active').limit(2)
  const rows = (users ?? []) as { id: string; email: string; locale: string | null }[]
  if (rows.length !== 1) return null
  const { data: supplier } = await sb().from('suppliers').select('id').eq('user_id', rows[0].id).is('email_confirmed_at', null).maybeSingle()
  if (!supplier) return null
  return { userId: rows[0].id, supplierId: supplier.id as string, email: rows[0].email, locale: rows[0].locale === 'fr' ? 'fr' : 'ar' }
}

/** كم رابط خرج لهذا الحساب في الساعة، ووقتاش آخرهم: «wait» · «limit» · «send» */
export async function resendDecision(userId: string, now: number = Date.now()): Promise<'send' | 'wait' | 'limit'> {
  const since = new Date(now - 3600_000).toISOString()
  const { data } = await sb().from('email_confirmations').select('created_at').eq('user_id', userId).gte('created_at', since).order('created_at', { ascending: false })
  const stamps = ((data ?? []) as { created_at: string }[]).map((r) => new Date(r.created_at).getTime())
  if (stamps.length && now - stamps[0] < RESEND_GAP_SECONDS * 1000) return 'wait'
  if (stamps.length >= RESENDS_PER_HOUR) return 'limit'
  return 'send'
}

/**
 * يولّد رابط ويبعثو للإيميل اللي سجّل بيه، مع ملخّص تسجيلو. يرجع الرابط (لجهاز التطوير وحدو) ونتيجة
 * البعث. ما خرجش: الرابط يبطل (ما يبقاش رابط صالح ما وصل لحدّ).
 */
export async function sendPartnerConfirmation(account: Account): Promise<{ outcome: SendOutcome; token: string | null }> {
  const token = randomBytes(32).toString('base64url')
  const now = new Date()
  await sb().from('email_confirmations').update({ used_at: now.toISOString() }).eq('user_id', account.userId).is('used_at', null)
  const { error } = await sb()
    .from('email_confirmations')
    .insert({ user_id: account.userId, email: account.email, token_hash: tokenHash(token), expires_at: new Date(now.getTime() + CONFIRM_TTL_HOURS * 3600_000).toISOString() })
  if (error) return { outcome: 'failed', token: null }

  const { data: s } = await sb().from('suppliers').select('company_name, contact_name, phone, trade, governorate_code').eq('id', account.supplierId).maybeSingle()
  const t = getDict(account.locale)
  const c = t.confirm
  const governorate = s?.governorate_code ? (await getGovernorates()).find((g) => g.code === s.governorate_code) : undefined
  const recap: [string, string][] = [
    [c.mailCompany, (s?.company_name as string | undefined) ?? ''],
    [c.mailContact, (s?.contact_name as string | undefined) ?? ''],
    ...(s?.phone ? ([[c.mailPhone, ltr(s.phone as string)]] as [string, string][]) : []),
    ...(s?.trade && isTrade(s.trade as string) ? ([[c.mailTrade, t.partners.trades[s.trade as keyof typeof t.partners.trades]]] as [string, string][]) : []),
    ...(governorate ? ([[c.mailGovernorate, nameOf(account.locale, governorate)]] as [string, string][]) : []),
    [c.mailLogin, ltr(account.email)],
    [c.mailState, c.mailStateWaiting],
    [c.mailValid, c.mailValidFor],
  ]
  const notice = (link: string): EmailData['notice'] => ({
    subject: c.mailSubject,
    intro: [c.mailIntro],
    recap,
    next: [c.mailNext, `${c.mailNotYou} ${ltr(companyPhoneLabel())}`],
    link: [c.mailLink, link],
  })
  const company = (s?.company_name as string | undefined) ?? account.email
  const outcome = await sendSecretEmail({
    kind: 'notify.partner',
    // حاجة حساب، موش «طلبات»: من مرسل «الترحيب وتفعيل الحساب» (12/12/2026)
    topic: accountSecretTopic('notify.partner'),
    to: account.email,
    toName: company,
    supplierId: account.supplierId,
    locale: account.locale,
    actorId: null,
    // في السجلّ: الرابط مخبّي — يمشي لصفحة «تثبّت من إيميلك» موش للتأكيد
    data: { company, notice: notice(`${siteUrl()}${verifyPage(account.locale)}`) },
    secretData: { company, notice: notice(`${siteUrl()}${confirmPage(account.locale, token)}`) },
  })
  if (outcome !== 'sent' && !(await onDevMachine())) {
    await sb().from('email_confirmations').update({ used_at: new Date().toISOString() }).eq('token_hash', tokenHash(token)).is('used_at', null)
    return { outcome, token: null }
  }
  return { outcome, token }
}

/** لصفحة التأكيد، بلا ما يستهلكو: الرابط صالح؟ ولأيّ شركة */
export async function peekConfirmation(token: string): Promise<{ company: string } | null> {
  if (!isToken(token)) return null
  const { data } = await sb().from('email_confirmations').select('user_id, expires_at, used_at').eq('token_hash', tokenHash(token)).maybeSingle()
  if (!data || data.used_at || new Date(data.expires_at as string).getTime() < Date.now()) return null
  const { data: supplier } = await sb().from('suppliers').select('company_name, email_confirmed_at').eq('user_id', data.user_id).maybeSingle()
  if (!supplier || supplier.email_confirmed_at) return null
  return { company: supplier.company_name as string }
}

/** يستهلك الرابط مرّة واحدة (طلبان في نفس اللحظة: واحد وحدو): الحساب وإيميلو، ولّا لا شيء */
export async function consumeConfirmation(token: string): Promise<{ userId: string; email: string } | null> {
  if (!isToken(token)) return null
  const { data } = await sb()
    .from('email_confirmations')
    .update({ used_at: new Date().toISOString() })
    .eq('token_hash', tokenHash(token))
    .is('used_at', null)
    .gt('expires_at', new Date().toISOString())
    .select('user_id, email')
    .maybeSingle()
  return data ? { userId: data.user_id as string, email: data.email as string } : null
}

/**
 * يأكّد إيميل حساب الشريك: خادم التوثيق (يولّي يدخل) والسطر في القاعدة (الفريق يتنبّه، والترحيب يتبعث
 * مرّة وحدة). يُنادى بعد الرابط، وكي يفعّل الفريق شريك بعد ما كلّمو. يرجع true إن تأكّد توّا.
 */
export async function confirmPartnerAccount(supplierId: string, opts: { welcome: boolean }): Promise<boolean> {
  const { data: supplier } = await sb().from('suppliers').select('user_id, email_confirmed_at').eq('id', supplierId).maybeSingle()
  if (!supplier?.user_id || supplier.email_confirmed_at) return false
  const { error } = await sb().auth.admin.updateUserById(supplier.user_id as string, { email_confirm: true })
  if (error) return false
  const { data: marked } = await sb().from('suppliers').update({ email_confirmed_at: new Date().toISOString() }).eq('id', supplierId).is('email_confirmed_at', null).select('id').maybeSingle()
  if (!marked) return false
  await sb().from('email_confirmations').update({ used_at: new Date().toISOString() }).eq('user_id', supplier.user_id).is('used_at', null)
  // «الميل يجيه من اللَّبنة»: ملخّص تسجيله، وتنبيه للفريق ليتّصل به — كيما قبل، أمّا بعد التأكيد
  if (opts.welcome) await emailPartnerSignup(supplierId)
  return true
}
