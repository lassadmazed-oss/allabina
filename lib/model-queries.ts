import 'server-only'
import { cache } from 'react'
import { coverOf, galleryOrder } from '@/lib/models'
import { sb } from '@/lib/supabase'

export type ModelImage = { id: string; kind: string; sort: number }

export type HouseModel = {
  id: string
  ref: string
  slug: string
  title_ar: string
  title_fr: string
  summary_ar: string | null
  summary_fr: string | null
  housing_type: string
  area_m2: number
  floors: number
  bedrooms: number | null
  bathrooms: number | null
  status: string
  sort: number
  /** صاحب التصميم: معماري شريك — أو لا أحد (نموذج من اللَّبنة) */
  architect_id: string | null
  /** اسمه كما هو مسجَّل: يُعرض ولو انتهى باكه (التصميم تصميمه) */
  architect_name: string | null
  /** اسم مكتب المعماري بالفرنسية (النصوص بالفرنسية، 04/12/2026) */
  architect_name_fr: string | null
  submitted_at: string | null
  refuse_reason: string | null
  images: ModelImage[]
}

const FIELDS = 'id, ref, slug, title_ar, title_fr, summary_ar, summary_fr, housing_type, area_m2, floors, bedrooms, bathrooms, status, sort, architect_id, submitted_at, refuse_reason, suppliers(company_name, company_name_fr), house_model_images(id, kind, sort)'

type Raw = Omit<HouseModel, 'images' | 'architect_name' | 'architect_name_fr'> & { house_model_images: ModelImage[]; suppliers: { company_name: string; company_name_fr: string | null } | null }

const shape = (row: Raw): HouseModel => {
  const { house_model_images, suppliers, ...model } = row
  return { ...model, area_m2: Number(model.area_m2), architect_name: suppliers?.company_name ?? null, architect_name_fr: suppliers?.company_name_fr ?? null, images: galleryOrder(house_model_images ?? []) }
}

/** كم نموذج في الصفحات العمومية (model_settings، 30/11/2026): الصفحة الأولى (0 = الكلّ) وشريط «آخر النماذج» (0 = بلا) */
/** ideas_count: تصاور «أفكار للديكور» في الصفحة الأولى (0 = بلا شريط) — 30/11/2026 */
/** stories_count: قصص النجاح في الصفحة الأولى (0 = بلا قسم، أكثر شيء STORIES_MAX) — 03/12/2026
 *  partners_count: شعارات «شركاء اللَّبنة» في الصفحة الأولى، الحاسوب (0 = بلا قسم، أكثر شيء PARTNERS_MAX) — 03/12/2026
 *  architects_count: سطر «اختر معماريك» في الصفحة الأولى (0 = بلا سطر، أكثر شيء ARCHITECTS_MAX) — 04/12/2026
 *  architect_designs_count: «تصاميمه» في صفحة كلّ معماري (0 = الكلّ، أكثر شيء ARCHITECT_DESIGNS_MAX) — 04/12/2026 */
export type ModelSettings = { home_count: number; latest_count: number; ideas_count: number; stories_count: number; partners_count: number; architects_count: number; architect_designs_count: number }
export const MODEL_SETTINGS_DEFAULT: ModelSettings = { home_count: 0, latest_count: 10, ideas_count: 5, stories_count: 3, partners_count: 12, architects_count: 3, architect_designs_count: 0 }
export const STORIES_MAX = 12
/** نفس حدّ getBanners (40) */
export const PARTNERS_MAX = 40
/** أربعة سطور من ثلاثة في الحاسوب */
export const ARCHITECTS_MAX = 12
export const ARCHITECT_DESIGNS_MAX = 100

export const getModelSettings = cache(async (): Promise<ModelSettings> => {
  const { data } = await sb().from('model_settings').select('home_count, latest_count, ideas_count, stories_count, partners_count, architects_count, architect_designs_count').eq('id', true).maybeSingle()
  if (!data) return MODEL_SETTINGS_DEFAULT
  return { home_count: Number(data.home_count ?? 0), latest_count: Number(data.latest_count ?? 10), ideas_count: Number(data.ideas_count ?? 5), stories_count: Number(data.stories_count ?? 3), partners_count: Number(data.partners_count ?? 12), architects_count: Number(data.architects_count ?? 3), architect_designs_count: Number(data.architect_designs_count ?? 0) }
})

