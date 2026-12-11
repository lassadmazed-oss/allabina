'use server'

import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { PREPARER_TARGETS, VALIDATOR_TARGETS, canTransition, isEditable, isEquipmentUnit, isLaborUnit, isRate } from '@/lib/estimate-rules'
import { currentLaborRate, resolveUnitPrice } from '@/lib/estimates'
import { parseDecimal } from '@/lib/format'
import { isUuid, opt, str, withFlash } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { freshLibraryPrices } from '@/lib/price-queries'
import { confirmStatus, libraryPrices, refreshDiff, typedStatus } from '@/lib/price-status'
import { isTaxMode } from '@/lib/prices'
import { sb } from '@/lib/supabase'
import { type WorkItemSupply } from '@/lib/work-items'

/**
 * الديفي: بنوده، موادّه، وحالاته — كرّاس الشروط §5.4 إلى §5.6.
 *
 * الكمّيات تُكتب باليد (§5.1). السعر الفردي يكتبه التقني، وإن تركه فارغاً
 * جُلب المرجعي — ويُسجَّل على السطر من أين جاء. والإصدار المجمَّد ترفض
 * القاعدة نفسها أيّ كتابة فيه؛ الفحص هنا يسبقها برسالة مفهومة.
 */

const MAX_QUANTITY = 100_000_000
const MAX_AMOUNT = 100_000_000

type Version = { id: string; status: string; tax_mode: 'HT' | 'TTC'; vat_rate: number; estimate_id: string }

const pageOf = (locale: string, versionId: string) => `/${locale}/admin/devis/${versionId}`

async function versionOf(versionId: string): Promise<Version | null> {
  if (!isUuid(versionId)) return null
  const { data } = await sb().from('estimate_versions').select('id, status, tax_mode, vat_rate, estimate_id').eq('id', versionId).maybeSingle()
  return data ? ({ ...data, vat_rate: Number(data.vat_rate) } as Version) : null
}

type ItemPrices = {
  id: string
  version: Version
  laborRate: number | null
  supplyRate: number | null
  laborStatus: string
  supplyStatus: string
  priceNote: string | null
}

/** البند وإصداره — لكلّ عملية على بند أو على مادّة فيه — مع أسوامو وحالتها */
async function itemOf(itemId: string): Promise<ItemPrices | null> {
  if (!isUuid(itemId)) return null
  const { data } = await sb()
    .from('estimate_items')
    .select('id, version_id, labor_rate, supply_rate, labor_price_status, supply_price_status, price_note')
    .eq('id', itemId)
    .maybeSingle()
  if (!data) return null
  const version = await versionOf(data.version_id as string)
  const n = (v: unknown) => (v === null || v === undefined ? null : Number(v))
  return version
    ? {
        id: data.id as string,
        version,
        laborRate: n(data.labor_rate),
        supplyRate: n(data.supply_rate),
        laborStatus: String(data.labor_price_status),
        supplyStatus: String(data.supply_price_status),
        priceNote: (data.price_note as string | null) ?? null,
      }
    : null
}

async function governorateOf(estimateId: string): Promise<string> {
  const { data } = await sb().from('cost_estimates').select('projects(governorate_code)').eq('id', estimateId).maybeSingle()
  return ((data?.projects as unknown as { governorate_code: string } | null)?.governorate_code ?? '') as string
}

/** رقم اختياري: فارغ ← null، غير صالح ← 'bad' */
function optionalNumber(form: FormData, key: string, max: number): number | null | 'bad' {
  const raw = str(form, key)
  if (!raw) return null
  const n = parseDecimal(raw)
  return n === null || n < 0 || n > max ? 'bad' : n
}

// ───────────────────────────────────────────────── الديفي وإعداداته

export async function createEstimateAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'estimates.prepare')
  const projectId = str(form, 'project_id')
  const projects = `/${locale}/admin/projets`
  if (!isUuid(projectId)) redirect(withFlash(projects, 'err', 'not_found'))
  const page = `${projects}/${projectId}`

  const title = str(form, 'title')
  if (title.length < 2) redirect(withFlash(page, 'err', 'title_required'))

  const { data, error } = await sb().rpc('create_estimate', { p_project: projectId, p_title: title.slice(0, 160), p_actor: actor.userId })
  if (error || !data) redirect(withFlash(page, 'err', error?.message.includes('project not found') ? 'not_found' : 'generic'))

  await audit(actor, 'estimate.create', 'estimate_version', String(data), { after: { project_id: projectId, title } })
  revalidatePath(page)
  redirect(withFlash(pageOf(locale, String(data)), 'ok', 'estimate_created'))
}

