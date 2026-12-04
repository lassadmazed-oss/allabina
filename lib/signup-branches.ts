import 'server-only'
import type { BranchDraft } from '@/lib/branch-drafts'
import { tradeHasBranches } from '@/lib/partners'
import { sb } from '@/lib/supabase'

/**
 * فروع التسجيل تتكتب في «فروعك» مع الشركة الجديدة (04/12/2026). المعماري ما عندوش فروع، فتتنحّى.
 * ولاية موش موجودة تولّي فارغة. ما دخلوش؟ الشركة تقعد، ويزيدهم الشريك من «فروعك».
 */
export async function saveSignupBranches(supplierId: string, trade: string, drafts: readonly BranchDraft[]): Promise<void> {
  if (!tradeHasBranches(trade) || drafts.length === 0) return
  const { data: governorates } = await sb().from('governorates').select('code')
  const codes = new Set((governorates ?? []).map((g) => g.code as string))
  const rows = drafts.map((d, i) => ({
    supplier_id: supplierId,
    label: d.label,
    address: d.address || null,
    governorate_code: codes.has(d.governorate) ? d.governorate : null,
    sort: i,
  }))
  const { error } = await sb().from('partner_branches').insert(rows)
  if (error) console.error('signup branches', error.message)
}
