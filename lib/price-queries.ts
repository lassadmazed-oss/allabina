import 'server-only'
import { libraryPrices, type PricedLine } from '@/lib/price-status'
import { sb } from '@/lib/supabase'
import type { WorkItemSupply } from '@/lib/work-items'

type LibraryRow = WorkItemSupply & { id: string; labor_min: number | null; labor_max: number | null; labor_rate: number | null; supply_provisional: boolean }

/**
 * «حدّث الأسوام» (26/11/2026): أسوام مكتبة البنود اليوم لسطور الإصدار المربوطة ببند (سطر ← سوم
 * وحالة). نفس الحساب للشاشة اللي تورّي الفروقات وللحفظ.
 */
export async function freshLibraryPrices(versionId: string): Promise<Map<string, PricedLine>> {
  const { data: lines } = await sb().from('estimate_items').select('id, work_item_id').eq('version_id', versionId).not('work_item_id', 'is', null)
  const rows = (lines ?? []) as { id: string; work_item_id: string }[]
  const ids = [...new Set(rows.map((l) => l.work_item_id))]
  if (ids.length === 0) return new Map()
  const { data } = await sb().from('work_items').select('id, labor_min, labor_max, labor_rate, supply_min, supply_max, supply_rate, supply_provisional').in('id', ids)
  const byItem = new Map(((data ?? []) as LibraryRow[]).map((w) => [w.id, libraryPrices(w)]))
  const out = new Map<string, PricedLine>()
  for (const l of rows) {
    const fresh = byItem.get(l.work_item_id)
    if (fresh) out.set(l.id, fresh)
  }
  return out
}