export async function saveEstimateParamsAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireStaff(locale, 'estimates.prepare')
  const version = await versionOf(str(form, 'version_id'))
  if (!version) redirect(withFlash(`/${locale}/admin/devis`, 'err', 'not_found'))
  const page = pageOf(locale, version.id)
  if (!isEditable(version.status)) redirect(withFlash(page, 'err', 'estimate_frozen'))

  const taxMode = str(form, 'tax_mode')
  const vat = parseDecimal(str(form, 'vat_rate'))
  const indirect = parseDecimal(str(form, 'indirect_rate') || '0')
  const reserve = parseDecimal(str(form, 'reserve_rate') || '0')
  // ربح الشركة: نسبة الديفي كلّه، ونسبة على قطع اختارها الحريف
  const margin = parseDecimal(str(form, 'margin_rate') || '0')
  const choiceMargin = parseDecimal(str(form, 'choice_margin_rate') || '0')
  if (!isTaxMode(taxMode)) redirect(withFlash(page, 'err', 'tax_required'))
  if (!isRate(vat) || !isRate(indirect) || !isRate(reserve) || !isRate(margin) || !isRate(choiceMargin)) redirect(withFlash(page, 'err', 'rate_invalid'))

  const { error } = await sb()
    .from('estimate_versions')
    .update({
      tax_mode: taxMode,
      vat_rate: vat,
      indirect_rate: indirect,
      reserve_rate: reserve,
      margin_rate: margin,
      choice_margin_rate: choiceMargin,
      notes: opt(form, 'notes'),
    })
    .eq('id', version.id)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'saved'))
}

// ───────────────────────────────────────────────── البنود (§5.4)

export async function addItemAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'estimates.prepare')
  const version = await versionOf(str(form, 'version_id'))
  if (!version) redirect(withFlash(`/${locale}/admin/devis`, 'err', 'not_found'))
  const page = pageOf(locale, version.id)
  if (!isEditable(version.status)) redirect(withFlash(page, 'err', 'estimate_frozen'))

  // بند من المكتبة: تسميته ولوطه ووحدته وسعر يده العاملة وسعر سلعته تُنسخ منها، ثمّ تُعدَّل في الديفي كأيّ بند
  const libraryId = str(form, 'work_item_id')
  let library:
    | (WorkItemSupply & { work_category_id: string; name_ar: string; name_fr: string; unit: string; labor_min: number | null; labor_max: number | null; labor_rate: number | null; supply_provisional: boolean })
    | null = null
  if (libraryId) {
    if (!isUuid(libraryId)) redirect(withFlash(page, 'err', 'not_found'))
    const { data: found } = await sb()
      .from('work_items')
      .select('work_category_id, name_ar, name_fr, unit, labor_min, labor_max, labor_rate, supply_min, supply_max, supply_rate, supply_provisional')
      .eq('id', libraryId)
      .eq('is_active', true)
      .maybeSingle()
    if (!found) redirect(withFlash(page, 'err', 'not_found'))
    library = found
  }

  const lotId = library?.work_category_id ?? str(form, 'work_category_id')
  const designation = library ? (locale === 'fr' ? library.name_fr : library.name_ar) : str(form, 'designation')
  if (!isUuid(lotId)) redirect(withFlash(page, 'err', 'lot_required'))
  if (designation.length < 2) redirect(withFlash(page, 'err', 'designation_required'))
  // بند المكتبة يحمل أسوامو وحالتها (معتمد / مؤقّت / ناقص) ومن وين جا (26/11/2026)
  const fromLibrary = library
    ? { labor_unit: library.unit, work_item_id: libraryId, ...libraryPrices(library), price_note: getDict(locale).priceStatus.fromLibrary }
    : {}

  const { data: lot } = await sb().from('work_categories').select('id').eq('id', lotId).eq('is_active', true).maybeSingle()
  if (!lot) redirect(withFlash(page, 'err', 'lot_required'))

  // أوّل بند: المسودّة تصير «قيد التحضير»
  if (version.status === 'draft') {
    await sb().rpc('set_estimate_status', { p_version: version.id, p_to: 'in_preparation', p_actor: actor.userId, p_note: null })
  }

  const { data: tail } = await sb().from('estimate_items').select('sort').eq('version_id', version.id).order('sort', { ascending: false }).limit(1).maybeSingle()
  const { data, error } = await sb()
    .from('estimate_items')
    .insert({
      version_id: version.id,
      work_category_id: lotId,
      designation: designation.slice(0, 200),
      note: opt(form, 'note'),
      ...fromLibrary,
      sort: ((tail?.sort as number | undefined) ?? 0) + 10,
    })
    .select('id')
    .single()
  if (error || !data) redirect(withFlash(page, 'err', 'generic'))

  revalidatePath(page)
  redirect(`${withFlash(page, 'ok', 'item_added')}#item-${data.id}`)
}

