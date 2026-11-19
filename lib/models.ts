/**
 * نماذج المساكن — أمثلة توضيحية بصور 3D و2D حسب المساحة.
 *
 * النموذج ليس مخطّطاً تنفيذياً ولا عرضاً: صورة تعطي فكرة لمن يفكّر في
 * البناء. المخطّط النهائي يُرسم لكلّ مشروع بعد دراسته.
 */

export const MODEL_IMAGE_KINDS = ['exterior', 'plan3d', 'plan2d', 'interior'] as const
export type ModelImageKind = (typeof MODEL_IMAGE_KINDS)[number]
export const isModelImageKind = (v: string): v is ModelImageKind => (MODEL_IMAGE_KINDS as readonly string[]).includes(v)

export const MODEL_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/
export const MODEL_STATUSES = ['draft', 'published', 'archived'] as const

/**
 * حالة تصميمٍ بعثه معماري، كما يراها هو: مسودّة · ينتظر الفريق · منشور · مردود · مسحوب.
 * في القاعدة يبقى «مسودّة» إلى أن ينشره الفريق؛ `submitted_at` و`refuse_reason` يميّزان الباقي.
 */
export const DESIGN_STATES = ['draft', 'pending', 'published', 'refused', 'archived'] as const
export type DesignState = (typeof DESIGN_STATES)[number]

export function designState(model: { status: string; submitted_at: string | null; refuse_reason: string | null }): DesignState {
  if (model.status === 'published') return 'published'
  if (model.status === 'archived') return 'archived'
  if (model.submitted_at) return 'pending'
  return model.refuse_reason ? 'refused' : 'draft'
}

/** فئات المساحة في صفحة النماذج: أقلّ من 100 · من 100 إلى 160 · أكثر من 160 */
export const AREA_BANDS = ['small', 'medium', 'large'] as const
export type AreaBand = (typeof AREA_BANDS)[number]
export const isAreaBand = (v: string): v is AreaBand => (AREA_BANDS as readonly string[]).includes(v)

export const bandOf = (area: number): AreaBand => (area < 100 ? 'small' : area <= 160 ? 'medium' : 'large')

/** الصورة التي تمثّل النموذج في البطاقة: الواجهة، وإلّا أوّل ما وُجد */
export function coverOf<T extends { kind: string; sort: number }>(images: readonly T[]): T | null {
  const order: readonly string[] = ['exterior', 'interior', 'plan3d', 'plan2d']
  return [...images].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.sort - b.sort)[0] ?? null
}

/** ترتيب الصور في صفحة النموذج: الواجهة، المخطّط 3D، المخطّط 2D، ثمّ الداخل */
export function galleryOrder<T extends { kind: string; sort: number }>(images: readonly T[]): T[] {
  return [...images].sort((a, b) => MODEL_IMAGE_KINDS.indexOf(a.kind as ModelImageKind) - MODEL_IMAGE_KINDS.indexOf(b.kind as ModelImageKind) || a.sort - b.sort)
}
