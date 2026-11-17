'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { CODE_PATTERN, isUuid, opt, slugify, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'

/**
 * الأصناف والموادّ — كرّاس الشروط §3.2 و§3.3.
 * كلّ عملية: صلاحية ← فحص ← كتابة ← سجلّ تدقيق ← رجوع برسالة.
 */

// ───────────────────────────────────────────────── الأصناف

export async function saveCategoryAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'catalog.manage')
  const base = `/${locale}/admin/categories`

  const id = str(form, 'id')
  const nameAr = str(form, 'name_ar')
  const nameFr = str(form, 'name_fr')
  const code = str(form, 'code') || slugify(nameFr)
  const parentId = str(form, 'parent_id')
  const sortRaw = str(form, 'sort')
  const editPath = id ? `${base}?edit=${id}` : base

  if (nameAr.length < 2 || nameFr.length < 2) redirect(withFlash(editPath, 'err', 'name_required'))
  if (!CODE_PATTERN.test(code)) redirect(withFlash(editPath, 'err', 'code_invalid'))

  // فروعٌ بمستوى واحد: الأمّ صنف رئيسي، وصنفٌ له فروع لا يصير فرعاً
  if (parentId) {
    if (!isUuid(parentId) || parentId === id) redirect(withFlash(editPath, 'err', 'parent_invalid'))
    const { data: parent } = await sb()
      .from('material_categories')
      .select('id, parent_id')
      .eq('id', parentId)
      .maybeSingle()
    if (!parent || parent.parent_id) redirect(withFlash(editPath, 'err', 'parent_invalid'))
    if (id) {
      const { count } = await sb()
        .from('material_categories')
        .select('id', { count: 'exact', head: true })
        .eq('parent_id', id)
      if ((count ?? 0) > 0) redirect(withFlash(editPath, 'err', 'parent_invalid'))
    }
  }

  // بلا ترتيب مكتوب، الصنف الجديد يأتي آخر إخوته — لا يقفز فوق «الأشغال الكبرى»
  let sort = Number.parseInt(sortRaw, 10)
  if (!Number.isFinite(sort)) {
    const siblings = sb().from('material_categories').select('sort')
    const scoped = parentId ? siblings.eq('parent_id', parentId) : siblings.is('parent_id', null)
    const { data: tail } = await scoped.order('sort', { ascending: false }).limit(1).maybeSingle()
    sort = ((tail?.sort as number | undefined) ?? 0) + 10
  }

  const payload = { name_ar: nameAr, name_fr: nameFr, code, parent_id: parentId || null, sort }

  if (id) {
    if (!isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))
    const { data: before } = await sb().from('material_categories').select('*').eq('id', id).maybeSingle()
    if (!before) redirect(withFlash(base, 'err', 'not_found'))
    const { error } = await sb().from('material_categories').update(payload).eq('id', id)
    if (error) redirect(withFlash(editPath, 'err', error.code === '23505' ? 'code_taken' : 'generic'))
    await audit(actor, 'category.update', 'material_category', id, { before, after: payload })
  } else {
    const { data, error } = await sb().from('material_categories').insert(payload).select('id').single()
    if (error || !data) redirect(withFlash(base, 'err', error?.code === '23505' ? 'code_taken' : 'generic'))
    await audit(actor, 'category.create', 'material_category', data.id, { after: payload })
  }

  revalidatePath(base)
  redirect(withFlash(base, 'ok', id ? 'saved' : 'created'))
}

export async function toggleCategoryAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'catalog.manage')
  const base = `/${locale}/admin/categories`
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))

  const { data: row } = await sb().from('material_categories').select('id, is_active').eq('id', id).maybeSingle()
  if (!row) redirect(withFlash(base, 'err', 'not_found'))

  const next = !row.is_active
  const { error } = await sb().from('material_categories').update({ is_active: next }).eq('id', id)
  if (error) redirect(withFlash(base, 'err', 'generic'))

  await audit(actor, next ? 'category.enable' : 'category.disable', 'material_category', id)
  revalidatePath(base)
  redirect(withFlash(base, 'ok', next ? 'enabled' : 'disabled'))
}

// ───────────────────────────────────────────────── الموادّ