export async function saveItemAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'estimates.prepare')
  const item = await itemOf(str(form, 'item_id'))
  if (!item) redirect(withFlash(`/${locale}/admin/devis`, 'err', 'not_found'))
  const page = pageOf(locale, item.version.id)
  if (!isEditable(item.version.status)) redirect(withFlash(page, 'err', 'estimate_frozen'))

  const designation = str(form, 'designation')
  if (designation.length < 2) redirect(withFlash(page, 'err', 'designation_required') + `#item-${item.id}`)

  // ── اليد العاملة: كمّية الشغل × التعريفة
  const laborCategory = str(form, 'labor_category_id')
  const laborUnit = str(form, 'labor_unit')
  const laborQuantity = optionalNumber(form, 'labor_quantity', MAX_QUANTITY)
  let laborRate = optionalNumber(form, 'labor_rate', MAX_AMOUNT)
  // السلعة: سوم للوحدة، يُضرب في كمّية الشغل نفسها
  const supplyRate = optionalNumber(form, 'supply_rate', MAX_AMOUNT)
  if (laborQuantity === 'bad' || laborRate === 'bad' || supplyRate === 'bad') redirect(withFlash(page, 'err', 'quantity_invalid') + `#item-${item.id}`)
  const hasLabor = !!laborCategory || laborQuantity !== null || laborRate !== null || supplyRate !== null
  let fromRateTable = false
  if (hasLabor) {
    if (laborCategory && !isUuid(laborCategory)) redirect(withFlash(page, 'err', 'not_found'))
    if (laborQuantity === null || !isLaborUnit(laborUnit)) redirect(withFlash(page, 'err', 'labor_incomplete') + `#item-${item.id}`)
    // تعريفة فارغة = التعريفة الجارية للاختصاص، في ولاية المشروع ثمّ وطنياً
    if (laborRate === null && laborCategory) {
      laborRate = await currentLaborRate(laborCategory, laborUnit, await governorateOf(item.version.estimate_id))
      if (laborRate !== null) fromRateTable = true
    }
    if (laborRate === null) redirect(withFlash(page, 'err', 'labor_rate_missing') + `#item-${item.id}`)
  }

  // ── المعدّات: من القائمة (تعريفتها الجارية) أو بتسمية حرّة
  const equipmentId = str(form, 'equipment_rate_id')
  let equipmentLabel = opt(form, 'equipment_label')
  let equipmentQuantity = optionalNumber(form, 'equipment_quantity', MAX_QUANTITY)
  let equipmentRate = optionalNumber(form, 'equipment_rate', MAX_AMOUNT)
  if (equipmentQuantity === 'bad' || equipmentRate === 'bad') redirect(withFlash(page, 'err', 'quantity_invalid') + `#item-${item.id}`)
  if (equipmentId) {
    if (!isUuid(equipmentId)) redirect(withFlash(page, 'err', 'not_found'))
    const { data: equipment } = await sb().from('equipment_rates').select('id, name_ar, name_fr, amount').eq('id', equipmentId).maybeSingle()
    if (!equipment) redirect(withFlash(page, 'err', 'not_found'))
    equipmentLabel = locale === 'fr' ? equipment.name_fr : equipment.name_ar
    if (equipmentRate === null) equipmentRate = Number(equipment.amount)
    if (equipmentQuantity === null) redirect(withFlash(page, 'err', 'equipment_incomplete') + `#item-${item.id}`)
  } else if (equipmentRate !== null || equipmentQuantity !== null) {
    // مبلغ حرّ: كمّية 1 إن لم تُكتب
    if (equipmentRate === null) redirect(withFlash(page, 'err', 'equipment_incomplete') + `#item-${item.id}`)
    if (equipmentQuantity === null) equipmentQuantity = 1
  } else {
    equipmentLabel = null
  }

  const transport = optionalNumber(form, 'transport_cost', MAX_AMOUNT)
  if (transport === 'bad') redirect(withFlash(page, 'err', 'transport_invalid') + `#item-${item.id}`)

  const lotId = str(form, 'work_category_id')
  const payload: Record<string, unknown> = {
    designation: designation.slice(0, 200),
    labor_category_id: hasLabor && laborCategory ? laborCategory : null,
    labor_unit: hasLabor ? laborUnit : null,
    labor_quantity: hasLabor ? laborQuantity : null,
    labor_rate: hasLabor ? laborRate : null,
    supply_rate: hasLabor ? supplyRate : null,
    equipment_rate_id: equipmentId || null,
    equipment_label: equipmentLabel,
    equipment_quantity: equipmentQuantity,
    equipment_rate: equipmentRate,
    transport_cost: transport ?? 0,
    note: opt(form, 'note'),
  }
  if (isUuid(lotId)) payload.work_category_id = lotId

  // حالة السوم (26/11/2026): سوم تبدّل يولّي «معتمد» لمن يعتمد الأسوام، و«مؤقّت» لغيرو حتّى المالية
  // تراجعو؛ ما تبدّلش ← حالتو تقعد. تعريفة جات وحدها من جدول اليد العاملة: «مؤقّت» لغير المعتمِد.
  const canConfirm = actor.permissions.has('estimates.prices')
  const ps = getDict(locale).priceStatus
  const nextLabor = hasLabor ? (laborRate as number | null) : null
  const nextSupply = hasLabor ? (supplyRate as number | null) : null
  const laborStatus = !hasLabor
    ? 'none'
    : fromRateTable
      ? canConfirm
        ? 'confirmed'
        : 'provisional'
      : typedStatus({ rate: item.laborRate, status: item.laborStatus }, nextLabor, canConfirm)
  const supplyStatus = typedStatus({ rate: item.supplyRate, status: item.supplyStatus }, nextSupply, canConfirm)
  const changed = laborStatus !== item.laborStatus || supplyStatus !== item.supplyStatus || nextLabor !== item.laborRate || nextSupply !== item.supplyRate
  payload.labor_price_status = laborStatus
  payload.supply_price_status = supplyStatus
  if (changed) {
    payload.price_note = `${fromRateTable ? ps.fromRateTable : canConfirm ? ps.typedConfirmedBy : ps.typedBy} ${actor.fullName}`.slice(0, 300)
    payload.priced_at = new Date().toISOString()
  }

  const { error } = await sb().from('estimate_items').update(payload).eq('id', item.id)
  if (error) redirect(withFlash(page, 'err', error.message.includes('frozen') ? 'estimate_frozen' : 'generic'))

  revalidatePath(page)
  redirect(`${withFlash(page, 'ok', 'saved')}#item-${item.id}`)
}

