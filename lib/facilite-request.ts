import 'server-only'
import { readFaciliteSnapshot, type FaciliteSnapshot } from '@/lib/facilite'
import { sb } from '@/lib/supabase'

/** التقسيط اللي اختارو الحريف كي بعث مطلبو (المحفوظ مع التقدير)؛ null كي اختار العادي. لمشروع: آخر مطلب فيه تقسيط */
export async function chosenFacilite(by: { request: string } | { project: string }): Promise<FaciliteSnapshot | null> {
  const query = sb().from('housing_requests').select('housing_simulations(result)').is('deleted_at', null).order('created_at', { ascending: false }).limit(10)
  const { data } = await ('request' in by ? query.eq('id', by.request) : query.eq('project_id', by.project))
  for (const row of (data ?? []) as unknown as { housing_simulations: { result: { facilite?: unknown } | null } | null }[]) {
    const hit = readFaciliteSnapshot(row.housing_simulations?.result?.facilite)
    if (hit) return hit
  }
  return null
}
