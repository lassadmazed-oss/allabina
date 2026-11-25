'use server'

import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { isEquipmentUnit, isLaborUnit } from '@/lib/estimate-rules'
import { parseDecimal } from '@/lib/format'
import { CODE_PATTERN, isUuid, opt, slugify, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'

/**
 * تعريفات اليد العاملة والمعدّات — «Gestion des tarifs de main-d'œuvre» (§15، المرحلة 2).
 * تبديل تعريفة = إصدار جديد؛ القديمة تبقى في التاريخ (القاعدة ترفض تعديل رقمها).
 * والديفي يحفظ التعريفة على سطره: تعريفة تتبدّل غداً لا تمسّ ديفي الأمس.
 */

const MAX_AMOUNT = 100_000_000

export async function saveLaborCategoryAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'rates.labor')
  const page = `/${locale}/admin/tarifs`

  const nameAr = str(form, 'name_ar')
  const nameFr = str(form, 'name_fr')
  const code = slugify(nameFr)
  if (nameAr.length < 2 || nameFr.length < 2) redirect(withFlash(page, 'err', 'name_required'))
  if (!CODE_PATTERN.test(code)) redirect(withFlash(page, 'err', 'code_invalid'))

  const { data: tail } = await sb().from('labor_categories').select('sort').order('sort', { ascending: false }).limit(1).maybeSingle()
  const payload = { name_ar: nameAr, name_fr: nameFr, code, sort: ((tail?.sort as number | undefined) ?? 0) + 10 }
  const { data, error } = await sb().from('labor_categories').insert(payload).select('id').single()
  if (error || !data) redirect(withFlash(page, 'err', error?.code === '23505' ? 'code_taken' : 'generic'))

  await audit(actor, 'labor.create', 'labor_category', data.id, { after: payload })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'created'))
}

export async function toggleLaborCategoryAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'rates.labor')
  const page = `/${locale}/admin/tarifs`
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(page, 'err', 'not_found'))

  const { data: row } = await sb().from('labor_categories').select('id, is_active').eq('id', id).maybeSingle()
  if (!row) redirect(withFlash(page, 'err', 'not_found'))

  const next = !row.is_active
  const { error } = await sb().from('labor_categories').update({ is_active: next }).eq('id', id)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, next ? 'labor.enable' : 'labor.disable', 'labor_category', id)
  revalidatePath(page)
  redirect(withFlash(page, 'ok', next ? 'enabled' : 'disabled'))
}

export async function setLaborRateAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'rates.labor')
  const page = `/${locale}/admin/tarifs`

  const categoryId = str(form, 'labor_category_id')
  const unit = str(form, 'unit')
  const governorate = opt(form, 'governorate')
  const amount = parseDecimal(str(form, 'amount'))
  if (!isUuid(categoryId)) redirect(withFlash(page, 'err', 'not_found'))
  if (!isLaborUnit(unit)) redirect(withFlash(page, 'err', 'unit_required'))
  if (amount === null || amount <= 0 || amount > MAX_AMOUNT) redirect(withFlash(page, 'err', 'amount_invalid'))

  if (governorate) {
    const { data: gov } = await sb().from('governorates').select('code').eq('code', governorate).maybeSingle()
    if (!gov) redirect(withFlash(page, 'err', 'zone_required'))
  }

  const { data, error } = await sb().rpc('set_labor_rate', {
    p_category: categoryId,
    p_unit: unit,
    p_gov: governorate,
    p_amount: amount,
    p_note: opt(form, 'note'),
    p_actor: actor.userId,
  })
  if (error) redirect(withFlash(page, 'err', error.message.includes('not found') ? 'not_found' : 'generic'))

  await audit(actor, 'rate.labor', 'labor_rate', String(data), { after: { labor_category_id: categoryId, unit, governorate, amount } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'rate_set'))
}

/** معدّة جديدة، أو تعريفة جديدة لمعدّة موجودة (نفس الرمز) */
export async function setEquipmentRateAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'rates.labor')
  const page = `/${locale}/admin/tarifs`

  const nameAr = str(form, 'name_ar')
  const nameFr = str(form, 'name_fr')
  const code = str(form, 'code') || slugify(nameFr)
  const unit = str(form, 'unit')
  const amount = parseDecimal(str(form, 'amount'))
  if (nameAr.length < 2 || nameFr.length < 2) redirect(withFlash(page, 'err', 'name_required'))
  if (!CODE_PATTERN.test(code)) redirect(withFlash(page, 'err', 'code_invalid'))
  if (!isEquipmentUnit(unit)) redirect(withFlash(page, 'err', 'unit_required'))
  if (amount === null || amount <= 0 || amount > MAX_AMOUNT) redirect(withFlash(page, 'err', 'amount_invalid'))

  const { data, error } = await sb().rpc('set_equipment_rate', {
    p_code: code,
    p_name_ar: nameAr,
    p_name_fr: nameFr,
    p_unit: unit,
    p_amount: amount,
    p_note: opt(form, 'note'),
    p_actor: actor.userId,
  })
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, 'rate.equipment', 'equipment_rate', String(data), { after: { code, unit, amount } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'rate_set'))
}
