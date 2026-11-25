/**
 * «اعمل مشروع من المطلب» (26/11/2026) — سيف بعد مطلب DEM-00005: «جيت نلوج على وين الدفي، ما فهمت شيء».
 * الديفي يتعمل ديما داخل مشروع، والمطلب ما كانش يولّي مشروع كان من «حوّل الاختيارات إلى ديفي».
 * دوال صافية: نوع المشروع من نوع الأشغال، وعنوان البلان كي يجي باسم ملفّ مولَّد.
 */

/** نوع الأشغال في المطلب (والسكن في البناء) ← نوع المشروع (القائمتان مختلفتان) */
export function projectTypeOf(workKind: string | null, housingType: string | null): string {
  switch (workKind) {
    case 'cloture':
      return 'cloture'
    case 'amenagement':
      return 'amenagement'
    case 'immeuble':
      return 'immeuble'
    case 'extension':
      return 'extension'
    case 'existant':
      return 'renovation'
    case 'usine':
      return 'autre'
    default:
      return housingType === 'maison' || housingType === 'villa' || housingType === 'duplex' ? housingType : 'autre'
  }
}

const GENERATED = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** بلان باسم ملفّ مولَّد (من التليفون) ← «بلان الحريف — DEM-00005»؛ وإلّا اسمه كما هو */
export function planTitle(title: string, fallback: string): string {
  const clean = title.trim()
  return !clean || GENERATED.test(clean) ? fallback : clean.slice(0, 120)
}

/** الطريق من المطلب للديفي: أين وصل (للبطاقة في صفحة المطلب) */
export type RequestPath = {
  project: { id: string; ref: string; name: string } | null
  metres: { total: number; validated: number }
  estimate: { id: string; ref: string; status: string } | null
  offers: number
}

/** الخطوة الحالية: أوّل خطوة ما كملتش (1 مشروع · 2 ميتري · 3 ديفي · 4 عرض · 5 الكلّ كمل) */
export function currentStep(path: RequestPath): 1 | 2 | 3 | 4 | 5 {
  if (!path.project) return 1
  if (path.metres.validated === 0 && !path.estimate) return 2
  if (!path.estimate || path.estimate.status !== 'validated') return 3
  if (path.offers === 0) return 4
  return 5
}
