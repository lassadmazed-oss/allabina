import 'server-only'
import { cache } from 'react'
import { sb } from '@/lib/supabase'
import { unitAllowedFor, type Conversion } from '@/lib/units'

/** قراءات مرجعية مشتركة — مرّة واحدة في الطلب (React cache) */

export type Category = {
  id: string
  parent_id: string | null
  code: string
  name_ar: string
  name_fr: string
  sort: number
  is_active: boolean
}

export type Unit = { code: string; name_ar: string; name_fr: string; symbol: string; dimension: string; is_active: boolean }
export type Governorate = { code: string; name_ar: string; name_fr: string }
export type PriceSource = { id: number; code: string; name_ar: string; name_fr: string }

export const getCategories = cache(async (): Promise<Category[]> => {
  const { data } = await sb()
    .from('material_categories')
    .select('id, parent_id, code, name_ar, name_fr, sort, is_active')
    .order('sort')
    .order('name_fr')
  return (data ?? []) as Category[]
})

/** الأصناف الرئيسية، وتحت كلٍّ فروعه */
export function asTree(categories: Category[]): { parent: Category; children: Category[] }[] {
  const parents = categories.filter((c) => !c.parent_id)
  return parents.map((parent) => ({
    parent,
    children: categories.filter((c) => c.parent_id === parent.id),
  }))
}

/** كلّ الوحدات، المعطَّلة معها — لصفحة إدارتها */
export const getAllUnits = cache(async (): Promise<Unit[]> => {
  const { data } = await sb()
    .from('material_units')
    .select('code, name_ar, name_fr, symbol, dimension, is_active')
    .order('sort')
  return (data ?? []) as Unit[]
})

/** الوحدات المفعَّلة — ما يُختار منه في النماذج */
export const getUnits = cache(async (): Promise<Unit[]> => (await getAllUnits()).filter((u) => u.is_active))

/** معاملات التحويل المصادَق عليها وحدها — غيرها لا يدخل أيّ حساب (§3.4) */
export const getConversions = cache(async (): Promise<Conversion[]> => {
  const { data } = await sb()
    .from('unit_conversions')
    .select('material_id, from_unit, to_unit, factor')
    .not('validated_at', 'is', null)
  return ((data ?? []) as { material_id: string | null; from_unit: string; to_unit: string; factor: number }[]).map((c) => ({
    materialId: c.material_id,
    fromUnit: c.from_unit,
    toUnit: c.to_unit,
    factor: Number(c.factor),
    validated: true,
  }))
})

/**
 * الوحدات التي يجوز تسعير هذه المادّة بها: وحدتها، وما له تحويل مصادَق عليه
 * إليها. النموذج لا يعرض ما سترفضه القاعدة (price_unit_ok).
 */
export function unitsFor(units: Unit[], materialUnit: string, conversions: Conversion[], materialId: string): Unit[] {
  return units.filter((u) => unitAllowedFor(materialUnit, u.code, conversions, materialId))
}

export const getGovernorates = cache(async (): Promise<Governorate[]> => {
  const { data } = await sb().from('governorates').select('code, name_ar, name_fr').order('sort')
  return (data ?? []) as Governorate[]
})

export const getPriceSources = cache(async (): Promise<PriceSource[]> => {
  const { data } = await sb().from('price_sources').select('id, code, name_ar, name_fr').order('id')
  return (data ?? []) as PriceSource[]
})

/** عدد العروض التي تنتظر قراراً — شارة القائمة */
export const countPendingPrices = cache(async (): Promise<number> => {
  const { count } = await sb()
    .from('material_prices')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'pending')
    .eq('price_type', 'fournisseur')
  return count ?? 0
})

/** عدد الديفيات التي تنتظر المصادقة — شارة القائمة */
export const countPendingEstimates = cache(async (): Promise<number> => {
  const { count } = await sb().from('estimate_versions').select('id', { count: 'exact', head: true }).eq('status', 'pending_validation')
  return count ?? 0
})

/** عدد مطالب الشراء التي تنتظر المصادقة — شارة القائمة */
export const countPendingRequests = cache(async (): Promise<number> => {
  const { count } = await sb().from('purchase_requests').select('id', { count: 'exact', head: true }).eq('status', 'submitted')
  return count ?? 0
})

/** طلبات سلعة من الحضائر تنتظر القرار — شارة القائمة */
export const countPendingNeeds = cache(async (): Promise<number> => {
  const { count } = await sb().from('site_needs').select('id', { count: 'exact', head: true }).eq('status', 'sent')
  return count ?? 0
})

/** طلبات نقلة من الحضائر تنتظر القرار — شارة القائمة (25/11/2026) */
export const countPendingTransports = cache(async (): Promise<number> => {
  const { count } = await sb().from('site_transports').select('id', { count: 'exact', head: true }).eq('status', 'sent')
  return count ?? 0
})

/** مطالب سكن تنتظر قرار القبول أو الرفض — شارة القائمة */
export const countRequestsToDecide = cache(async (): Promise<number> => {
  const { count } = await sb().from('housing_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending_decision').is('deleted_at', null)
  return count ?? 0
})

/** نصّ بحثٍ يدخل في فلتر PostgREST: بلا الفواصل والأقواس التي تكسر صيغته */
/** مواطنون كتبوا رقمهم في «نسيت كلمة السرّ» وينتظرون اتّصال عون */
export const countPendingResets = cache(async (): Promise<number> => {
  const { count } = await sb().from('password_reset_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending').not('citizen_id', 'is', null)
  return count ?? 0
})

export const safeSearch = (q: string): string => q.replace(/[,()%*\\]/g, ' ').trim().slice(0, 80)
