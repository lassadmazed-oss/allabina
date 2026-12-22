import { versionTotals } from '@/lib/calc'
import { offerSections } from '@/lib/client-space-calc'
import type { LoadedVersion } from '@/lib/estimates'
import { faciliteSnapshot, facilitePlan, type FaciliteSnapshot } from '@/lib/facilite'
import { SCOPE_PARTS } from '@/lib/price-status'

/**
 * «ديفي في زوز أسوام» (سيف، 22/12/2026): الديفي بيدو، بالسوم العادي وبالتقسيط. الأشغال الكبرى والثانوية متاع الديفي هذا
 * هي اللي تتقسّط؛ `rest` = الباقي (التشطيبات والخارج) بالخلاص العادي،
 * بالدينار الصحيح هو زادا (ديفي بلا تشطيبات = 0، بلا ملّيمات التقريب). النسبة هي اللي تحسبت نهار المطلب: تبديل الإدارة
 * بعدها ما يبدّلش ديفي عند الحريف.
 */
export type FaciliteQuote = { plan: FaciliteSnapshot; rest: number }

export function faciliteQuote(
  loaded: Pick<LoadedVersion, 'items' | 'lots' | 'version'>,
  chosen: { down: number; months: number; yearlyRate: number } | null,
): FaciliteQuote | null {
  if (!chosen) return null
  const totals = versionTotals(loaded.items, loaded.version)
  const partOf = new Map(loaded.lots.map((l) => [l.id, l.stage_part]))
  const rows = Object.entries(totals.saleByLot).map(([lot, parts]) => ({ part: partOf.get(lot) ?? 'gros_oeuvre', amount: Number(parts.total ?? 0) }))
  // نفس تقسيم «أقسام الديفي» عند الحريف: يجمع بالضبط مجموع الديفي بالأداء
  const sections = offerSections(rows, SCOPE_PARTS, totals.ttc)
  const inPlan = (part: string) => part === 'gros_oeuvre' || part === 'second_oeuvre'
  const sum = (on: boolean) => sections.filter((s) => inPlan(s.part) === on).reduce((n, s) => n + s.amount, 0)
  const cash = Math.round(sum(true))
  const plan = facilitePlan(cash, chosen, chosen.yearlyRate)
  return plan ? { plan: faciliteSnapshot(plan, loaded.version.vat_rate), rest: Math.round(sum(false)) } : null
}
