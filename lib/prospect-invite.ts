import 'server-only'
import { audit } from '@/lib/audit'
import { getProspectByInvite } from '@/lib/prospect-queries'
import { stageAfterSignup } from '@/lib/prospects'
import { sb } from '@/lib/supabase'

/**
 * التسجيل من رابط الدعوة (الـCRM، الدفعة الثانية، 25/11/2026): ينادي عليها تسجيل الشريك (lib/actions/auth.ts) بعد ما
 * يتخلق الحساب. البطاقة تتربط بالحساب الجديد وتولّي «بيانات قيد المراجعة». ما تخدمش كي البطاقة مربوطة قبل ولّا
 * مرفوضة، وما تكسّرش التسجيل كي تفشل.
 *
 * موش عملية سيرفر (موش في ملفّ 'use server'): ما ينادي عليها حدّ من المتصفّح، يلزم حساب تخلق توّا.
 */
export async function linkInvitedSignup(token: string, supplier: { id: string; ref: string }): Promise<void> {
  const prospect = await getProspectByInvite(token)
  if (!prospect) return
  const moved = stageAfterSignup(prospect.status)
  const now = new Date().toISOString()
  const { data: linked, error } = await sb()
    .from('partner_prospects')
    .update({ supplier_id: supplier.id, ...(moved ? { status: moved, stage_changed_at: now, postponed_until: null } : {}) })
    .eq('id', prospect.id)
    .is('supplier_id', null)
    .select('id')
    .maybeSingle()
  if (error || !linked) return
  // ما فمّاش موظّف وراها: السطر بلا كاتب، والملاحظة فيها مرجع الحساب
  if (moved) await sb().from('partner_prospect_contacts').insert({ prospect_id: prospect.id, kind: 'stage', stage_from: prospect.status, stage_to: moved, note: supplier.ref, created_by: null })
  await audit(null, 'prospect.signup', 'partner_prospect', prospect.id, { after: { ref: prospect.ref, partner: supplier.ref, status: moved ?? prospect.status } })
}
