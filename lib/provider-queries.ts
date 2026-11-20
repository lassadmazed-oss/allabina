import 'server-only'
import { PROVIDER_KINDS, isProviderKind, isProviderStatus } from '@/lib/providers'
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
  /** أرقام كما جاءت في المصدر — غير مؤكَّدة؛ الهاتف المؤكَّد في `phone` */
  source_contact: string | null
  source: string | null
  status: string
  note: string | null
  updated_at: string
}

export async function getServiceProviders(filter: { kind?: string; status?: string } = {}): Promise<ServiceProvider[]> {
  let query = sb().from('service_providers').select('id, ref, kind, name, speciality, address, website, phone, email, source_contact, source, status, note, updated_at')
  if (filter.kind && isProviderKind(filter.kind)) query = query.eq('kind', filter.kind)
  if (filter.status && isProviderStatus(filter.status)) query = query.eq('status', filter.status)
  const { data } = await query.order('ref').limit(1000)
  // بترتيب الأنواع (المخابر، المراقبة، الدراسات، الطوبوغرافيا)، ثمّ بترتيب الإضافة
  const rank = (k: string) => {
    const i = (PROVIDER_KINDS as readonly string[]).indexOf(k)
    return i < 0 ? PROVIDER_KINDS.length : i
  }
  return ((data ?? []) as ServiceProvider[]).sort((a, b) => rank(a.kind) - rank(b.kind))
}

/** عدد كلّ نوع: للأزرار فوق القائمة */
export async function countServiceProvidersByKind(): Promise<Record<string, number>> {
  const { data } = await sb().from('service_providers').select('kind').limit(5000)
  const counts: Record<string, number> = {}
  for (const r of (data ?? []) as { kind: string }[]) counts[r.kind] = (counts[r.kind] ?? 0) + 1
  return counts
}
