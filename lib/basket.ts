/**
 * باني الزائر — الاختيار بلا حساب (صاحب المشروع، 23/11/2026).
 *
 * «ندخل، ننزل عليه، نعرفو، أمّا ما نجمش نختار … كيف يختار الواحد يتحوّل في الباني نتاعو، وكيف يمشي
 * للمشروع يلقى الباني نتاعو فيه». وقاعدته من قبل: «الحساب وقت ابعثلنا».
 *
 * الزائر يختار والقطع تُحفظ في متصفّحه هو (كعكة تُقرأ في الخادم وحده)؛ حين يعمل حسابه تدخل لوحته.
 * في الكعكة معرّفات القطع وحدها: لا ثمن ولا كمّية ولا اسم — كلّ ذلك يُقرأ من الكاتالوج المنشور عند
 * كلّ عرض، فلا يقدر متصفّح أن يكتب ثمناً.
 */

/** أكثر ما يحمله الزائر: كعكة صغيرة، ولوحة تُقرأ */
export const BASKET_MAX = 40

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const SEPARATOR = '.'

/** معرّفات صالحة، بلا تكرار، بترتيب اختيارها؛ ما لا يُفهم يُهمل */
export function decodeBasket(raw: string | undefined | null): string[] {
  if (!raw || raw.length > BASKET_MAX * 37) return []
  const ids: string[] = []
  for (const part of raw.split(SEPARATOR)) {
    const id = part.trim().toLowerCase()
    if (UUID.test(id) && !ids.includes(id)) ids.push(id)
    if (ids.length === BASKET_MAX) break
  }
  return ids
}

export const encodeBasket = (ids: readonly string[]): string => ids.join(SEPARATOR)

/** يضيف قطعة. `full`: الباني مليان ولم تُضف */
export function addToBasket(ids: readonly string[], id: string): { ids: string[]; full: boolean } {
  const clean = id.trim().toLowerCase()
  if (!UUID.test(clean) || ids.includes(clean)) return { ids: [...ids], full: false }
  if (ids.length >= BASKET_MAX) return { ids: [...ids], full: true }
  return { ids: [...ids, clean], full: false }
}

export const removeFromBasket = (ids: readonly string[], id: string): string[] => ids.filter((x) => x !== id.trim().toLowerCase())
