'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { isProjectStatus } from '@/lib/estimate-rules'
import { parseDecimal } from '@/lib/format'
import { CODE_PATTERN, isUuid, opt, slugify, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'

/**
 * المشاريع ولوطات الأشغال — كرّاس الشروط §5.2 و§5.3.
 * كلّ عملية: صلاحية ← فحص ← كتابة ← سجلّ تدقيق ← رجوع برسالة.
 */

// ───────────────────────────────────────────────── المشاريع

export async function saveProjectAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'projects.manage')
  const base = `/${locale}/admin/projets`

  const id = str(form, 'id')
  const page = id ? `${base}/${id}` : `${base}/nouveau`
  const name = str(form, 'name')
  const typeCode = str(form, 'project_type_code')
  const governorate = str(form, 'governorate_code')
  const level = str(form, 'finishing_level_code')
  const leadId = str(form, 'technical_lead_id')
  const area = parseDecimal(str(form, 'built_area_m2'))
  const floors = Number.parseInt(str(form, 'floors'), 10)
  const dwellings = Number.parseInt(str(form, 'dwellings'), 10)

  // الحقول التسعة إجبارية (§5.2) — التاريخ يكتبه النظام
  if (name.length < 2) redirect(withFlash(page, 'err', 'project_name'))
  if (!typeCode) redirect(withFlash(page, 'err', 'type_required'))
  if (!governorate) redirect(withFlash(page, 'err', 'zone_required'))
  if (area === null || area <= 0 || area > 1_000_000) redirect(withFlash(page, 'err', 'area_invalid'))
  if (!Number.isFinite(floors) || floors < 1 || floors > 60) redirect(withFlash(page, 'err', 'floors_invalid'))
  if (!Number.isFinite(dwellings) || dwellings < 1 || dwellings > 5000) redirect(withFlash(page, 'err', 'dwellings_invalid'))
  if (!level) redirect(withFlash(page, 'err', 'level_required'))
  if (!isUuid(leadId)) redirect(withFlash(page, 'err', 'lead_required'))

  const [{ data: type }, { data: gov }, { data: lvl }, { data: lead }] = await Promise.all([
    sb().from('project_types').select('code').eq('code', typeCode).eq('is_active', true).maybeSingle(),
    sb().from('governorates').select('code').eq('code', governorate).maybeSingle(),
    sb().from('finishing_levels').select('code').eq('code', level).maybeSingle(),
    sb().from('users').select('id').eq('id', leadId).eq('kind', 'staff').eq('status', 'active').maybeSingle(),
  ])
  if (!type) redirect(withFlash(page, 'err', 'type_required'))
  if (!gov) redirect(withFlash(page, 'err', 'zone_required'))
  if (!lvl) redirect(withFlash(page, 'err', 'level_required'))
  if (!lead) redirect(withFlash(page, 'err', 'lead_required'))

  const payload = {
    name,
    project_type_code: typeCode,
    governorate_code: governorate,
    address: opt(form, 'address'),
    built_area_m2: area,
    floors,
    dwellings,
    finishing_level_code: level,
    technical_lead_id: leadId,
    notes: opt(form, 'notes'),
  }

  if (id) {
    if (!isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))
    const { data: before } = await sb().from('projects').select('*').eq('id', id).maybeSingle()
    if (!before) redirect(withFlash(base, 'err', 'not_found'))
    const { error } = await sb().from('projects').update(payload).eq('id', id)
    if (error) redirect(withFlash(page, 'err', 'generic'))
    await audit(actor, 'project.update', 'project', id, { before, after: payload })
    revalidatePath(base)
    redirect(withFlash(page, 'ok', 'saved'))
  }

  const { data, error } = await sb()
    .from('projects')
    .insert({ ...payload, created_by: actor.userId })
    .select('id, ref')
    .single()
  if (error || !data) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, 'project.create', 'project', data.id, { after: { ref: data.ref, ...payload } })
  revalidatePath(base)
  redirect(withFlash(`${base}/${data.id}`, 'ok', 'project_created'))
}