export async function saveMaterialAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'catalog.manage')
  const base = `/${locale}/admin/materiaux`

  const id = str(form, 'id')
  const formPath = id ? `${base}/${id}` : `${base}/nouveau`
  const nameAr = str(form, 'name_ar')
  const nameFr = str(form, 'name_fr')
  const categoryId = str(form, 'category_id')
  const unitCode = str(form, 'unit_code')

  if (nameAr.length < 2 || nameFr.length < 2) redirect(withFlash(formPath, 'err', 'name_required'))
  if (!isUuid(categoryId)) redirect(withFlash(formPath, 'err', 'category_required'))
  if (!unitCode) redirect(withFlash(formPath, 'err', 'unit_required'))

  const [{ data: category }, { data: unit }] = await Promise.all([
    sb().from('material_categories').select('id').eq('id', categoryId).eq('is_active', true).maybeSingle(),
    sb().from('material_units').select('code').eq('code', unitCode).eq('is_active', true).maybeSingle(),
  ])
  if (!category) redirect(withFlash(formPath, 'err', 'category_required'))
  if (!unit) redirect(withFlash(formPath, 'err', 'unit_required'))

  const payload = {
    name_ar: nameAr,
    name_fr: nameFr,
    category_id: categoryId,
    unit_code: unitCode,
    brand: opt(form, 'brand'),
    manufacturer: opt(form, 'manufacturer'),
    description_ar: opt(form, 'description_ar'),
    description_fr: opt(form, 'description_fr'),
  }

  if (id) {
    if (!isUuid(id)) redirect(withFlash(base, 'err', 'not_found'))
    const { data: before } = await sb().from('materials').select('*').eq('id', id).maybeSingle()
    if (!before) redirect(withFlash(base, 'err', 'not_found'))
    const { error } = await sb().from('materials').update(payload).eq('id', id)
    if (error) redirect(withFlash(formPath, 'err', 'generic'))
    await audit(actor, 'material.update', 'material', id, { before, after: payload })
    revalidatePath(base)
    redirect(withFlash(`${base}/${id}`, 'ok', 'saved'))
  }

  const { data, error } = await sb()
    .from('materials')
    .insert({ ...payload, status: 'validated', created_by: actor.userId })
    .select('id, ref')
    .single()
  if (error || !data) redirect(withFlash(formPath, 'err', 'generic'))

  await audit(actor, 'material.create', 'material', data.id, { after: { ref: data.ref, ...payload } })
  revalidatePath(base)
  redirect(withFlash(`${base}/${data.id}`, 'ok', 'created'))
}

/** انتقالات حالة المادّة: المقترحة تُصادَق أو تُرفض، والمصادَق عليها تُؤرشَف وتُرجَع */
const MATERIAL_TRANSITIONS: Record<string, { from: string[]; msg: string }> = {
  validated: { from: ['pending', 'archived'], msg: 'material_validated' },
  refused: { from: ['pending'], msg: 'material_refused' },
  archived: { from: ['validated'], msg: 'material_archived' },
}

export async function setMaterialStatusAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'catalog.manage')
  const base = `/${locale}/admin/materiaux`
  const id = str(form, 'id')
  const to = str(form, 'to')
  if (!isUuid(id) || !(to in MATERIAL_TRANSITIONS)) redirect(withFlash(base, 'err', 'not_found'))

  const { data: row } = await sb().from('materials').select('id, status').eq('id', id).maybeSingle()
  if (!row) redirect(withFlash(base, 'err', 'not_found'))
  const rule = MATERIAL_TRANSITIONS[to]
  if (!rule.from.includes(row.status)) redirect(withFlash(`${base}/${id}`, 'err', 'generic'))

  const { error } = await sb().from('materials').update({ status: to }).eq('id', id)
  if (error) redirect(withFlash(`${base}/${id}`, 'err', 'generic'))

  await audit(actor, `material.${to}`, 'material', id, { before: { status: row.status }, after: { status: to } })
  revalidatePath(base)
  const msg = row.status === 'archived' && to === 'validated' ? 'material_restored' : rule.msg
  redirect(withFlash(`${base}/${id}`, 'ok', msg))
}
