import 'server-only'
import { isUuid, opt, str } from '@/lib/form'
import { sb } from '@/lib/supabase'

/**
 * أصناف المزوّد ومناطق تسليمه — §2.3 و§4.1.
 *
 * نفس القواعد سواء كتب المزوّد أو كتبت الإدارة عنه. ومعرّف الشركة لا يُقرأ
 * هنا من النموذج: يعطيه المنادي — من الجلسة للمزوّد، ومن صفحة المزوّد
 * للإدارة بعد فحص صلاحيتها.
 */

export type ScopeResult = { ok: true; detail: Record<string, unknown> } | { ok: false; error: string }

export async function replaceCategories(supplierId: string, form: FormData): Promise<ScopeResult> {
  const picked = [...new Set(form.getAll('categories').map((v) => String(v)))].filter(isUuid)
  const { error } = await sb().rpc('set_supplier_categories', { p_supplier: supplierId, p_categories: picked })
  if (error) return { ok: false, error: 'generic' }
  return { ok: true, detail: { categories: picked } }
}

export async function saveZone(supplierId: string, form: FormData): Promise<ScopeResult> {
  const governorate = str(form, 'governorate_code')
  const daysRaw = str(form, 'delivery_days')
  const days = daysRaw ? Number.parseInt(daysRaw, 10) : null
  const note = opt(form, 'transport_note')?.slice(0, 160) ?? null

  if (!governorate) return { ok: false, error: 'zone_required' }
  if (days !== null && (!Number.isFinite(days) || days < 0 || days > 365)) return { ok: false, error: 'days_invalid' }

  const { data: gov } = await sb().from('governorates').select('code').eq('code', governorate).maybeSingle()
  if (!gov) return { ok: false, error: 'zone_required' }

  const row = { supplier_id: supplierId, governorate_code: governorate, delivery_days: days, transport_note: note }
  const { error } = await sb().from('supplier_zones').upsert(row, { onConflict: 'supplier_id,governorate_code' })
  if (error) return { ok: false, error: 'generic' }
  return { ok: true, detail: row }
}

export async function removeZone(supplierId: string, form: FormData): Promise<ScopeResult> {
  const governorate = str(form, 'governorate_code')
  if (!governorate) return { ok: false, error: 'not_found' }
  const { error } = await sb().from('supplier_zones').delete().eq('supplier_id', supplierId).eq('governorate_code', governorate)
  if (error) return { ok: false, error: 'generic' }
  return { ok: true, detail: { governorate_code: governorate } }
}

export type Zone = { governorate_code: string; delivery_days: number | null; transport_note: string | null }

export async function getScope(supplierId: string): Promise<{ categoryIds: string[]; zones: Zone[] }> {
  const [{ data: cats }, { data: zones }] = await Promise.all([
    sb().from('supplier_categories').select('category_id').eq('supplier_id', supplierId),
    sb().from('supplier_zones').select('governorate_code, delivery_days, transport_note').eq('supplier_id', supplierId).order('governorate_code'),
  ])
  return {
    categoryIds: (cats ?? []).map((c) => c.category_id as string),
    zones: (zones ?? []) as Zone[],
  }
}