/** النماذج اللي تدور: الكلّ كي العدد 0، وإلّا الأحدث بالعدد */
export const firstModels = <T,>(models: readonly T[], count: number): T[] => (count > 0 ? models.slice(0, count) : [...models])

/**
 * ما يراه الزائر: المنشور فقط، **الأحدث نشراً في الأوّل** (صاحب المشروع، 29/11/2026: «خلّي الخدم ليهم التوالى
 * هما الأولين»)، ثمّ ترتيبهم ومساحتهم. الصفحة الأولى والمعرض والشريط الدوّار يمشيو بهالترتيب.
 */
export const getPublishedModels = cache(async (): Promise<HouseModel[]> => {
  const { data } = await sb()
    .from('house_models')
    .select(FIELDS)
    .eq('status', 'published')
    .order('published_at', { ascending: false, nullsFirst: false })
    .order('sort')
    .order('area_m2')
  return ((data ?? []) as unknown as Raw[]).map(shape)
})

/** نموذج منشور برمزه. غير المنشور ← null («غير موجود» للزائر). */
export const getPublishedModel = cache(async (slug: string): Promise<HouseModel | null> => {
  const { data, error } = await sb().from('house_models').select(FIELDS).eq('slug', slug).eq('status', 'published').maybeSingle()
  // قراءة فشلت ≠ نموذج موش موجود (أوديت 05/12/2026 العشية): ترمي، وما يتحفظش 404
  if (error) throw new Error(`house_models: ${error.code ?? 'read failed'}`)
  return data ? shape(data as unknown as Raw) : null
})

/** للإدارة: كلّ النماذج بحالاتها */
export async function getAllModels(): Promise<HouseModel[]> {
  const { data } = await sb().from('house_models').select(FIELDS).order('sort').order('area_m2')
  return ((data ?? []) as unknown as Raw[]).map(shape)
}

/** تصاميم معماريٍّ منشورة — في صفحته العمومية */
export async function getPublishedModelsOf(architectId: string): Promise<HouseModel[]> {
  const { data } = await sb().from('house_models').select(FIELDS).eq('status', 'published').eq('architect_id', architectId).order('sort').order('area_m2')
  return ((data ?? []) as unknown as Raw[]).map(shape)
}

/** تصاميم معماريٍّ كما يراها هو في فضائه: كلّ الحالات */
export async function getMyModels(architectId: string): Promise<HouseModel[]> {
  const { data } = await sb().from('house_models').select(FIELDS).eq('architect_id', architectId).order('created_at', { ascending: false })
  return ((data ?? []) as unknown as Raw[]).map(shape)
}

/** تصميمه هو بمعرّفه — تصميم غيره = غير موجود */
export async function getMyModel(architectId: string, id: string): Promise<HouseModel | null> {
  const { data } = await sb().from('house_models').select(FIELDS).eq('id', id).eq('architect_id', architectId).maybeSingle()
  return data ? shape(data as unknown as Raw) : null
}

/** تصاميم بعثها معماريون وتنتظر قرار الفريق */
// القائمة ولوحة القيادة تحسبوه في نفس الطلب: مرّة وحدة (السرعة، 25/11/2026)
export const countModelProposals = cache(async (): Promise<number> => {
  const { count } = await sb().from('house_models').select('id', { count: 'exact', head: true }).eq('status', 'draft').not('architect_id', 'is', null).not('submitted_at', 'is', null)
  return count ?? 0
})

export async function getModelById(id: string): Promise<HouseModel | null> {
  const { data } = await sb().from('house_models').select(FIELDS).eq('id', id).maybeSingle()
  return data ? shape(data as unknown as Raw) : null
}

/** لكلّ معماري: كم تصميماً منشوراً له، وصورة أوّلها (واجهة بطاقته إن لم يرفع صور أعمال) */
export async function getDesignCounts(architectIds: readonly string[]): Promise<Map<string, { count: number; cover: string | null }>> {
  const out = new Map<string, { count: number; cover: string | null }>()
  if (architectIds.length === 0) return out
  const { data } = await sb().from('house_models').select('architect_id, house_model_images(id, kind, sort)').eq('status', 'published').in('architect_id', [...architectIds]).order('sort').order('area_m2')
  for (const r of (data ?? []) as unknown as { architect_id: string; house_model_images: ModelImage[] }[]) {
    const seen = out.get(r.architect_id)
    const cover = coverOf(r.house_model_images ?? [])?.id ?? null
    out.set(r.architect_id, { count: (seen?.count ?? 0) + 1, cover: seen?.cover ?? cover })
  }
  return out
}
