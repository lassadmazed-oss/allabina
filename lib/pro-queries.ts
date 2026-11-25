import 'server-only'
import { cache } from 'react'
import { isProStatus } from '@/lib/pros'
import { sb } from '@/lib/supabase'

/** طلبات المهنيين — للفريق وحده. لا صفحة عمومية تقرأ من هذا الجدول */

export type ProApplication = {
  id: string
  ref: string
  full_name: string
  phone: string
  email: string | null
  governorate_code: string | null
  craft: string
  craft_other: string | null
  experience_years: number | null
  about: string
  has_cv: boolean
  status: string
  note: string | null
  created_at: string
}

export async function getProApplications(filter: { status?: string } = {}): Promise<ProApplication[]> {
  let query = sb().from('pro_applications').select('id, ref, full_name, phone, email, governorate_code, craft, craft_other, experience_years, about, cv_path, status, note, created_at')
  if (filter.status && isProStatus(filter.status)) query = query.eq('status', filter.status)
  const { data } = await query.order('created_at', { ascending: false }).limit(300)
  type Row = Omit<ProApplication, 'has_cv'> & { cv_path: string | null }
  return ((data ?? []) as Row[]).map(({ cv_path, ...r }) => ({ ...r, has_cv: !!cv_path }))
}

/** الجديدة التي لم تُدرَس بعد: الرقم على القائمة */
// القائمة ولوحة القيادة تحسبوه في نفس الطلب: مرّة وحدة (السرعة، 25/11/2026)
export const countNewProApplications = cache(async (): Promise<number> => {
  const { count } = await sb().from('pro_applications').select('id', { count: 'exact', head: true }).eq('status', 'new')
  return count ?? 0
})
