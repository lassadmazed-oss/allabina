/**
 * الديفي التقديري (29/11/2026، صاحب المشروع: «دوفي استيماتيف … بالليزارتيكل نتاع البوردورو كاملة»؛ النسب من الدار
 * المرجع 120 م²). نسبة البند: للمتر المربّع المبني (per_m2) ولّا كمّية ثابتة للمشروع (fixed). دالّات صافية.
 */

export type Ratio = { per_m2: number | null; fixed: number | null }

/** الكمّية التقديرية: الثابتة كيما هي؛ وإلّا النسبة × المساحة (الوحدة بالعدد ← عدد صحيح، واحد على الأقلّ) */
export function ratioQuantity(ratio: Ratio, unit: string, area: number): number | null {
  if (ratio.fixed !== null) return ratio.fixed
  if (ratio.per_m2 === null || !(area > 0)) return null
  const q = ratio.per_m2 * area
  if (unit === 'u') return Math.max(1, Math.round(q))
  return Math.round(q * 100) / 100
}

/** «تقدير: 0,395 للمتر × 150 م²» — كيفاش تحسبت الكمّية (تبان في «…» متاع السطر) */
export function ratioDetail(ratio: Ratio, area: number, words: { fixed: string; perM2: string; times: string; m2: string }): string {
  if (ratio.fixed !== null) return words.fixed
  const r = String(Math.round((ratio.per_m2 ?? 0) * 1000) / 1000).replace('.', ',')
  const a = String(Math.round(area * 100) / 100).replace('.', ',')
  return `${words.perM2} ${r} ${words.times} ${a} ${words.m2}`
}

/** الخانة في شاشة النسب: فارغة ← null، رقم موجب، وإلّا 'bad' */
export function parseRatio(raw: string): number | null | 'bad' {
  const v = raw.trim().replace(/\s/g, '').replace(',', '.')
  if (!v) return null
  if (!/^\d+(\.\d+)?$/.test(v)) return 'bad'
  const n = Number(v)
  return Number.isFinite(n) && n <= 100_000 ? n : 'bad'
}
