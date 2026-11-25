'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff, requireSupplier } from '@/lib/auth'
import { normalizePhone } from '@/lib/citizens'
import { isEmailAddress, opt, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { revalidatePath } from '@/lib/revalidate'
import { REFERRAL_DAILY_LIMIT, referralProblem, referralSource } from '@/lib/opening'
import { countReferralsToday } from '@/lib/opening-queries'
import { SUPPLIER_CATEGORIES } from '@/lib/partners'
import { getDuplicateCandidates } from '@/lib/prospect-queries'
import { findDuplicates, isProspectTrade } from '@/lib/prospects'
import { sb } from '@/lib/supabase'

/**
 * «كل شريك ينجم يعرّفنا على شريك آخر» (الـCRM، الدفعة الرابعة، 25/11/2026). الشريك يكتب الشركة من فضاءو، وتولّي
 * بطاقة «جديد» في الـCRM، مصدرها «إحالة من FRN-…»، بلا مسؤول حتّى يوزّعها المنسّق. كي تكون عندنا من قبل (نفس
 * الاسم، التليفون ولّا الإيميل) ما تتزادش. ما فمّا حتّى وعد ولا مقابل.
 */
export async function referPartnerAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireSupplier(locale)
  const page = `/${locale}/fournisseur/parrainage`
  const name = str(form, 'company_name').replace(/\s+/g, ' ').slice(0, 160)
  const rawPhone = str(form, 'phone')
  const phone = rawPhone ? normalizePhone(rawPhone) : null
  const email = str(form, 'email').toLowerCase().slice(0, 254) || null
  const trade = str(form, 'trade')
  const problem = referralProblem({ name, rawPhone, phone, email, emailOk: !!email && isEmailAddress(email), trade, tradeOk: isProspectTrade(trade) })
  if (problem) redirect(withFlash(page, 'err', `referral_${problem}`))
  if ((await countReferralsToday(session.supplierId)) >= REFERRAL_DAILY_LIMIT) redirect(withFlash(page, 'err', 'referral_too_many'))

  // عندنا من قبل: ما نزيدوهاش، وما نقولولوش شكون ولا وين وصلنا معاها
  if (findDuplicates({ name, phone, email }, await getDuplicateCandidates()).length > 0) redirect(withFlash(page, 'ok', 'referral_known'))

  const { data: me } = await sb().from('suppliers').select('ref').eq('id', session.supplierId).maybeSingle()
  const governorate = /^\d{2}$/.test(str(form, 'governorate')) ? str(form, 'governorate') : null
  const { data: row, error } = await sb()
    .from('partner_prospects')
    .insert({
      company_name: name,
      trade: trade || null,
      phone,
      email,
      contact_name: opt(form, 'contact_name')?.slice(0, 120) ?? null,
      governorate_code: governorate,
      coverage: governorate ? [governorate] : [],
      source: referralSource((me?.ref as string | undefined) ?? '—'),
      note: opt(form, 'note')?.slice(0, 500) ?? null,
      referred_by: session.supplierId,
    })
    .select('id, ref')
    .single()
  if (error || !row) redirect(withFlash(page, 'err', 'generic'))

  await audit({ userId: session.userId, fullName: session.fullName }, 'prospect.referral', 'partner_prospect', row.id as string, { after: { ref: row.ref, company_name: name, by: me?.ref ?? null } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'referral_sent'))
}

/** الأصناف الأساسية للفتح: المنسّق يختارها من أصناف المزوّدين */
export async function saveOpeningSettingsAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.followup')
  const page = `/${locale}/admin/prospection/ouverture`
  const basic = [...new Set(form.getAll('basic').map(String))].filter((c) => (SUPPLIER_CATEGORIES as readonly string[]).includes(c))
  const { data: before } = await sb().from('opening_settings').select('basic_categories').eq('id', true).maybeSingle()
  const { error } = await sb().from('opening_settings').update({ basic_categories: basic, updated_by: actor.userId, updated_at: new Date().toISOString() }).eq('id', true)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await audit(actor, 'opening.settings', 'opening_settings', null, { before: { basic_categories: before?.basic_categories ?? [] }, after: { basic_categories: basic } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'opening_saved'))
}
