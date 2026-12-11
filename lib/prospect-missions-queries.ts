import 'server-only'
import { addDays, missionDone, PLAN_DAYS_AHEAD, type Mission } from '@/lib/prospect-missions'
import { sb } from '@/lib/supabase'

/**
 * قراية المهام من الإدارة للعون (11/12/2026). الكتابة في lib/actions/prospect-missions.ts، القواعد في lib/prospect-missions.ts.
 */

const MISSION = 'id, prospect_id, agent_id, due_on, due_time, note, created_by, created_at, cancelled_at'
/** المهام اللي فاتت ما تعملتش تقعد ظاهرة شهر، من بعد تخرج من البرنامج (تقعد في القاعدة) */
const LATE_DAYS = 30

export type MissionCompany = { id: string; ref: string; company_name: string; phone: string | null; status: string }

export type AgentMissions = {
  missions: Mission[]
  /** سطور العون على الشركات هذوما من أوّل مهمّة: باش نعرفو شنوّة تعمل */
  touches: { prospect_id: string; created_by: string | null; created_at: string }[]
  companies: Map<string, MissionCompany>
}

/**
 * مهام عون (ما تنحّاتش) من نهار `from` (ولّا من شهر لتالي، باش اللي فاتو يبانو) لين `PLAN_DAYS_AHEAD` نهار لقدّام،
 * والسطور اللي كتبها على الشركات متاعهم، والشركات.
 */
export async function getAgentMissions(agentId: string, today: string, from?: string): Promise<AgentMissions> {
  const start = from && from < addDays(today, -LATE_DAYS) ? from : addDays(today, -LATE_DAYS)
  const { data } = await sb()
    .from('partner_prospect_missions')
    .select(MISSION)
    .eq('agent_id', agentId)
    .is('cancelled_at', null)
    .gte('due_on', start)
    .lte('due_on', addDays(today, PLAN_DAYS_AHEAD))
    .order('due_on', { ascending: true })
    .limit(300)
  const missions = (data ?? []) as Mission[]
  if (missions.length === 0) return { missions, touches: [], companies: new Map() }
  const ids = [...new Set(missions.map((m) => m.prospect_id))]
  const since = missions.reduce((min, m) => (m.created_at < min ? m.created_at : min), missions[0].created_at)
  const [{ data: touches }, { data: companies }] = await Promise.all([
    sb()
      .from('partner_prospect_contacts')
      .select('prospect_id, created_by, created_at')
      .eq('created_by', agentId)
      .in('prospect_id', ids)
      .gte('created_at', since)
      .limit(2000),
    sb().from('partner_prospects').select('id, ref, company_name, phone, status').in('id', ids).limit(ids.length),
  ])
  return {
    missions,
    touches: (touches ?? []) as AgentMissions['touches'],
    companies: new Map(((companies ?? []) as MissionCompany[]).map((c) => [c.id, c])),
  }
}

/** المهام اللي ما تعملتش متاع العون على شركة: كلمة الإدارة فوق باب الزيارة */
export async function getOpenMissionsFor(agentId: string, prospectId: string, today: string): Promise<Mission[]> {
  const [{ data }, { data: last }] = await Promise.all([
    sb()
      .from('partner_prospect_missions')
      .select(MISSION)
      .eq('agent_id', agentId)
      .eq('prospect_id', prospectId)
      .is('cancelled_at', null)
      .gte('due_on', addDays(today, -LATE_DAYS))
      .order('due_on', { ascending: true })
      .limit(5),
    sb().from('partner_prospect_contacts').select('prospect_id, created_by, created_at').eq('prospect_id', prospectId).eq('created_by', agentId).order('created_at', { ascending: false }).limit(1),
  ])
  const touches = (last ?? []) as AgentMissions['touches']
  return ((data ?? []) as Mission[]).filter((m) => !missionDone(m, touches))
}

/** شاشة المهمّة بلا بحث: آخر الشركات اللي تحرّكت عند الفريق الكلّ (موش متاع المدير برك)، بلا اللي حلّت حسابها ولّا رفضت */
export async function recentProspects(): Promise<{ id: string; ref: string; company_name: string; phone: string | null; status: string }[]> {
  const { data } = await sb()
    .from('partner_prospects')
    .select('id, ref, company_name, phone, status')
    .not('status', 'in', '(active,refused)')
    .is('supplier_id', null)
    .order('updated_at', { ascending: false })
    .limit(8)
  return (data ?? []) as { id: string; ref: string; company_name: string; phone: string | null; status: string }[]
}
