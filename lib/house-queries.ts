import 'server-only'
import { sb } from '@/lib/supabase'

/** «اللَّبنة» متاع الإدارة (22/12/2026): كونتوات المنتوجات، وشنوّة هبّط كلّ واحد */

export type HouseAccount = { user_id: string; full_name: string; phone: string | null; status: string; entered: number; pending: number; /** عضو من الفريق: يدخل بحسابو هو */ staff: boolean }

type Raw = { user_id: string; users: { full_name: string; phone: string | null; status: string; kind: string; citizens: { phone: string } | { phone: string }[] | null } | null }

export async function getHouseAccounts(): Promise<HouseAccount[]> {
  const { data } = await sb().from('house_members').select('user_id, users!house_members_user_id_fkey(full_name, phone, status, kind, citizens!citizens_user_id_fkey(phone))').order('created_at')
  const count = async (userId: string, pending: boolean): Promise<number> => {
    let query = sb().from('partner_articles').select('id', { count: 'exact', head: true }).eq('entered_by', userId)
    query = pending ? query.eq('status', 'pending') : query.neq('status', 'archived')
    return (await query).count ?? 0
  }
  return Promise.all(
    ((data ?? []) as unknown as Raw[]).map(async (m) => ({
      user_id: m.user_id,
      full_name: m.users?.full_name ?? '—',
      // عضو جاء من حساب عادي: رقمو في ملفّو
      phone: m.users?.phone ?? [m.users?.citizens ?? []].flat()[0]?.phone ?? null,
      status: m.users?.status ?? 'suspended',
      staff: m.users?.kind === 'staff',
      entered: await count(m.user_id, false),
      pending: await count(m.user_id, true),
    }))
  )
}

/** شكون من الفريق يهبّط المنتوجات (صفحة الفريق) */
export async function getHouseMemberIds(): Promise<Set<string>> {
  const { data } = await sb().from('house_members').select('user_id')
  return new Set(((data ?? []) as { user_id: string }[]).map((m) => m.user_id))
}

/** عضو من الفريق ما عادش يهبّط المنتوجات: الباب ودور المزوّد يتنحّاو (الدور يقعد كان عندو شركتو هو) */
export async function closeTeamProducts(userId: string): Promise<boolean> {
  const { data: gone, error } = await sb().from('house_members').delete().eq('user_id', userId).select('user_id')
  if (error) return false
  if (!gone?.length) return true
  const [{ data: own, error: ownError }, { data: role }] = await Promise.all([
    sb().from('suppliers').select('id').eq('user_id', userId).maybeSingle(),
    sb().from('roles').select('id').eq('code', 'fournisseur').maybeSingle(),
  ])
  if (own || ownError || !role) return !ownError
  const { error: roleError } = await sb().from('user_roles').delete().eq('user_id', userId).eq('role_id', role.id)
  return !roleError
}

/** مرجع شركة الإدارة (FRN-…): ما عندهاش صفحة شركة، رابطها يمشي لمنتوجاتها */
export async function getHouseRef(): Promise<string | null> {
  const { data, error } = await sb().from('suppliers').select('ref').eq('is_house', true).maybeSingle()
  if (error) throw new Error(`suppliers: ${error.code ?? 'read failed'}`)
  return (data as { ref: string } | null)?.ref ?? null
}
