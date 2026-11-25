'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { normalizePhone } from '@/lib/citizens'
import { isUuid, opt, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { PROSPECT_LIMITS, isProspectStatus, isProspectTrade, prospectGroup } from '@/lib/prospects'
import { sb } from '@/lib/supabase'

/**
 * «من نتّصل بهم» (lib/prospects.ts): الفريق يسجّل أين وصل مع كلّ واحد، ويزيد جديداً في بابه.
 * لا شيء من هنا يُنشر، ولا يُنشئ حساباً ولا شريكاً: الشركة تصير شريكاً حين تسجّل هي وتأخذ باكاً.
 */

const PAGE = (locale: string) => `/${locale}/admin/prospection`

/** أين وصلنا مع الشركة، مع ملاحظة (من كلّمنا، ماذا قالت، متى نعاود) */
export async function setProspectStatusAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.followup')
  const page = PAGE(locale)
  const back = str(form, 'back').startsWith(page) ? str(form, 'back') : page
  const id = str(form, 'id')
  const status = str(form, 'status')
  if (!isUuid(id) || !isProspectStatus(status)) redirect(withFlash(back, 'err', 'not_found'))

  const { data: before } = await sb().from('partner_prospects').select('id, ref, status, note, phone').eq('id', id).maybeSingle()
  if (!before) redirect(withFlash(back, 'err', 'not_found'))

  const note = opt(form, 'note')?.slice(0, PROSPECT_LIMITS.note) ?? null
  const rawPhone = str(form, 'phone')
  const phone = rawPhone ? normalizePhone(rawPhone) : null
  if (rawPhone && !phone) redirect(withFlash(back, 'err', 'phone_invalid'))

  const { error } = await sb().from('partner_prospects').update({ status, note, phone, updated_by: actor.userId }).eq('id', id)
  if (error) redirect(withFlash(back, 'err', 'generic'))

  await audit(actor, 'prospect.status', 'partner_prospect', id, {
    before: { status: before.status, note: before.note, phone: before.phone },
    after: { ref: before.ref, status, phone },
    note,
  })
  revalidatePath(page)
  redirect(withFlash(back, 'ok', 'prospect_status'))
}

/** واحد جديد نتّصل به (شركة، معماري، مهندس، طوبوغرافي)، في بابه */
export async function addProspectAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.followup')
  const trade = str(form, 'trade')
  // نرجع إلى باب من زيد: المعماري مع المعماريين، الطوبوغرافي مع الطوبوغرافيين
  const page = `${PAGE(locale)}?groupe=${prospectGroup(trade || null)}`
  const fail = (code: string): string => `${withFlash(page, 'err', code)}#new-prospect`

  const name = str(form, 'company_name')
  const rawPhone = str(form, 'phone')
  const phone = rawPhone ? normalizePhone(rawPhone) : null
  if (name.length < 2) redirect(fail('company_required'))
  if (trade && !isProspectTrade(trade)) redirect(fail('generic'))
  if (rawPhone && !phone) redirect(fail('phone_invalid'))

  const { data: row, error } = await sb()
    .from('partner_prospects')
    .insert({
      company_name: name.slice(0, PROSPECT_LIMITS.name),
      trade: trade || null,
      speciality: opt(form, 'speciality')?.slice(0, PROSPECT_LIMITS.speciality) ?? null,
      address: opt(form, 'address')?.slice(0, PROSPECT_LIMITS.address) ?? null,
      website: opt(form, 'website')?.slice(0, PROSPECT_LIMITS.website) ?? null,
      phone,
      note: opt(form, 'note')?.slice(0, PROSPECT_LIMITS.note) ?? null,
      created_by: actor.userId,
      updated_by: actor.userId,
    })
    .select('id, ref')
    .single()
  if (error || !row) redirect(fail('generic'))

  await audit(actor, 'prospect.create', 'partner_prospect', row.id as string, { after: { ref: row.ref, company_name: name, trade: trade || null } })
  revalidatePath(PAGE(locale))
  redirect(withFlash(page, 'ok', 'prospect_added'))
}
