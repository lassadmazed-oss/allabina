import 'server-only'
import { cache } from 'react'
import type { PartnerMeta } from '@/lib/catalogue'
import type { ArticleStatus, ChoiceCategory, QuantityMode } from '@/lib/choices'
import { sb } from '@/lib/supabase'

/**
 * قراءات كاتالوج الاختيارات. ما يراه العموم يُقرأ من النظرة `choice_catalogue` وحدها:
 * قطعة منشورة لشريكٍ ظاهر (حساب مفعَّل + باك جارٍ). لا صفحة تعيد كتابة هذا الشرط.
 */

const num = (v: unknown): number => Number(v ?? 0)

export const getChoiceCategories = cache(async (activeOnly = true): Promise<ChoiceCategory[]> => {
  let query = sb().from('choice_categories').select('code, name_ar, name_fr, quantity_mode, area_factor, count_per_100m2, sort, is_active, work_item_code').order('sort')
  if (activeOnly) query = query.eq('is_active', true)
  const { data } = await query
  return ((data ?? []) as ChoiceCategory[]).map((c) => ({ ...c, area_factor: num(c.area_factor), count_per_100m2: num(c.count_per_100m2) }))
})

export type CatalogueArticle = {
  article_id: string
  ref: string
  category_code: string
  name: string
  description: string | null
  price: number
  quantity_mode: QuantityMode
  area_factor: number
  count_per_100m2: number
  supplier_id: string
  partner_ref: string
  company_name: string
  trade: string
  featured: boolean
  /** مجموعتها داخل كاتالوج الشركة («الألوان»، «دهن داخلي»…) */
  family: string | null
  logo_media_id: string | null
  /** متى كُتبت القطعة: للترتيب «الأحدث» */
  created_at: string
  /** أوّل صورة — واجهة البطاقة */
  cover: string | null
  /** النسخة الفرنسية (04/12/2026): فارغة = الصفحة الفرنسية تعرض الأصل — lib/french-text.ts */
  name_fr: string | null
  description_fr: string | null
  company_name_fr: string | null
  catalog_id?: string | null
  supply_mode?: 'supply_only' | 'supply_install' | 'both'
  availability?: 'in_stock' | 'on_order' | 'unavailable'
  delivery_note?: string | null
  stage_code?: string | null
}

const CATALOGUE = 'article_id, ref, category_code, name, description, price, created_at, quantity_mode, area_factor, count_per_100m2, category_sort, supplier_id, partner_ref, company_name, trade, featured, pack_sort, family, logo_media_id, name_fr, description_fr, company_name_fr, catalog_id, supply_mode, availability, delivery_note, stage_code'

type Raw = Omit<CatalogueArticle, 'cover'>
const toArticle = (r: Raw): Raw => ({ ...r, price: num(r.price), area_factor: num(r.area_factor), count_per_100m2: num(r.count_per_100m2) })

/** أوّل صورة لكلّ قطعة */
export async function coversOf(articleIds: readonly string[]): Promise<Map<string, string>> {
  const first = new Map<string, string>()
  if (articleIds.length === 0) return first
  const { data } = await sb().from('partner_media').select('id, article_id').in('article_id', [...articleIds]).order('sort').order('created_at')
  for (const row of (data ?? []) as { id: string; article_id: string }[]) if (!first.has(row.article_id)) first.set(row.article_id, row.id)
  return first
}

async function withCovers(rows: Raw[]): Promise<CatalogueArticle[]> {
  const covers = await coversOf(rows.map((r) => r.article_id))
  return rows.map((r) => ({ ...r, cover: covers.get(r.article_id) ?? null }))
}

/** الكاتالوج العمومي: الشريك المميَّز أوّلاً، ثمّ الأحدث (29/11/2026: القطعة الجديدة تبان في الأوّل، موش حسب سومها) */
export async function getCatalogue(filter: { category?: string; supplierId?: string } = {}): Promise<CatalogueArticle[]> {
  let query = sb().from('choice_catalogue').select(CATALOGUE)
  if (filter.category) query = query.eq('category_code', filter.category)
  if (filter.supplierId) query = query.eq('supplier_id', filter.supplierId)
  const { data } = await query.order('category_sort').order('featured', { ascending: false }).order('created_at', { ascending: false }).limit(1000)
  return withCovers(((data ?? []) as unknown as Raw[]).map(toArticle))
}

