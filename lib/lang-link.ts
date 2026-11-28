/**
 * اللغة الأخرى بنفس الاختيارات (التقرير الخارجي، 28/11/2026: «بعد نتيجة الدار، زر Français رجّعني إلى بداية Commencer
 * من غير النتيجة والاختيارات»). الاختيارات (النوع، المساحة، الطوابق، الطريقة، المرحلة، الميزانية…) في عنوان الصفحة
 * بعد «?»: تتعدّى كيما هي للّغة الأخرى. وكلّ قيمة هي صفحة من الموقع (مثلاً next=/ar/citoyen/…) تتبدّل لغتها هي زادة.
 * دالّة صافية.
 */
export function carryQuery(search: string, other: 'ar' | 'fr'): string {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  const out = new URLSearchParams()
  for (const [key, value] of params) out.append(key, /^\/(ar|fr)(\/|$|\?|#)/.test(value) ? value.replace(/^\/(ar|fr)/, `/${other}`) : value)
  const text = out.toString()
  return text ? `?${text}` : ''
}