export async function setProjectStatusAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'projects.manage')
  const base = `/${locale}/admin/projets`
  const id = str(form, 'id')
  const to = str(form, 'to')
  if (!isUuid(id) || !isProjectStatus(to)) redirect(withFlash(base, 'err', 'not_found'))

  const { data: before } = await sb().from('projects').select('id, status').eq('id', id).maybeSingle()
  if (!before) redirect(withFlash(base, 'err', 'not_found'))

  const { error } = await sb().from('projects').update({ status: to }).eq('id', id)
  if (error) redirect(withFlash(`${base}/${id}`, 'err', 'generic'))

  await audit(actor, 'project.status', 'project', id, { before: { status: before.status }, after: { status: to } })
  revalidatePath(base)
  redirect(withFlash(`${base}/${id}`, 'ok', 'saved'))
}

// ───────────────────────────────────────────────── اللوطات

export async function saveLotAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'projects.manage')
  const base = `/${locale}/admin/lots`

  const id = str(form, 'id')
  const page = id ? `${base}?edit=${id}` : base
  const nameAr = str(form, 'name_ar')
  const nameFr = str(form, 'name_fr')
  const code = str(form, 'code') || slugify(nameFr)
  if (nameAr.length < 2 || nameFr.length < 2) redirect(withFlash(page, 'err', 'name_required'))
  if (!CODE_PATTERN.test(code)) redirect(withFlash(page, 'err', 'code_invalid'))

  // بلا ترتيب مكتوب، اللوط الجديد يأتي آخراً
  let sort = Number.parseInt(str(form, 'sort'), 10)
  if (!Number.isFinite(sort)) {
    const { data: tail } = await sb().from('work_categories').select('sort').order('sort', { ascending: false }).limit(1).maybeSingle()
    sort = ((tail?.sort as number | undefined) ?? 0) + 10
  }
  const payload = { name_ar: nameAr, name_fr: nameFr, code, sort }

  if (id) {
    if (!isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))
    const { data: before } = await sb().from('work_categories').select('*').eq('id', id).maybeSingle()
    if (!before) redirect(withFlash(base, 'err', 'not_found'))
    const { error } = await sb().from('work_categories').update(payload).eq('id', id)
    if (error) redirect(withFlash(page, 'err', error.code === '23505' ? 'code_taken' : 'generic'))
    await audit(actor, 'lot.update', 'work_category', id, { before, after: payload })
  } else {
    const { data, error } = await sb().from('work_categories').insert(payload).select('id').single()
    if (error || !data) redirect(withFlash(base, 'err', error?.code === '23505' ? 'code_taken' : 'generic'))
    await audit(actor, 'lot.create', 'work_category', data.id, { after: payload })
  }

  revalidatePath(base)
  redirect(withFlash(base, 'ok', id ? 'saved' : 'created'))
}

export async function toggleLotAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'projects.manage')
  const base = `/${locale}/admin/lots`
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))

  const { data: row } = await sb().from('work_categories').select('id, is_active').eq('id', id).maybeSingle()
  if (!row) redirect(withFlash(base, 'err', 'not_found'))

  const next = !row.is_active
  const { error } = await sb().from('work_categories').update({ is_active: next }).eq('id', id)
  if (error) redirect(withFlash(base, 'err', 'generic'))

  await audit(actor, next ? 'lot.enable' : 'lot.disable', 'work_category', id)
  revalidatePath(base)
  redirect(withFlash(base, 'ok', next ? 'enabled' : 'disabled'))
}

/** لوطٌ لم يُستعمل في أيّ ديفي يُحذف؛ المستعمل تحميه القاعدة، فيُعطَّل */
export async function deleteLotAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'projects.manage')
  const base = `/${locale}/admin/lots`
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))

  const { data: before } = await sb().from('work_categories').select('*').eq('id', id).maybeSingle()
  if (!before) redirect(withFlash(base, 'err', 'not_found'))

  const { error } = await sb().from('work_categories').delete().eq('id', id)
  if (error) redirect(withFlash(base, 'err', error.code === '23503' ? 'lot_in_use' : 'generic'))

  await audit(actor, 'lot.delete', 'work_category', id, { before })
  revalidatePath(base)
  redirect(withFlash(base, 'ok', 'removed'))
}
