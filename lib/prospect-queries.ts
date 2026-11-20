import 'server-only'
import { isProspectStatus } from '@/lib/prospects'
import { sb } from '@/lib/supabase'

/** «شركات نتّصلو بيها» — للفريق وحده. لا صفحة عمومية تقرأ من هذا الجدول */

export type Prospect = {
  id: string
  ref: string
  company_name: string
  trade: string | null
  speciality: string | null
  address: string | null
  website: string | null
  phone: string | null
  market_note: string | null
  /** أرقام وعناوين كما جاءت في المصدر — غير مؤكَّدة؛ الهاتف المؤكَّد في `phone` */
  source_contact: string | null
  source: string | null
  status: string
  note: string | null
  updated_at: string
}

export async function getProspects(filter: { status?: string } = {}): Promise<Prospect[]> {
  let query = sb().from('partner_prospects').select('id, ref, company_name, trade, speciality, address, website, phone, market_note, source_contact, source, status, note, updated_at')
  if (filter.status && isProspectStatus(filter.status)) query = query.eq('status', filter.status)
  const { data } = await query.order('created_at').order('ref').limit(500)
  return (data ?? []) as Prospect[]
}

/** عدد الشركات في كلّ حالة: للأزرار فوق القائمة */
export async function countProspectsByStatus(): Promise<Record<string, number>> {
  const { data } = await sb().from('partner_prospects').select('status').limit(5000)
  const counts: Record<string, number> = {}
  for (const r of (data ?? []) as { status: string }[]) counts[r.status] = (counts[r.status] ?? 0) + 1
  return counts
}
