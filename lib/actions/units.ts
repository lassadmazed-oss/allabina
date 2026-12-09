'use server'

import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { parseDecimal } from '@/lib/format'
import { isUuid, opt, str, withFlash, withOpen } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { MAX_FACTOR, canBeGeneral, isDimension } from '@/lib/units'
import { sb } from '@/lib/supabase'

/**
 * الوحدات ومعاملات التحويل — كرّاس الشروط §3.4.
 *
 * «Les conversions doivent être paramétrables et validées.»
 * معاملٌ يكتبه صاحب صلاحية الكاتالوج يُسجَّل باسمه وتاريخه: هذه مصادقته.
 * ويُوقَف دون أن يُمحى؛ والموقوف لا يدخل أيّ حساب ولا يُقبل به سعر جديد.
 */

const UNIT_CODE = /^[A-Z][A-Z0-9]{0,9}$/

/** الصفحة التي جاء منها النموذج — مسار داخلي في فضاء الإدارة وحده */
function backPath(form: FormData, locale: string, fallback: string): string {
  const back = str(form, 'back')
  return back.startsWith(`/${locale}/admin/`) && !back.includes('//') && !back.includes('?') ? back : fallback
}

// ───────────────────────────────────────────────── الوحدات

export async function saveUnitAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'catalog.structure')
  const page = `/${locale}/admin/unites`
  // a refusal opens the «new unit» sheet again, with the message in it (manager 09/12, sweep finding 3)
  const again = withOpen(page, 'unit')

  const code = str(form, 'code').toUpperCase()
  const nameAr = str(form, 'name_ar')
  const nameFr = str(form, 'name_fr')
  const symbol = str(form, 'symbol').slice(0, 12)
  const dimension = str(form, 'dimension')

  if (!UNIT_CODE.test(code)) redirect(withFlash(again, 'err', 'unit_code_invalid'))
  if (nameAr.length < 2 || nameFr.length < 2 || !symbol) redirect(withFlash(again, 'err', 'name_required'))
  if (!isDimension(dimension)) redirect(withFlash(again, 'err', 'generic'))

  const { data: tail } = await sb().from('material_units').select('sort').order('sort', { ascending: false }).limit(1).maybeSingle()
  const payload = { code, name_ar: nameAr, name_fr: nameFr, symbol, dimension, sort: ((tail?.sort as number | undefined) ?? 0) + 1 }

  const { error } = await sb().from('material_units').insert(payload)
  if (error) redirect(withFlash(again, 'err', error.code === '23505' ? 'code_taken' : 'generic'))

  await audit(actor, 'unit.create', 'material_unit', code, { after: payload })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'created'))
}

export async function toggleUnitAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'catalog.structure')
  const page = `/${locale}/admin/unites`
  const code = str(form, 'code')

  const { data: unit } = await sb().from('material_units').select('code, is_active').eq('code', code).maybeSingle()
  if (!unit) redirect(withFlash(page, 'err', 'not_found'))

  const next = !unit.is_active
  if (!next) {
    // وحدةٌ تُقاس بها موادّ لا تُعطَّل: بطاقاتها تبقى بلا وحدة تُختار
    const { count } = await sb().from('materials').select('id', { count: 'exact', head: true }).eq('unit_code', code)
    if ((count ?? 0) > 0) redirect(withFlash(page, 'err', 'unit_in_use'))
  }

  const { error } = await sb().from('material_units').update({ is_active: next }).eq('code', code)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, next ? 'unit.enable' : 'unit.disable', 'material_unit', code)
  revalidatePath(page)
  redirect(withFlash(page, 'ok', next ? 'enabled' : 'disabled'))
}

// ───────────────────────────────────────────────── معاملات التحويل