/**
 * «اعتمد السوم» (26/11/2026): المالية راجعت سوم السطر — المؤقّت يولّي معتمد. الناقص ما يتعتمدش:
 * يستحقّ سوم يتكتب. الإصدار لازم يكون مفتوح (المصادَق عليه مجمَّد).
 */
export async function confirmItemPricesAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'estimates.prices')
  const item = await itemOf(str(form, 'item_id'))
  if (!item) redirect(withFlash(`/${locale}/admin/devis`, 'err', 'not_found'))
  const page = pageOf(locale, item.version.id)
  if (!isEditable(item.version.status)) redirect(`${withFlash(page, 'err', 'estimate_frozen')}#item-${item.id}`)
  if (item.laborStatus === 'missing' || item.supplyStatus === 'missing') redirect(`${withFlash(page, 'err', 'price_missing')}#item-${item.id}`)

  const after = { labor_price_status: confirmStatus(item.laborStatus), supply_price_status: confirmStatus(item.supplyStatus) }
  const { error } = await sb()
    .from('estimate_items')
    .update({
      ...after,
      price_note: `${getDict(locale).priceStatus.confirmedBy} ${actor.fullName}${item.priceNote ? ` — ${item.priceNote}` : ''}`.slice(0, 300),
      priced_at: new Date().toISOString(),
    })
    .eq('id', item.id)
  if (error) redirect(withFlash(page, 'err', error.message.includes('frozen') ? 'estimate_frozen' : 'generic'))
  await audit(actor, 'estimate.prices_confirm', 'estimate_item', item.id, { before: { labor: item.laborStatus, supply: item.supplyStatus }, after })
  revalidatePath(page)
  redirect(`${withFlash(page, 'ok', 'prices_confirmed')}#item-${item.id}`)
}

/**
 * «حدّث الأسوام» (26/11/2026): على المسوّدة برك، بعد ما الشاشة ورّات الفروقات. السطور المعلَّمة تاخو
 * سوم المكتبة اليوم وحالتو؛ الإصدار المصادَق عليه (واللي تبعث للحريف) ما يتبدّلش.
 */
export async function refreshItemPricesAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'estimates.prepare')
  const version = await versionOf(str(form, 'version_id'))
  if (!version) redirect(withFlash(`/${locale}/admin/devis`, 'err', 'not_found'))
  const page = pageOf(locale, version.id)
  if (!isEditable(version.status)) redirect(withFlash(page, 'err', 'estimate_frozen'))

  const picked = [...new Set(form.getAll('item').map(String).filter(isUuid))]
  if (picked.length === 0) redirect(`${withFlash(`${page}?maj=1`, 'err', 'refresh_none')}#maj`)
  const [fresh, { data: current }] = await Promise.all([
    freshLibraryPrices(version.id),
    sb().from('estimate_items').select('id, labor_rate, supply_rate, labor_price_status, supply_price_status').eq('version_id', version.id).in('id', picked),
  ])
  const note = getDict(locale).priceStatus.refreshed
  const now = new Date().toISOString()
  let done = 0
  for (const row of (current ?? []) as { id: string; labor_rate: number | null; supply_rate: number | null; labor_price_status: string; supply_price_status: string }[]) {
    const next = fresh.get(row.id)
    if (!next) continue
    const line = { ...row, labor_rate: row.labor_rate === null ? null : Number(row.labor_rate), supply_rate: row.supply_rate === null ? null : Number(row.supply_rate) }
    if (!refreshDiff(line, next)) continue
    const { error } = await sb()
      .from('estimate_items')
      .update({ ...next, price_note: note, priced_at: now })
      .eq('id', row.id)
    if (error) redirect(withFlash(page, 'err', error.message.includes('frozen') ? 'estimate_frozen' : 'generic'))
    done++
  }
  await audit(actor, 'estimate.prices_refresh', 'estimate_version', version.id, { after: { lines: done } })
  revalidatePath(page)
  redirect(`${page}?ok=prices_refreshed&n=${done}`)
}

