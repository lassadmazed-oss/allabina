import { wantedStartMonths } from '@/lib/wanted-start'

/**
 * «وقتاش تحبّ تبدا؟» في معالج «ديفي على البلان» (PlanWizard) ← `wanted_start=YYYY-MM` في رابط «ابعثلنا» (الحلقة المسكّرة،
 * 08/12/2026، lib/wanted-start.ts): «في أقرب وقت» = هذا الشهر، «خلال 3 شهور» = بعد 3، «خلال 6 شهور» = بعد 6.
 * «مازلت نخمّم» (later) ولّا جواب آخر = بلا تاريخ («ما نعرفش توّا»).
 */
export const PLAN_START_MONTHS: Readonly<Record<string, number>> = { now: 0, m3: 3, m6: 6 }

export function planWantedStart(start: string, now: Date = new Date()): string | null {
  const ahead = PLAN_START_MONTHS[start]
  return ahead === undefined ? null : (wantedStartMonths(now)[ahead] ?? null)
}
