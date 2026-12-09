'use server'

import { revalidatePublic } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { parseDecimal } from '@/lib/format'
import { isUuid, str, withFlash, withOpen } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'
import { WORK_ITEM_CODE, isWorkItemUnit, supplyAsPrice, validPrice } from '@/lib/work-items'
import { parseRatio } from '@/lib/estimate-ratios'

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
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'saved'))
}

/** بند جديد في المكتبة، أو تعديل تسميته ولوطه ووحدته */
export async function saveWorkItemAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'rates.workitems')
  const page = `/${locale}/admin/postes`
  // a refusal opens «new item» again (it lives in the page's «more» sheet), the message in it (manager 09/12, sweep finding 3)
  const again = withOpen(page, 'new')

  const id = str(form, 'id')
  const code = str(form, 'code')
  const lotId = str(form, 'work_category_id')
  const nameAr = str(form, 'name_ar')
  const nameFr = str(form, 'name_fr')
  const unit = str(form, 'unit')
  if (id && !isUuid(id)) redirect(withFlash(page, 'err', 'not_found'))
  if (!WORK_ITEM_CODE.test(code) || code.length > 20) redirect(withFlash(again, 'err', 'workitem_code'))
  if (nameAr.length < 2 || nameFr.length < 2) redirect(withFlash(again, 'err', 'name_required'))
  if (!isUuid(lotId)) redirect(withFlash(again, 'err', 'lot_required'))
  if (!isWorkItemUnit(unit)) redirect(withFlash(again, 'err', 'unit_required'))

  const { data: lot } = await sb().from('work_categories').select('id').eq('id', lotId).maybeSingle()
  if (!lot) redirect(withFlash(again, 'err', 'lot_required'))

  const next = { labor_min: price(form, 'labor_min'), labor_max: price(form, 'labor_max'), labor_rate: price(form, 'labor_rate') }
  if (next.labor_min === 'bad' || next.labor_max === 'bad' || next.labor_rate === 'bad') redirect(withFlash(again, 'err', 'amount_invalid'))
  const prices = next as { labor_min: number | null; labor_max: number | null; labor_rate: number | null }
  if (!validPrice(prices)) redirect(withFlash(again, 'err', 'range_invalid'))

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
    if (error || !data) redirect(withFlash(again, 'err', error?.code === '23505' ? 'code_taken' : 'generic'))
    await audit(actor, 'workitem.create', 'work_item', data.id, { after: { code } })
  }

  revalidatePublic(page)
  redirect(withFlash(page, 'ok', id ? 'saved' : 'created'))
}

/**
 * «نسب الديفي التقديري» (29/11/2026، صاحب المشروع: النسب من الدار المرجع 120 م² وتتبدّل من الإدارة): لكلّ بند قدّاش للمتر
 * المربّع المبني، ولّا كمّية ثابتة للمشروع. الزوز فارغين ← البند بلا نسبة («كمّية ناقصة» في التقديري).
 */
export async function saveEstimateRatiosAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'rates.workitems')
  const page = `/${locale}/admin/postes/nisab`
  const ids = form.getAll('item').map(String).filter(isUuid)
  const { data: before } = await sb().from('estimate_ratios').select('work_item_id, per_m2, fixed')
  const old = new Map(((before ?? []) as { work_item_id: string; per_m2: number | null; fixed: number | null }[]).map((r) => [r.work_item_id, r]))

  // كلّ الخانات تتفحص قبل ما يتكتب حتّى شيء
  const wanted: { id: string; per_m2: number | null; fixed: number | null }[] = []
  for (const id of ids) {
    const per = parseRatio(str(form, `r_${id}`))
    const fix = parseRatio(str(form, `f_${id}`))
    if (per === 'bad' || fix === 'bad') {
      // a ratio, not a price, and which row (manager 09/12, sweep finding 5): «النسبة غير صالحة في البند 1.1»
      const { data: item } = await sb().from('work_items').select('code').eq('id', id).maybeSingle()
      const code = (item?.code as string | undefined) ?? ''
      redirect(withFlash(code ? `${page}?row=${encodeURIComponent(code)}#ratio-${code}` : page, 'err', 'ratio_invalid'))
    }
    const was = old.get(id)
    const same = (was ? (was.per_m2 === null ? null : Number(was.per_m2)) : null) === per && (was ? (was.fixed === null ? null : Number(was.fixed)) : null) === fix
    if (!same) wanted.push({ id, per_m2: per, fixed: fix })
  }
  for (const w of wanted) {
    const { error } =
      w.per_m2 === null && w.fixed === null
        ? await sb().from('estimate_ratios').delete().eq('work_item_id', w.id)
        : await sb()
            .from('estimate_ratios')
            .upsert({ work_item_id: w.id, per_m2: w.fixed !== null ? null : w.per_m2, fixed: w.fixed, basis: actor.fullName.slice(0, 120), updated_by: actor.userId, updated_at: new Date().toISOString() })
    if (error) redirect(withFlash(page, 'err', 'generic'))
  }
  if (wanted.length > 0) await audit(actor, 'ratios.save', 'work_item', null, { after: { changed: wanted.length, items: wanted } })
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'ratios_saved'))
}
