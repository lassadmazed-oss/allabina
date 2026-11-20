import 'server-only'
import { sb } from '@/lib/supabase'

/** «من نتّصل بهم» (البروسبكسيون) — للفريق وحده. لا صفحة عمومية تقرأ من هذا الجدول */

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

/**
 * القائمة كلّها بترتيب الإضافة: بضع مئات، فالصفحة تبوّبها وتعدّ الأبواب والحالات منها مباشرة
 * (الباب يُقرأ من المهنة، prospectGroup).
 */
export async function getProspects(): Promise<Prospect[]> {
  const { data } = await sb()
    .from('partner_prospects')
    .select('id, ref, company_name, trade, speciality, address, website, phone, market_note, source_contact, source, status, note, updated_at')
    .order('created_at')
    .order('ref')
    .limit(3000)
  return (data ?? []) as Prospect[]
}
