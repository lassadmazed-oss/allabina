'use server'

import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { directData } from '@/lib/direct-email-data'
import { clientTarget, partnerTarget } from '@/lib/direct-email'
import { isEmail } from '@/lib/email-core'
import { getStaffRoleEmails } from '@/lib/email-sender-queries'
import { SENDER_TOPICS, cleanRoleEmail } from '@/lib/email-senders'
import { emailTestTo, sendEmailRow } from '@/lib/emails'
import { isUuid, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'

/**
 * شاشة «الإيميلات» (21/11/2026): كلّ دور وإيميلو، كلّ حالة من أنا دور تخرج، وتجربة لأيّ عنوان.
 * والإيميل المكتوب باليد للحريف ولا للشريك. كلّ زرّ يرجّع لصفحة تورّي النتيجة فوق، بالتفاصيل.
 */

/** الدور المختار: دور موظّف موجود، وإلّا لا شيء (العنوان الرئيسي) */
async function staffRole(code: string): Promise<string | null> {
  if (!code) return null
  return (await getStaffRoleEmails()).some((r) => r.code === code) ? code : null
}

export async function saveEmailSettingsAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'users.manage')
  const page = `/${locale}/admin/emails`
  const roles = await getStaffRoleEmails()

  const emails: { code: string; email: string | null }[] = []
  for (const r of roles) {
    const clean = cleanRoleEmail(str(form, `role_${r.code}`))
    // the refusal names the role (manager 09/12, settings sweep C): the page reads `?role=` and says which box
    if (!clean.ok) {
      redirect(`${withFlash(`${page}?role=${encodeURIComponent(r.code)}`, 'err', 'role_email_invalid')}#roles`)
    }
    emails.push({ code: r.code, email: clean.email })
  }
  const topics: { topic: string; role_code: string | null }[] = []
  for (const topic of SENDER_TOPICS) {
    const code = str(form, `topic_${topic}`)
    topics.push({ topic, role_code: roles.some((r) => r.code === code) ? code : null })
  }

  for (const e of emails) {
    const before = roles.find((r) => r.code === e.code)?.email ?? null
    if (before === e.email) continue
    const { error } = await sb().from('roles').update({ email: e.email }).eq('code', e.code).eq('kind', 'staff')
    if (error) redirect(`${withFlash(page, 'err', 'generic')}#roles`)
  }
  const now = new Date().toISOString()
  const { error } = await sb()
    .from('email_senders')
    .upsert(topics.map((t) => ({ ...t, updated_by: actor.userId, updated_at: now })), { onConflict: 'topic' })
  if (error) redirect(`${withFlash(page, 'err', 'generic')}#roles`)

  await audit(actor, 'emails.settings', 'email_senders', null, { before: roles.map((r) => ({ code: r.code, email: r.email })), after: { emails, topics } })
  revalidatePath(page)
  redirect(`${withFlash(page, 'ok', 'emails_saved')}#roles`)
}

/** تجربة لأيّ عنوان، من دور مختار: النتيجة (سطرها بالتفاصيل) فوق الصفحة */
export async function sendTestToAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'users.manage')
  const page = `/${locale}/admin/emails`
  const to = str(form, 'to').toLowerCase()
  if (!isEmail(to)) redirect(`${withFlash(page, 'err', 'email_to_invalid')}#test`)
  const role = await staffRole(str(form, 'role'))
  const { outcome, id } = await emailTestTo({ to, role, locale, actorId: actor.userId })
  await audit(actor, 'emails.test', 'email_outbox', id, { after: { to, role, outcome } })
  revalidatePath(page)
  redirect(id ? `${page}?mail=${id}` : `${withFlash(page, 'err', outcome === 'no_address' ? 'email_none' : 'email_failed')}#test`)
}

/**
 * الإيميل المكتوب باليد. الملخّص يتحسب من القاعدة، واللغة لغة الحريف ولا الشريك. الرجوع لورقتو،
 * والنتيجة فوق.
 */
export async function sendDirectEmailAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const audience = str(form, 'audience') === 'partner' ? 'partner' : 'client'
  const actor = await requireStaff(locale, audience === 'client' ? 'citizens.email' : 'suppliers.email')
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(`/${locale}/admin`, 'err', 'not_found'))
  const sheet = audience === 'client' ? `/${locale}/admin/citoyens/${id}` : `/${locale}/admin/fournisseurs/${id}`
  const composer = `${sheet}/email`

  const subject = str(form, 'subject').slice(0, 180)
  const message = str(form, 'message').slice(0, 6000)
  if (subject.length < 3) redirect(withFlash(composer, 'err', 'email_subject_required'))
  if (message.length < 2) redirect(withFlash(composer, 'err', 'email_message_required'))

  const target = audience === 'client' ? await clientTarget(id) : await partnerTarget(id)
  if (!target) redirect(withFlash(`/${locale}/admin`, 'err', 'not_found'))
  if (!target.email) redirect(withFlash(composer, 'err', 'email_none'))
  const role = await staffRole(str(form, 'role'))

  const { outcome, id: mailId } = await sendEmailRow({
    kind: audience === 'client' ? 'direct.client' : 'direct.partner',
    to: target.email,
    toName: target.name,
    citizenId: audience === 'client' ? id : null,
    supplierId: audience === 'partner' ? id : null,
    locale: target.locale,
    role,
    data: directData(target, subject, message),
    actorId: actor.userId,
  })
  await audit(actor, 'emails.direct', audience === 'client' ? 'citizen' : 'supplier', id, { after: { role, subject, outcome } })
  revalidatePath(sheet)
  redirect(mailId ? `${sheet}?mail=${mailId}#mail-result` : withFlash(composer, 'err', 'email_failed'))
}
