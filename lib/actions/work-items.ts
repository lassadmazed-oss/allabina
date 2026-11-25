'use server'

import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { parseDecimal } from '@/lib/format'
import { isUuid, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'
import { WORK_ITEM_CODE, isWorkItemUnit, supplyAsPrice, validPrice } from '@/lib/work-items'

/**
 * مكتبة البنود — سعر اليد العاملة وسعر السلعة لكلّ بند شغل (§5.3؛ «كل فصل فيه سلعة ويد عاملة»، 20/11/2026).
 *
 * القائمة جاءت من صاحب المشروع، وتبقى بيده: يبدّل المدى، يكتب السعر
 * المعتمَد، يعطّل بنداً أو يضيف آخر — بلا مطوّر. تعديلها لا يمسّ ديفي
 * موجوداً: البند يُنسخ في الديفي يوم يُختار.
 */

const MAX = 1_000_000

/** خانة سعر: فارغة ← null، غير صالحة ← 'bad' */
const price = (form: FormData, key: string): number | null | 'bad' => {
  const raw = str(form, key)
  if (!raw) return null
  const n = parseDecimal(raw)
  return n === null || n < 0 || n > MAX ? 'bad' : n
}

const PRICE_KEYS = ['labor_min', 'labor_max', 'labor_rate', 'supply_min', 'supply_max', 'supply_rate'] as const
type Prices = Record<(typeof PRICE_KEYS)[number], number | null>
/** اسم الخانة في النموذج لكلّ سعر */
const FIELD: Record<(typeof PRICE_KEYS)[number], string> = {
  labor_min: 'min',
  labor_max: 'max',
  labor_rate: 'rate',
  supply_min: 'smin',
  supply_max: 'smax',
  supply_rate: 'srate',
}

/** كلّ أسعار الصفحة دفعةً واحدة: مدى اليد ومعتمدها، مدى السلعة ومعتمدها، ومفعَّل أم لا */
export async function saveWorkItemPricesAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'rates.workitems')
  const page = `/${locale}/admin/postes`

  const { data } = await sb().from('work_items').select(`id, ${PRICE_KEYS.join(', ')}, is_active`)
  const rows = (data ?? []) as unknown as (Prices & { id: string; is_active: boolean })[]

  const changes: (Prices & { id: string; is_active: boolean; supply_provisional?: false })[] = []
  for (const row of rows) {
    // سطرٌ ليس في النموذج (أُضيف من نافذة أخرى) يُترك كما هو
    if (form.get(`seen_${row.id}`) === null) continue
    const next = Object.fromEntries(PRICE_KEYS.map((k) => [k, price(form, `${FIELD[k]}_${row.id}`)])) as Record<(typeof PRICE_KEYS)[number], number | null | 'bad'>
    if (PRICE_KEYS.some((k) => next[k] === 'bad')) redirect(withFlash(page, 'err', 'amount_invalid'))
    const clean = next as Prices
    if (!validPrice(clean) || !validPrice(supplyAsPrice(clean))) redirect(withFlash(page, 'err', 'range_invalid'))
    const isActive = form.get(`active_${row.id}`) === 'on'
    const same = PRICE_KEYS.every((k) => Number(row[k] ?? -1) === Number(clean[k] ?? -1)) && row.is_active === isActive
    // سوم سلعة «مؤقّت» (من الإنترنت) يولّي متاعكم كي تبدّلو فيه حاجة (26/11/2026)
    const supplyTouched = (['supply_min', 'supply_max', 'supply_rate'] as const).some((k) => Number(row[k] ?? -1) !== Number(clean[k] ?? -1))
    if (!same) changes.push({ id: row.id, ...clean, is_active: isActive, ...(supplyTouched ? { supply_provisional: false } : {}) })
  }

  const results = await Promise.all(
    changes.map(({ id, ...c }) => sb().from('work_items').update({ ...c, updated_by: actor.userId }).eq('id', id))
  )
  if (results.some((r) => r.error)) redirect(withFlash(page, 'err', 'generic'))

  if (changes.length > 0) await audit(actor, 'workitem.prices', 'work_item', null, { after: { changed: changes.length, items: changes } })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'saved'))
}

/** بند جديد في المكتبة، أو تعديل تسميته ولوطه ووحدته */
export async function saveWorkItemAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'rates.workitems')
  const page = `/${locale}/admin/postes`

  const id = str(form, 'id')
  const code = str(form, 'code')
  const lotId = str(form, 'work_category_id')
  const nameAr = str(form, 'name_ar')
  const nameFr = str(form, 'name_fr')
  const unit = str(form, 'unit')
  if (id && !isUuid(id)) redirect(withFlash(page, 'err', 'not_found'))
  if (!WORK_ITEM_CODE.test(code) || code.length > 20) redirect(withFlash(page, 'err', 'workitem_code'))
  if (nameAr.length < 2 || nameFr.length < 2) redirect(withFlash(page, 'err', 'name_required'))
  if (!isUuid(lotId)) redirect(withFlash(page, 'err', 'lot_required'))
  if (!isWorkItemUnit(unit)) redirect(withFlash(page, 'err', 'unit_required'))

  const { data: lot } = await sb().from('work_categories').select('id').eq('id', lotId).maybeSingle()
  if (!lot) redirect(withFlash(page, 'err', 'lot_required'))

  const next = { labor_min: price(form, 'labor_min'), labor_max: price(form, 'labor_max'), labor_rate: price(form, 'labor_rate') }
  if (next.labor_min === 'bad' || next.labor_max === 'bad' || next.labor_rate === 'bad') redirect(withFlash(page, 'err', 'amount_invalid'))
  const prices = next as { labor_min: number | null; labor_max: number | null; labor_rate: number | null }
  if (!validPrice(prices)) redirect(withFlash(page, 'err', 'range_invalid'))

  const payload = { code, work_category_id: lotId, name_ar: nameAr.slice(0, 200), name_fr: nameFr.slice(0, 200), unit, ...prices, updated_by: actor.userId }

  if (id) {
    const { error } = await sb().from('work_items').update(payload).eq('id', id)
    if (error) redirect(withFlash(page, 'err', error.code === '23505' ? 'code_taken' : 'generic'))
    await audit(actor, 'workitem.update', 'work_item', id, { after: { code } })
  } else {
    const { data: tail } = await sb().from('work_items').select('sort').order('sort', { ascending: false }).limit(1).maybeSingle()
    const { data, error } = await sb()
      .from('work_items')
      .insert({ ...payload, sort: ((tail?.sort as number | undefined) ?? 0) + 10 })
      .select('id')
      .single()
    if (error || !data) redirect(withFlash(page, 'err', error?.code === '23505' ? 'code_taken' : 'generic'))
    await audit(actor, 'workitem.create', 'work_item', data.id, { after: { code } })
  }

  revalidatePath(page)
  redirect(withFlash(page, 'ok', id ? 'saved' : 'created'))
}
