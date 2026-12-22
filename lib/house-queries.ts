import 'server-only'
import { sb } from '@/lib/supabase'

/** «اللَّبنة» متاع الإدارة (22/12/2026): كونتوات المنتوجات، وشنوّة هبّط كلّ واحد */

export type HouseAccount = { user_id: string; full_name: string; phone: string | null; status: string; entered: number; pending: number }

type Raw = { user_id: string; users: { full_name: string; phone: string | null; status: string } | null }

export async function getHouseAccounts(): Promise<HouseAccount[]> {
  const { data } = await sb().from('house_members').select('user_id, users!house_members_user_id_fkey(full_name, phone, status)').order('created_at')
  const count = async (userId: string, pending: boolean): Promise<number> => {
    let query = sb().from('partner_articles').select('id', { count: 'exact', head: true }).eq('entered_by', userId)
    query = pending ? query.eq('status', 'pending') : query.neq('status', 'archived')
    return (await query).count ?? 0
  }
  return Promise.all(
    ((data ?? []) as unknown as Raw[]).map(async (m) => ({
      user_id: m.user_id,
      full_name: m.users?.full_name ?? '—',
      phone: m.users?.phone ?? null,
      status: m.users?.status ?? 'suspended',
      entered: await count(m.user_id, false),
      pending: await count(m.user_id, true),
    }))
  )
}

/** مرجع شركة الإدارة (FRN-…): ما عندهاش صفحة شركة، رابطها يمشي لمنتوجاتها */
export async function getHouseRef(): Promise<string | null> {
  const { data, error } = await sb().from('suppliers').select('ref').eq('is_house', true).maybeSingle()
  if (error) throw new Error(`suppliers: ${error.code ?? 'read failed'}`)
  return (data as { ref: string } | null)?.ref ?? null
}
