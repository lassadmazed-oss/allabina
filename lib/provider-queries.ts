import 'server-only'
import { isProviderKind, isProviderStatus } from '@/lib/providers'
import { sb } from '@/lib/supabase'

/** «مخابر ومكاتب مراقبة» — للفريق وحده. لا صفحة عمومية تقرأ من هذا الجدول */

export type ServiceProvider = {
  id: string
  ref: string
  kind: string
  name: string
  speciality: string | null
  address: string | null
  website: string | null
  phone: string | null
  email: string | null
  source: string | null
  status: string
  note: string | null
  updated_at: string
}

export async function getServiceProviders(filter: { kind?: string; status?: string } = {}): Promise<ServiceProvider[]> {
  let query = sb().from('service_providers').select('id, ref, kind, name, speciality, address, website, phone, email, source, status, note, updated_at')
  if (filter.kind && isProviderKind(filter.kind)) query = query.eq('kind', filter.kind)
  if (filter.status && isProviderStatus(filter.status)) query = query.eq('status', filter.status)
  // المخابر أوّلاً (labo_sol بعد controle في الأبجدية)، ثمّ بترتيب الإضافة
  const { data } = await query.order('kind', { ascending: false }).order('ref').limit(500)
  return (data ?? []) as ServiceProvider[]
}

/** عدد كلّ نوع: للأزرار فوق القائمة */
export async function countServiceProvidersByKind(): Promise<Record<string, number>> {
  const { data } = await sb().from('service_providers').select('kind').limit(5000)
  const counts: Record<string, number> = {}
  for (const r of (data ?? []) as { kind: string }[]) counts[r.kind] = (counts[r.kind] ?? 0) + 1
  return counts
}