export async function saveConversionAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'catalog.structure')
  const page = backPath(form, locale, `/${locale}/admin/unites`)

  const id = Number.parseInt(str(form, 'id'), 10)
  // a new general conversion (its sheet on the units page) is refused back into its sheet (manager 09/12, sweep finding 3)
  const fail = Number.isFinite(id) || str(form, 'material_id') ? page : withOpen(page, 'conversion')
  const factor = parseDecimal(str(form, 'factor'))
  const note = opt(form, 'note')
  if (factor === null || factor <= 0 || factor > MAX_FACTOR) redirect(withFlash(fail, 'err', 'factor_invalid'))

  const stamp = { validated_by: actor.userId, validated_at: new Date().toISOString() }

  // تعديل المعامل: الزوج نفسه، ورقم جديد يُسجَّل باسم من كتبه
  if (Number.isFinite(id)) {
    const { data: before } = await sb().from('unit_conversions').select('id, from_unit, to_unit, factor, note').eq('id', id).maybeSingle()
    if (!before) redirect(withFlash(page, 'err', 'not_found'))
    const { error } = await sb().from('unit_conversions').update({ factor, note, ...stamp }).eq('id', id)
    if (error) redirect(withFlash(page, 'err', 'generic'))
    await audit(actor, 'conversion.update', 'unit_conversion', String(id), { before, after: { factor, note } })
    revalidatePath(page)
    redirect(withFlash(page, 'ok', 'saved'))
  }

  const materialId = str(form, 'material_id')
  // نموذج التحويل العامّ يرسل الزوج في خانة واحدة: «T>KG»
  const [pairFrom = '', pairTo = ''] = str(form, 'pair').split('>')
  const fromUnit = str(form, 'from_unit') || pairFrom
  const toUnit = str(form, 'to_unit') || pairTo
  if (!fromUnit || !toUnit || fromUnit === toUnit) redirect(withFlash(fail, 'err', 'conversion_same'))

  const { data: unitRows } = await sb().from('material_units').select('code, dimension').in('code', [fromUnit, toUnit])
  const dims = new Map((unitRows ?? []).map((u) => [u.code as string, u.dimension as string]))
  if (dims.size !== 2) redirect(withFlash(fail, 'err', 'unit_required'))

  if (materialId) {
    if (!isUuid(materialId)) redirect(withFlash(page, 'err', 'not_found'))
    const { data: material } = await sb().from('materials').select('id, unit_code').eq('id', materialId).maybeSingle()
    if (!material) redirect(withFlash(page, 'err', 'not_found'))
    // تحويل خاصّ بمادّة يربط وحدةً بوحدة المادّة نفسها — غيره لا يُستعمل
    if (material.unit_code !== fromUnit && material.unit_code !== toUnit) redirect(withFlash(page, 'err', 'conversion_unrelated'))
  } else if (!canBeGeneral(dims.get(fromUnit) ?? '', dims.get(toUnit) ?? '')) {
    // «jamais convertir automatiquement des unités incompatibles»
    redirect(withFlash(fail, 'err', 'conversion_incompatible'))
  }

  const { data, error } = await sb()
    .from('unit_conversions')
    .insert({ material_id: materialId || null, from_unit: fromUnit, to_unit: toUnit, factor, note, ...stamp })
    .select('id')
    .single()
  if (error || !data) {
    const code = error?.code === '23505' ? 'conversion_exists' : error?.message.includes('same measurable dimension') ? 'conversion_incompatible' : 'generic'
    redirect(withFlash(fail, 'err', code))
  }

  await audit(actor, 'conversion.create', 'unit_conversion', String(data.id), {
    after: { material_id: materialId || null, from_unit: fromUnit, to_unit: toUnit, factor, note },
  })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'conversion_saved'))
}

/** إيقاف معامل أو إرجاعه — لا حذف: أسعارٌ سابقة كُتبت به */
export async function setConversionStatusAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'catalog.structure')
  const page = backPath(form, locale, `/${locale}/admin/unites`)
  const id = Number.parseInt(str(form, 'id'), 10)
  const to = str(form, 'to')
  if (!Number.isFinite(id) || (to !== 'validated' && to !== 'suspended')) redirect(withFlash(page, 'err', 'not_found'))

  const { data: before } = await sb().from('unit_conversions').select('id, validated_at').eq('id', id).maybeSingle()
  if (!before) redirect(withFlash(page, 'err', 'not_found'))

  const patch =
    to === 'validated'
      ? { validated_by: actor.userId, validated_at: new Date().toISOString() }
      : { validated_by: null, validated_at: null }
  const { error } = await sb().from('unit_conversions').update(patch).eq('id', id)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, to === 'validated' ? 'conversion.validate' : 'conversion.suspend', 'unit_conversion', String(id))
  revalidatePath(page)
  redirect(withFlash(page, 'ok', to === 'validated' ? 'conversion_validated' : 'conversion_suspended'))
}