export async function deleteItemAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireStaff(locale, 'estimates.prepare')
  const item = await itemOf(str(form, 'item_id'))
  if (!item) redirect(withFlash(`/${locale}/admin/devis`, 'err', 'not_found'))
  const page = pageOf(locale, item.version.id)
  if (!isEditable(item.version.status)) redirect(withFlash(page, 'err', 'estimate_frozen'))

  const { error } = await sb().from('estimate_items').delete().eq('id', item.id)
  if (error) redirect(withFlash(page, 'err', error.message.includes('frozen') ? 'estimate_frozen' : 'generic'))

  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'removed'))
}

// ───────────────────────────────────────────────── موادّ البند

/** المادّة من خانة البحث: «MAT-00001 — إسمنت…» أو المرجع وحده */
async function pickMaterial(form: FormData): Promise<{ id: string; unit_code: string } | null> {
  const direct = str(form, 'material_id')
  // المرجع كامل بنوعو (MAT-00012-D12 «حديد Ø12»): النوع سطر وحدو في الكاتالوج — كان يتقصّ ويتسجّل الأب (جولة الفلوس 10/12، كيما طلب الشراء)
  const ref = str(form, 'material_pick').match(/MAT-\d{3,}(?:-[A-Z0-9]+)?/i)?.[0]?.toUpperCase()
  if (!isUuid(direct) && !ref) return null
  const query = sb().from('materials').select('id, unit_code').eq('status', 'validated')
  const { data } = await (isUuid(direct) ? query.eq('id', direct) : query.eq('ref', ref as string)).maybeSingle()
  return data as { id: string; unit_code: string } | null
}

export async function addItemMaterialAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireStaff(locale, 'estimates.prepare')
  const item = await itemOf(str(form, 'item_id'))
  if (!item) redirect(withFlash(`/${locale}/admin/devis`, 'err', 'not_found'))
  const page = pageOf(locale, item.version.id)
  const anchor = `#item-${item.id}`
  if (!isEditable(item.version.status)) redirect(withFlash(page, 'err', 'estimate_frozen'))

  const material = await pickMaterial(form)
  if (!material) redirect(withFlash(page, 'err', 'material_required') + anchor)

  const quantity = parseDecimal(str(form, 'quantity'))
  const waste = parseDecimal(str(form, 'waste_rate') || '0')
  if (quantity === null || quantity <= 0 || quantity > MAX_QUANTITY) redirect(withFlash(page, 'err', 'quantity_invalid') + anchor)
  if (!isRate(waste)) redirect(withFlash(page, 'err', 'waste_invalid') + anchor)

  // وحدة فارغة = وحدة المادّة. غيرها يلزمه تحويل مصادَق عليه (§3.4)
  const unit = str(form, 'unit') || material.unit_code
  const { data: unitOk } = await sb().rpc('price_unit_ok', { p_material: material.id, p_unit: unit })
  if (!unitOk) redirect(withFlash(page, 'err', 'unit_incompatible') + anchor)

  const typed = optionalNumber(form, 'unit_price', MAX_AMOUNT)
  if (typed === 'bad') redirect(withFlash(page, 'err', 'amount_invalid') + anchor)

  let price: { unit_price: number; price_origin: string; price_ref_id: string | null }
  if (typed !== null) {
    price = { unit_price: typed, price_origin: 'manual', price_ref_id: null }
  } else {
    const found = await resolveUnitPrice({
      materialId: material.id,
      unit,
      governorate: await governorateOf(item.version.estimate_id),
      taxMode: item.version.tax_mode,
      vatRate: item.version.vat_rate,
    })
    // لا سعر مرجعي ولا استرشادي: يُكتب باليد، ولا يُخمَّن
    if (!found) redirect(withFlash(page, 'err', 'price_missing') + anchor)
    price = { unit_price: found.price, price_origin: found.origin, price_ref_id: found.refId }
  }

  const { data: tail } = await sb().from('estimate_item_materials').select('sort').eq('item_id', item.id).order('sort', { ascending: false }).limit(1).maybeSingle()
  const { error } = await sb()
    .from('estimate_item_materials')
    .insert({
      item_id: item.id,
      material_id: material.id,
      unit_code: unit,
      quantity,
      waste_rate: waste,
      ...price,
      sort: ((tail?.sort as number | undefined) ?? 0) + 10,
    })
  if (error) redirect(withFlash(page, 'err', error.message.includes('frozen') ? 'estimate_frozen' : 'generic') + anchor)

  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'saved') + anchor)
}

