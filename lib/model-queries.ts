import 'server-only'
import { cache } from 'react'
import { galleryOrder } from '@/lib/models'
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
  images: ModelImage[]
}

const FIELDS = 'id, ref, slug, title_ar, title_fr, summary_ar, summary_fr, housing_type, area_m2, floors, bedrooms, bathrooms, status, sort, house_model_images(id, kind, sort)'

type Raw = Omit<HouseModel, 'images'> & { house_model_images: ModelImage[] }

const shape = (row: Raw): HouseModel => {
  const { house_model_images, ...model } = row
  return { ...model, area_m2: Number(model.area_m2), images: galleryOrder(house_model_images ?? []) }
}

/** ما يراه الزائر: المنشور فقط، من الأصغر إلى الأكبر */
export const getPublishedModels = cache(async (): Promise<HouseModel[]> => {
  const { data } = await sb().from('house_models').select(FIELDS).eq('status', 'published').order('sort').order('area_m2')
  return ((data ?? []) as unknown as Raw[]).map(shape)
})

/** نموذج منشور برمزه. غير المنشور ← null («غير موجود» للزائر). */
export const getPublishedModel = cache(async (slug: string): Promise<HouseModel | null> => {
  const { data } = await sb().from('house_models').select(FIELDS).eq('slug', slug).eq('status', 'published').maybeSingle()
  return data ? shape(data as unknown as Raw) : null
})

/** للإدارة: كلّ النماذج بحالاتها */
export async function getAllModels(): Promise<HouseModel[]> {
  const { data } = await sb().from('house_models').select(FIELDS).order('sort').order('area_m2')
  return ((data ?? []) as unknown as Raw[]).map(shape)
}

export async function getModelById(id: string): Promise<HouseModel | null> {
  const { data } = await sb().from('house_models').select(FIELDS).eq('id', id).maybeSingle()
  return data ? shape(data as unknown as Raw) : null
}