/**
 * ما يُعرف عن الشركاء خارج نظرة الكاتالوج: ولاية كلّ واحد، وهل تثبّت الفريق من معطياته («موثّق»).
 * يُرجَع للصفحة بوليان وحده: لا تاريخ التثبّت ولا من تثبّت.
 */
export async function getPartnerMeta(supplierIds: readonly string[]): Promise<Map<string, PartnerMeta>> {
  const out = new Map<string, PartnerMeta>()
  const ids = [...new Set(supplierIds)]
  if (ids.length === 0) return out
  const { data } = await sb().from('suppliers').select('id, governorate_code, coordinates_verified_at').in('id', ids)
  for (const r of (data ?? []) as { id: string; governorate_code: string | null; coordinates_verified_at: string | null }[]) out.set(r.id, { governorate_code: r.governorate_code, verified: !!r.coordinates_verified_at })
  return out
}

/**
 * كم قطعة ظاهرة في كاتالوج كلّ شركة («شركاء اللّبنة»، 05/12/2026: «N عناصر بالكتالوج» على البطاقة). من النظرة
 * choice_catalogue: المنشور وحدو، وفي حدود باك الشركة — نفس اللي يشوفو الزائر في صفحتها.
 */
export async function getCatalogueCounts(supplierIds: readonly string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  const ids = [...new Set(supplierIds)]
  if (ids.length === 0) return out
  const { data } = await sb().from('choice_catalogue').select('supplier_id').in('supplier_id', ids)
  for (const r of (data ?? []) as { supplier_id: string }[]) out.set(r.supplier_id, (out.get(r.supplier_id) ?? 0) + 1)
  return out
}

export type CatalogueBrand = { supplier_id: string; partner_ref: string; company_name: string; logo_media_id: string | null; featured: boolean; articles: number; from: number; cover: string | null }

/**
 * «كي ننزل على الدهن يخرجولي الشركات الكلّ»: شركات صنفٍ من قطعه المنشورة — المميَّزة أوّلاً.
 * `from`: أرخص قطعة لها في هذا الصنف.
 */
export function brandsOf(articles: readonly CatalogueArticle[]): CatalogueBrand[] {
  const out = new Map<string, CatalogueBrand>()
  for (const a of articles) {
    const b = out.get(a.supplier_id)
    if (b) {
      b.articles += 1
      b.from = Math.min(b.from, a.price)
      b.cover = b.cover ?? a.cover
    } else {
      out.set(a.supplier_id, { supplier_id: a.supplier_id, partner_ref: a.partner_ref, company_name: a.company_name, logo_media_id: a.logo_media_id, featured: a.featured, articles: 1, from: a.price, cover: a.cover })
    }
  }
  return [...out.values()].sort((x, y) => Number(y.featured) - Number(x.featured) || x.company_name.localeCompare(y.company_name))
}

/** قطع شركةٍ تحت مجموعاتها، بترتيب ظهورها؛ ما لا مجموعة له تحت المفتاح الفارغ، في الآخر */
export function byFamily<T extends { family: string | null }>(articles: readonly T[]): [string, T[]][] {
  const out = new Map<string, T[]>()
  for (const a of articles) {
    const key = a.family?.trim() ?? ''
    const list = out.get(key)
    if (list) list.push(a)
    else out.set(key, [a])
  }
  return [...out.entries()].sort(([x], [y]) => Number(x === '') - Number(y === ''))
}

export type ArticleMedia = { id: string; caption: string | null }

/** قطعة ظاهرة للعموم، بمرجعها. غير الظاهرة = غير موجودة */
export async function getCatalogueArticle(ref: string): Promise<(CatalogueArticle & { media: ArticleMedia[] }) | null> {
  const { data, error } = await sb().from('choice_catalogue').select(CATALOGUE).eq('ref', ref).maybeSingle()
  // قراءة فشلت ≠ قطعة موش موجودة (أوديت 05/12/2026 العشية): ترمي، وما يتحفظش 404
  if (error) throw new Error(`choice_catalogue: ${error.code ?? 'read failed'}`)
  if (!data) return null
  const row = toArticle(data as unknown as Raw)
  const media = await getArticleMedia(row.article_id)
  return { ...row, cover: media[0]?.id ?? null, media }
}