export async function saveItemMaterialAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireStaff(locale, 'estimates.prepare')
  const rowId = str(form, 'row_id')
  const fallback = `/${locale}/admin/devis`
  if (!isUuid(rowId)) redirect(withFlash(fallback, 'err', 'not_found'))

  const { data: row } = await sb().from('estimate_item_materials').select('id, item_id, unit_price, price_origin, price_ref_id').eq('id', rowId).maybeSingle()
  const item = row ? await itemOf(row.item_id as string) : null
  if (!row || !item) redirect(withFlash(fallback, 'err', 'not_found'))
  const page = pageOf(locale, item.version.id)
  const anchor = `#item-${item.id}`
  if (!isEditable(item.version.status)) redirect(withFlash(page, 'err', 'estimate_frozen'))

  const quantity = parseDecimal(str(form, 'quantity'))
  const waste = parseDecimal(str(form, 'waste_rate') || '0')
  const price = parseDecimal(str(form, 'unit_price'))
  if (quantity === null || quantity <= 0 || quantity > MAX_QUANTITY) redirect(withFlash(page, 'err', 'quantity_invalid') + anchor)
  if (!isRate(waste)) redirect(withFlash(page, 'err', 'waste_invalid') + anchor)
  if (price === null || price < 0 || price > MAX_AMOUNT) redirect(withFlash(page, 'err', 'amount_invalid') + anchor)

  // سعرٌ بدّله التقني بيده لم يعد «مرجعياً»: يُسجَّل يدوياً
  const changed = Math.round(price * 1000) !== Math.round(Number(row.unit_price) * 1000)
  const { error } = await sb()
    .from('estimate_item_materials')
    .update({
      quantity,
      waste_rate: waste,
      unit_price: price,
      price_origin: changed ? 'manual' : row.price_origin,
      price_ref_id: changed ? null : row.price_ref_id,
    })
    .eq('id', rowId)
  if (error) redirect(withFlash(page, 'err', error.message.includes('frozen') ? 'estimate_frozen' : 'generic') + anchor)

  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'saved') + anchor)
}

export async function deleteItemMaterialAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  await requireStaff(locale, 'estimates.prepare')
  const rowId = str(form, 'row_id')
  const fallback = `/${locale}/admin/devis`
  if (!isUuid(rowId)) redirect(withFlash(fallback, 'err', 'not_found'))

  const { data: row } = await sb().from('estimate_item_materials').select('id, item_id').eq('id', rowId).maybeSingle()
  const item = row ? await itemOf(row.item_id as string) : null
  if (!row || !item) redirect(withFlash(fallback, 'err', 'not_found'))
  const page = pageOf(locale, item.version.id)
  const anchor = `#item-${item.id}`
  if (!isEditable(item.version.status)) redirect(withFlash(page, 'err', 'estimate_frozen'))

  const { error } = await sb().from('estimate_item_materials').delete().eq('id', rowId)
  if (error) redirect(withFlash(page, 'err', error.message.includes('frozen') ? 'estimate_frozen' : 'generic') + anchor)

  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'removed') + anchor)
}

// ───────────────────────────────────────────────── الحالات (§5.6)

const STATUS_ERRORS: [string, string][] = [
  ['estimate is empty', 'estimate_empty'],
  ['transition not allowed', 'already_decided'],
  ['a refusal needs a reason', 'note_required'],
  ['frozen', 'estimate_frozen'],
]
const statusError = (message: string): string => STATUS_ERRORS.find(([needle]) => message.includes(needle))?.[1] ?? 'generic'

/** من يحضّر الديفي: يرسله للمصادقة، يرجعه للتحضير، أو يؤرشفه */
export async function moveEstimateAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'estimates.prepare')
  const version = await versionOf(str(form, 'version_id'))
  if (!version) redirect(withFlash(`/${locale}/admin/devis`, 'err', 'not_found'))
  const page = pageOf(locale, version.id)

  const to = str(form, 'to')
  if (!(PREPARER_TARGETS as readonly string[]).includes(to) || !canTransition(version.status, to)) {
    redirect(withFlash(page, 'err', 'already_decided'))
  }

  const { error } = await sb().rpc('set_estimate_status', { p_version: version.id, p_to: to, p_actor: actor.userId, p_note: null })
  if (error) redirect(withFlash(page, 'err', statusError(error.message)))

  const action = to === 'pending_validation' ? 'estimate.submit' : to === 'in_preparation' ? 'estimate.withdraw' : 'estimate.archive'
  await audit(actor, action, 'estimate_version', version.id, { before: { status: version.status }, after: { status: to } })
  revalidatePath(page)
  const msg = to === 'pending_validation' ? 'estimate_submitted' : to === 'in_preparation' ? 'estimate_withdrawn' : 'estimate_archived'
  redirect(withFlash(page, 'ok', msg))
}

