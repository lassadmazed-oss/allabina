/**
 * «ابدأ مشروعك» يكمّل من وين وقف، موش من الصفر (V4، 07/12/2026، أمر صاحب المشروع «المسار المسكّر»).
 *
 * المسار: 1 مشروعك ← 2 المعطيات ← 3 التقدير ← 4 التشطيبات (الكاتالوج، «زيد لمشروعي») ← 5 ابعثلنا. اللي بدا وعندو
 * حاجة محفوظة يرجع للخطوة الجاية اللي ما كمّلهاش:
 *   · حريف عندو لوحة قيد التحضير بدارو المؤكّدة ← 5 «ابعثلنا» بلوحتو (اختياراتو معاها). محلّ، ولّا لوحة بقطع ودار
 *     مقترحة ← «مشروعي» في فضاءو (يكتب دارو ولّا يبعث من غادي). حسب دارو زائر وما عندوش لوحة بعد ← «مشروعي» زادة
 *     (تقرا ما حملو، lib/journey-carry.ts).
 *   · زائر عندو دار محسوبة ولّا قطع في سلّتو ← «مشروعك» (/projet): الدار، المجموع، القطع، والزرّ الوحيد «ابعثلنا».
 *   · غيرهم (ولّا لوحة فارغة بلا دار): البداية العادية.
 * دالّة صافية: الصفحة (app/[locale]/commencer/suite) تقرا الجلسة والكعكات وتعطيها هنا.
 */

/** «مشروع جديد»: البداية العادية حتّى لمن عندو مشروع (الروابط «مشروع آخر»، «احسب دارك») */
export const NEW_PROJECT_QUERY = 'nouveau=1'

export type ResumeInput =
  | { who: 'citizen'; draft: { work_kind: 'construction' | 'amenagement'; details_confirmed: boolean; picks: number } | null; carried: boolean }
  | { who: 'visitor'; carried: boolean; picks: number }
  | { who: 'other' }

export function resumeTarget(locale: string, s: ResumeInput): string | null {
  if (s.who === 'citizen') {
    const draft = s.draft
    if (draft && draft.work_kind === 'construction' && draft.details_confirmed) return `/${locale}/citoyen/demandes/nouvelle?travaux=construction&projet=1`
    if ((draft && (draft.details_confirmed || draft.picks > 0)) || s.carried) return `/${locale}/citoyen/projet`
    return null
  }
  if (s.who === 'visitor') return s.carried || s.picks > 0 ? `/${locale}/projet` : null
  return null
}
