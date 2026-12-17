import type { HasibaAmounts } from '@/lib/hasiba'
import { STAGE_PARTS, type Part, type Stage } from '@/lib/simulator'

/**
 * «الحاسبة الذكية» مرحلة بمرحلة: نفس الحساب في المحاكي (lib/simulator-data.ts، hasibaRun) وفي قسم «احسب دارك» في الصفحة
 * الأولى (Saif 17/12/2026: «فالوريزيو… الحاسبة»). بلا قاعدة ولا خادم: يخدم في المتصفّح زادة. الحساب بالملّيم.
 */
export type StageRange = { stage: Stage; total: number; low: number; high: number; perM2: number }

/** كلّ قسم بالملّيم: الهيكل (p1)، الثانوية (p2)، التشطيب (p3) */
export const hasibaParts = (a: HasibaAmounts): Record<Part, number> => ({
  gros_oeuvre: Math.round(a.p1 * 1000),
  second_oeuvre: Math.round(a.p2 * 1000),
  finitions: Math.round(a.p3 * 1000),
})

/** مرحلة: مجموع أقسامها، ± `rangePercent` %، وسوم المتر */
export function hasibaRange(parts: Record<Part, number>, stage: Stage, rangePercent: number, area: number): StageRange {
  const total = STAGE_PARTS[stage].reduce((sum, part) => sum + parts[part], 0)
  const margin = Math.round((total * Math.round(rangePercent * 100)) / 10000)
  const areaC = Math.round(area * 100)
  return { stage, total: total / 1000, low: (total - margin) / 1000, high: (total + margin) / 1000, perM2: areaC > 0 ? Math.round((total * 100) / areaC) / 1000 : 0 }
}