/** المصادقة أو الرفض — بصلاحيتهما. بعد المصادقة: الإصدار مجمَّد ومجاميعه محسوبة في القاعدة. */
export async function decideEstimateAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'estimates.validate')
  const version = await versionOf(str(form, 'version_id'))
  if (!version) redirect(withFlash(`/${locale}/admin/devis`, 'err', 'not_found'))
  const page = pageOf(locale, version.id)

  const to = str(form, 'decision') === 'validate' ? 'validated' : 'refused'
  const note = opt(form, 'note')
  if (!(VALIDATOR_TARGETS as readonly string[]).includes(to) || !canTransition(version.status, to)) {
    redirect(withFlash(page, 'err', 'already_decided'))
  }
  if (to === 'refused' && !note) redirect(withFlash(page, 'err', 'note_required'))

  const { error } = await sb().rpc('set_estimate_status', { p_version: version.id, p_to: to, p_actor: actor.userId, p_note: note })
  if (error) redirect(withFlash(page, 'err', statusError(error.message)))

  await audit(actor, to === 'validated' ? 'estimate.validate' : 'estimate.refuse', 'estimate_version', version.id, {
    before: { status: version.status },
    after: { status: to },
    note,
  })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', to === 'validated' ? 'estimate_validated' : 'estimate_refused'))
}

/** «Toute modification ultérieure doit créer une nouvelle version» */
export async function newVersionAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'estimates.prepare')
  const version = await versionOf(str(form, 'version_id'))
  if (!version) redirect(withFlash(`/${locale}/admin/devis`, 'err', 'not_found'))
  const page = pageOf(locale, version.id)

  const { data, error } = await sb().rpc('new_estimate_version', { p_from: version.id, p_actor: actor.userId })
  if (error || !data) {
    redirect(withFlash(page, 'err', error?.message.includes('open version') ? 'open_version_exists' : 'generic'))
  }

  await audit(actor, 'estimate.new_version', 'estimate_version', String(data), { before: { from: version.id } })
  revalidatePath(page)
  redirect(withFlash(pageOf(locale, String(data)), 'ok', 'version_created'))
}

// ───────────────────────────────────────────────── ربح الشركة (إعدادات الديفي)

/**
 * «نسبة ربح الشركة 35%، وخلّي لي زادة خانة في الإدارة نكتبها أنا» (صاحب المشروع، 20/11/2026).
 * النسبتان تُنسخان في كلّ ديفي جديد (الإصدار الأوّل)؛ ديفي موجود لا يتبدّل — يبدّله التقني في إعداداته.
 */
export async function saveEstimateSettingsAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'rates.margin')
  const page = `/${locale}/admin/devis`
  const margin = parseDecimal(str(form, 'margin_rate'))
  const choiceMargin = parseDecimal(str(form, 'choice_margin_rate'))
  // نسبة الأداء (30/11/2026، «كلّ شيء باراميترابل»): تتنسخ في كلّ ديفي جديد، والمحاكي يقراها
  const vat = parseDecimal(str(form, 'vat_rate'))
  if (!isRate(margin) || !isRate(choiceMargin) || !isRate(vat)) redirect(`${withFlash(page, 'err', 'rate_invalid')}#estimate-settings`)

  const { data: before } = await sb().from('estimate_settings').select('margin_rate, choice_margin_rate, vat_rate').eq('id', true).maybeSingle()
  const { error } = await sb()
    .from('estimate_settings')
    .upsert({ id: true, margin_rate: margin, choice_margin_rate: choiceMargin, vat_rate: vat, updated_by: actor.userId })
  if (error) redirect(`${withFlash(page, 'err', 'generic')}#estimate-settings`)

  await audit(actor, 'estimate.settings', 'estimate_settings', null, {
    before: before ? { margin_rate: Number(before.margin_rate), choice_margin_rate: Number(before.choice_margin_rate), vat_rate: Number(before.vat_rate) } : null,
    after: { margin_rate: margin, choice_margin_rate: choiceMargin, vat_rate: vat },
  })
  revalidatePath(`/${locale}/simulateur`)
  revalidatePath(page)
  redirect(`${withFlash(page, 'ok', 'estimate_settings_saved')}#estimate-settings`)
}

/**
 * اعتماد عرض مزوّد على طلب تسعيرة وإدخاله كسطر مسعّر في إصدار ديفي مفتوح لنفس المشروع
 * بعد مراجعة فريق اللَّبنة (المرحلة 2 — حلقة ملفّ المشروع والديفي).
 */
