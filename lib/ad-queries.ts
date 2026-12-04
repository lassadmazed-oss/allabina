import 'server-only'
import { cache } from 'react'
import { isAdSpace, isSpaceShown, type AdSpace, type ShownAd } from '@/lib/ads'
import { coversOf } from '@/lib/choice-queries'
import { getBanners } from '@/lib/partner-queries'
import { sb } from '@/lib/supabase'

/**
 * قراءات المساحات الإشهارية. ما يظهر للعموم يُقرأ من النظرة `ad_showcase` وحدها: إعلان مفعَّل،
 * في مدّته، في مساحة مفعَّلة. لا صفحة تعيد كتابة هذا الشرط.
 */

const num = (v: unknown): number => Number(v ?? 0)

export const getAdSpaces = cache(async (activeOnly = true): Promise<AdSpace[]> => {
  let query = sb().from('ad_spaces').select('code, name_ar, name_fr, summary_ar, summary_fr, monthly_price, is_active, sort').order('sort')
  if (activeOnly) query = query.eq('is_active', true)
  const { data } = await query
  // للعموم: المساحة المخبّاة (الشريط الدوّار، 24/11/2026) كغير المفعَّلة. للإدارة: الكلّ، لتُسمّى إعلاناتها القديمة
  return ((data ?? []) as AdSpace[]).filter((s) => isAdSpace(s.code) && (!activeOnly || isSpaceShown(s.code))).map((s) => ({ ...s, monthly_price: num(s.monthly_price) }))
})

/** كلّ الإعلانات الظاهرة اليوم، بترتيبها */
export const getShownAds = cache(async (): Promise<ShownAd[]> => {
  const { data } = await sb().from('ad_showcase').select('id, ref, space_code, advertiser_name, title, subtitle, link_url, is_test, partner_ref').order('sort').order('created_at').limit(60)
  // إعلان في مساحة مخبّاة لا يظهر في مكان: لا يُحسب ظاهراً (لوحة الإشهار تقول الحقيقة)
  return ((data ?? []) as ShownAd[]).filter((x) => isSpaceShown(x.space_code))
})

/** منتَج شريك يدور في الواجهة: «اللي عندو برودوي زادة يبدا يدور» */
export type ShowcaseProduct = { article_id: string; ref: string; name: string; price: number; company_name: string; partner_ref: string; cover: string | null; name_fr: string | null; company_name_fr: string | null }

const PRODUCTS_PER_PARTNER = 3
const PRODUCTS_MAX = 18

/**
 * قطع الكاتالوج المنشورة للشركاء الذين باكُهم يحمل البانيير (النظرتان partner_banners و
 * choice_catalogue): الأحدث أوّلاً، ثلاث لكلّ شريك على الأكثر حتّى لا يملأ واحدٌ الواجهة.
 */
export const getShowcaseProducts = cache(async (): Promise<ShowcaseProduct[]> => {
  const partners = await getBanners()
  if (partners.length === 0) return []
  const { data } = await sb()
    .from('choice_catalogue')
    .select('article_id, ref, name, price, company_name, partner_ref, supplier_id, created_at, name_fr, company_name_fr')
    .in(
      'supplier_id',
      partners.map((p) => p.supplier_id)
    )
    .order('created_at', { ascending: false })
    .limit(120)
  type Row = Omit<ShowcaseProduct, 'cover'> & { supplier_id: string }
  const taken = new Map<string, number>()
  const picked: Row[] = []
  for (const row of (data ?? []) as Row[]) {
    const count = taken.get(row.supplier_id) ?? 0
    if (count >= PRODUCTS_PER_PARTNER) continue
    taken.set(row.supplier_id, count + 1)
    picked.push(row)
    if (picked.length >= PRODUCTS_MAX) break
  }
  const covers = await coversOf(picked.map((r) => r.article_id))
  return picked.map(({ supplier_id: _owner, ...r }) => ({ ...r, price: num(r.price), cover: covers.get(r.article_id) ?? null }))
})

// ───────────────────────────────────────────────── للفريق

export type AdRow = {
  id: string
  ref: string
  space_code: string
  advertiser_name: string
  title: string
  subtitle: string | null
  link_url: string | null
  starts_on: string
  ends_on: string | null
  is_active: boolean
  is_test: boolean
  sort: number
  created_at: string
}

export async function getAds(): Promise<AdRow[]> {
  const { data } = await sb().from('ads').select('id, ref, space_code, advertiser_name, title, subtitle, link_url, starts_on, ends_on, is_active, is_test, sort, created_at').order('created_at', { ascending: false }).limit(300)
  return (data ?? []) as AdRow[]
}

export type AdRequestRow = { id: string; full_name: string; phone: string; company: string | null; space_code: string | null; message: string | null; status: string; note: string | null; created_at: string }

export async function getAdRequests(): Promise<AdRequestRow[]> {
  const { data } = await sb().from('ad_requests').select('id, full_name, phone, company, space_code, message, status, note, created_at').order('created_at', { ascending: false }).limit(200)
  return (data ?? []) as AdRequestRow[]
}

/** طلبات المعلنين الجديدة: الرقم على القائمة */
// القائمة ولوحة القيادة تحسبوه في نفس الطلب: مرّة وحدة (السرعة، 25/11/2026)
export const countNewAdRequests = cache(async (): Promise<number> => {
  const { count } = await sb().from('ad_requests').select('id', { count: 'exact', head: true }).eq('status', 'new')
  return count ?? 0
})
