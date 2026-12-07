/**
 * معطيات صفحة النماذج (modeles.html) كيما يحتاجها المتصفّح: قصيرة (الحروف الأولى كيما MODELS في modeles.js)، باش معطيات
 * الصفحة تقعد خفيفة — تصاور النافذة ما تتكتبش في الصفحة، تتبنى من المعرّفات كي تتحلّ.
 */

/** صورة: [المعرّف، النوع] — 0 الواجهة، 1 البلان 3D، 2 البلان 2D، 3 من الداخل (ترتيب galleryOrder) */
export type DsImg = [string, number]
/** مرحلة: الرمز، من (أرخص جهة)، إلى (أغلى جهة) — نفس حساب صفحة النموذج */
export type DsCost = [string, number, number]
export type DsModel = {
  id: string
  s: string
  t: string
  d: string | null
  m2: number
  ty: string
  fl: number
  bd: number | null
  bt: number | null
  /** المصمّم كيما يتكتب (ولّا «المعماري X») */
  by: string
  /** «مثال»: نموذج بلا معماري، ولّا معماري مثال */
  ex: boolean
  /** المعماري الظاهر في الدليل (partnerSlug)، ولّا '' */
  a: string
  g: DsImg[]
  c: DsCost[]
}
export type DsArch = { s: string; n: string; ex: boolean; does: string; cover: string; logo: string | null }

/** نوع الصورة بالرقم (modeles.js: img = [الواجهة، البلان 3D، البلان 2D، الداخل]) */
export const KIND_INDEX: Record<string, number> = { exterior: 0, plan3d: 1, plan2d: 2, interior: 3 }

/** صورة البطاقة: الواجهة، وإلّا الداخل، وإلّا البلان (كيما coverOf في lib/models.ts) */
export const dsCover = (m: Pick<DsModel, 'g'>): string => (m.g.find((x) => x[1] === 0) ?? m.g.find((x) => x[1] === 3) ?? m.g.find((x) => x[1] === 1) ?? m.g[0])?.[0] ?? ''