export async function importQuoteToDevisAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'estimates.prepare')
  const requestId = str(form, 'request_id')
  const quoteId = str(form, 'quote_id')
  const versionId = str(form, 'version_id')
  const lotId = str(form, 'work_category_id')
  const back = isUuid(requestId) ? `/${locale}/admin/achats/${requestId}#quotes` : `/${locale}/admin/achats`
  if (!isUuid(requestId) || !isUuid(quoteId) || !isUuid(versionId) || !isUuid(lotId)) redirect(withFlash(back, 'err', 'not_found'))

  const [{ data: quote }, version] = await Promise.all([
    sb()
      .from('supplier_quotes')
      .select('id, ref, request_id, supplier_id, note, response_kind, supply_mode, devis_version_id, suppliers(company_name), purchase_requests(project_id, ref, reason), supplier_quote_items(request_item_id, unit_price, alternative_text, purchase_request_items(material_id, unit_code, quantity))')
      .eq('id', quoteId)
      .eq('request_id', requestId)
      .maybeSingle(),
    versionOf(versionId),
  ])
  if (!quote || !version) redirect(withFlash(back, 'err', 'not_found'))
  if (quote.devis_version_id) redirect(withFlash(back, 'err', 'quote_already_imported'))
  if (!isEditable(version.status)) redirect(withFlash(back, 'err', 'estimate_frozen'))

  const reqInfo = quote.purchase_requests as unknown as { project_id: string; ref: string; reason: string } | null
  const { data: est } = await sb().from('cost_estimates').select('project_id').eq('id', version.estimate_id).maybeSingle()
  if (!reqInfo || !est || reqInfo.project_id !== est.project_id) redirect(withFlash(back, 'err', 'devis_wrong_project'))

  const lines = (quote.supplier_quote_items ?? []) as unknown as {
    request_item_id: string
    unit_price: number | string
    alternative_text: string | null
    purchase_request_items: { material_id: string | null; unit_code: string; quantity: number | string } | null
  }[]
  // سطر مكتوب باليد (طلب الشيف، 11/12/2026) ما عندوش سلعة في الكاتالوج: ما يدخلش في الديفي متاع الحريف
  const validLines = lines.filter((l) => l.purchase_request_items?.material_id && Number(l.unit_price) > 0)
  if (validLines.length === 0) redirect(withFlash(back, 'err', 'quote_empty'))

  const supplierName = (quote.suppliers as unknown as { company_name: string } | null)?.company_name ?? '—'
  const alts = validLines.map((l) => l.alternative_text).filter(Boolean)
  const noteParts = [
    `${quote.ref} (${reqInfo.ref})`,
    quote.supply_mode === 'supply_install' ? 'Fourniture + pose' : 'Fourniture',
    alts.length > 0 ? `Alt: ${alts.join(' · ')}` : null,
    (quote.note as string | null) ?? null,
  ].filter(Boolean)

  const { data: tail } = await sb().from('estimate_items').select('sort').eq('version_id', version.id).order('sort', { ascending: false }).limit(1).maybeSingle()
  const { data: newItem, error: itemErr } = await sb()
    .from('estimate_items')
    .insert({
      version_id: version.id,
      work_category_id: lotId,
      designation: `${reqInfo.reason} — ${supplierName}`.slice(0, 160),
      note: noteParts.join(' · ').slice(0, 1000),
      supplier_quote_id: quote.id,
      sort: ((tail?.sort as number | undefined) ?? 0) + 10,
    })
    .select('id')
    .single()
  if (itemErr || !newItem) redirect(withFlash(back, 'err', itemErr?.message.includes('frozen') ? 'estimate_frozen' : 'generic'))

  // سعر العرض بالأداء (TTC): يتحوّل لدون أداء كي يكون إصدار الديفي HT
  const factor = version.tax_mode === 'HT' ? 1 + version.vat_rate / 100 : 1
  const matRows = validLines.map((l, idx) => ({
    item_id: newItem.id as string,
    material_id: l.purchase_request_items!.material_id as string,
    unit_code: l.purchase_request_items!.unit_code,
    quantity: Number(l.purchase_request_items!.quantity),
    waste_rate: 0,
    unit_price: Math.round((Number(l.unit_price) / factor) * 1000) / 1000,
    price_origin: 'supplier_quote',
    price_ref_id: null,
    supplier_quote_id: quote.id as string,
    sort: (idx + 1) * 10,
  }))
  const { error: matErr } = await sb().from('estimate_item_materials').insert(matRows)
  if (matErr) {
    await sb().from('estimate_items').delete().eq('id', newItem.id)
    redirect(withFlash(back, 'err', 'generic'))
  }

  await sb()
    .from('supplier_quotes')
    .update({
      devis_approved_at: new Date().toISOString(),
      devis_approved_by: actor.userId,
      devis_version_id: version.id,
      devis_item_id: newItem.id as string,
    })
    .eq('id', quote.id)

  await audit(actor, 'estimate.import_quote', 'estimate_version', version.id, {
    after: { quote_ref: quote.ref, supplier: supplierName, lines: matRows.length, item_id: newItem.id },
  })
  revalidatePath(back)
  revalidatePath(pageOf(locale, version.id))
  redirect(withFlash(`${pageOf(locale, version.id)}#item-${newItem.id}`, 'ok', 'quote_imported_devis'))
}