/** قطعٌ ظاهرة للعموم، بمعرّفاتها — «مشروعي» لا يحسب بقطعة سُحبت أو انتهى باك صاحبها */
export async function getCatalogueByIds(ids: readonly string[]): Promise<CatalogueArticle[]> {
  return (await getCatalogueWithCovers(ids)).listed
}

/**
 * القطع الظاهرة بمعرّفاتها، وصور المعرّفات الكلّ (حتّى اللي سُحبت من الكاتالوج: «مشروعي» يعرضها باسمها وصورتها).
 * المعرّفات معروفة من قبل: الصور تتقرا مع القطع، موش بعدها (السرعة، 25/11/2026).
 */
export async function getCatalogueWithCovers(ids: readonly string[]): Promise<{ listed: CatalogueArticle[]; covers: Map<string, string> }> {
  if (ids.length === 0) return { listed: [], covers: new Map() }
  const [{ data }, covers] = await Promise.all([sb().from('choice_catalogue').select(CATALOGUE).in('article_id', [...ids]), coversOf(ids)])
  const listed = ((data ?? []) as unknown as Raw[]).map(toArticle).map((r) => ({ ...r, cover: covers.get(r.article_id) ?? null }))
  return { listed, covers }
}

export async function getArticleMedia(articleId: string): Promise<ArticleMedia[]> {
  const { data } = await sb().from('partner_media').select('id, caption').eq('article_id', articleId).order('sort').order('created_at')
  return (data ?? []) as ArticleMedia[]
}

export type MyArticle = {
  id: string
  ref: string
  category_code: string
  name: string
  description: string | null
  price: number
  status: ArticleStatus
  refuse_reason: string | null
  created_at: string
  supplier_id: string
  family: string | null
  name_fr: string | null
  description_fr: string | null
  catalog_id?: string | null
  supply_mode?: 'supply_only' | 'supply_install' | 'both'
  availability?: 'in_stock' | 'on_order' | 'unavailable'
  delivery_note?: string | null
  stage_code?: string | null
  suppliers?: { ref: string; company_name: string; is_house: boolean } | null
  /** شكون هبّطها (كونتوات الإدارة، 22/12/2026) */
  users?: { full_name: string } | null
}

const ARTICLE = 'id, ref, category_code, name, description, price, status, refuse_reason, created_at, supplier_id, family, name_fr, description_fr, catalog_id, supply_mode, availability, delivery_note, stage_code'

/** قطع شريكٍ كما يراها هو (كلّ الحالات) */
export async function getMyArticles(supplierId: string): Promise<MyArticle[]> {
  const { data } = await sb().from('partner_articles').select(ARTICLE).eq('supplier_id', supplierId).order('created_at', { ascending: false }).limit(1000)
  return ((data ?? []) as MyArticle[]).map((a) => ({ ...a, price: num(a.price) }))
}

/** قطعة شريكٍ بمعرّفها — مقرونةً بشركته: قطعة غيره = غير موجودة */
export async function getMyArticle(supplierId: string, id: string): Promise<MyArticle | null> {
  const { data } = await sb().from('partner_articles').select(ARTICLE).eq('id', id).eq('supplier_id', supplierId).maybeSingle()
  return data ? { ...(data as MyArticle), price: num((data as MyArticle).price) } : null
}

/** ما ينتظر قرار الفريق */
export async function getArticlesToDecide(): Promise<MyArticle[]> {
  const { data } = await sb().from('partner_articles').select(`${ARTICLE}, suppliers(ref, company_name, is_house), users!partner_articles_entered_by_fkey(full_name)`).eq('status', 'pending').order('created_at').limit(200)
  return ((data ?? []) as unknown as MyArticle[]).map((a) => ({ ...a, price: num(a.price) }))
}

// القائمة ولوحة القيادة تحسبوه في نفس الطلب: مرّة وحدة (السرعة، 25/11/2026)
export const countArticlesToDecide = cache(async (): Promise<number> => {
  const { count } = await sb().from('partner_articles').select('id', { count: 'exact', head: true }).eq('status', 'pending')
  return count ?? 0
})
