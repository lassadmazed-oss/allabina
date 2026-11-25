'use server'

import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { normalizePhone } from '@/lib/citizens'
import { isEmail } from '@/lib/email-core'
import { isUuid, opt, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { PROVIDER_LIMITS, isProviderKind, isProviderStatus } from '@/lib/providers'
import { sb } from '@/lib/supabase'

/**
 * «مخابر ومكاتب مراقبة» (lib/providers.ts): الفريق يسجّل من اتّصل به ومن يخدم معه، ويزيد مخبراً أو
 * مكتباً. لا شيء من هنا يُنشر.
 */

const PAGE = (locale: string) => `/${locale}/admin/prestataires`

/** أين وصلنا مع المخبر أو المكتب، مع هاتفه وإيميله وملاحظة */
export async function setProviderStatusAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'projects.providers')
  const page = PAGE(locale)
  const back = str(form, 'back').startsWith(page) ? str(form, 'back') : page
  const id = str(form, 'id')
  const status = str(form, 'status')
  if (!isUuid(id) || !isProviderStatus(status)) redirect(withFlash(back, 'err', 'not_found'))

  const { data: before } = await sb().from('service_providers').select('id, ref, status, note, phone, email').eq('id', id).maybeSingle()
  if (!before) redirect(withFlash(back, 'err', 'not_found'))

  const note = opt(form, 'note')?.slice(0, PROVIDER_LIMITS.note) ?? null
  const rawPhone = str(form, 'phone')
  const phone = rawPhone ? normalizePhone(rawPhone) : null
  if (rawPhone && !phone) redirect(withFlash(back, 'err', 'phone_invalid'))
  const email = str(form, 'email').toLowerCase()
  if (email && !isEmail(email)) redirect(withFlash(back, 'err', 'email_invalid'))

  const { error } = await sb().from('service_providers').update({ status, note, phone, email: email || null, updated_by: actor.userId }).eq('id', id)
  if (error) redirect(withFlash(back, 'err', 'generic'))

  await audit(actor, 'provider.status', 'service_provider', id, {
    before: { status: before.status, note: before.note, phone: before.phone, email: before.email },
    after: { ref: before.ref, status, phone, email: email || null },
    note,
  })
  revalidatePath(page)
  redirect(withFlash(back, 'ok', 'provider_status'))
}

/** مخبر أو مكتب جديد */
export async function addProviderAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'projects.providers')
  const page = PAGE(locale)
  const fail = (code: string): string => `${withFlash(page, 'err', code)}#new-provider`

  const name = str(form, 'name')
  const kind = str(form, 'kind')
  const rawPhone = str(form, 'phone')
  const phone = rawPhone ? normalizePhone(rawPhone) : null
  const email = str(form, 'email').toLowerCase()
  if (name.length < 2) redirect(fail('company_required'))
  if (!isProviderKind(kind)) redirect(fail('generic'))
  if (rawPhone && !phone) redirect(fail('phone_invalid'))
  if (email && !isEmail(email)) redirect(fail('email_invalid'))

  const { data: row, error } = await sb()
    .from('service_providers')
    .insert({
      kind,
      name: name.slice(0, PROVIDER_LIMITS.name),
      speciality: opt(form, 'speciality')?.slice(0, PROVIDER_LIMITS.speciality) ?? null,
      address: opt(form, 'address')?.slice(0, PROVIDER_LIMITS.address) ?? null,
      website: opt(form, 'website')?.slice(0, PROVIDER_LIMITS.website) ?? null,
      phone,
      email: email || null,
      note: opt(form, 'note')?.slice(0, PROVIDER_LIMITS.note) ?? null,
      created_by: actor.userId,
      updated_by: actor.userId,
    })
    .select('id, ref')
    .single()
  if (error || !row) redirect(fail('generic'))

  await audit(actor, 'provider.create', 'service_provider', row.id as string, { after: { ref: row.ref, name, kind } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'provider_added'))
}
