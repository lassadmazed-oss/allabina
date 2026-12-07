import 'server-only'
import { sb } from '@/lib/supabase'
import { isWorkedMission, type PartnerActivity } from '@/lib/missions'

/**
 * مهام المعماريين — القراءة. للفريق: المهمة كاملة. للمعماري: مهامو هو برك، وبلا ما يخصّ الحريف (اسم المشروع قد
 * يحمل اسم حريف، الهاتف، مبلغ العقد): المرجع، نوع المشروع، الولاية، المساحة والطوابق. «ما يدخلش لملفات مشاريع أخرى.»
 */

export type Mission = {
  id: string
  ref: string
  project_id: string
  supplier_id: string
  kind: string
  title: string
  scope: string
  wanted_by: string | null
  status: string
  offer_scope: string | null
  offer_due: string | null
  offer_fee_ht: number | null
  offer_note: string | null
  offered_at: string | null
  decided_at: string | null
  decision_note: string | null
  delivered_at: string | null
  delivery_note: string | null
  closed_at: string | null
  created_at: string
  updated_at: string
}

const COLUMNS =
  'id, ref, project_id, supplier_id, kind, title, scope, wanted_by, status, offer_scope, offer_due, offer_fee_ht, offer_note, offered_at, decided_at, decision_note, delivered_at, delivery_note, closed_at, created_at, updated_at'

/** ما يشوفو المعماري من المشروع */
export type MissionProject = { id: string; ref: string; project_type_code: string | null; governorate_code: string | null; built_area_m2: number | null; floors: number | null }
/** ما يشوفو الفريق زيادة */
export type TeamProject = MissionProject & { name: string }
export type MissionPartner = { id: string; ref: string; company_name: string; trade: string | null; status: string; phone: string | null; email: string | null }
export type MissionDocument = { id: string; title: string; mime: string; size_bytes: number; kind: string; created_at: string; mission_id: string | null }

const asMission = (r: Record<string, unknown>): Mission => ({ ...(r as Mission), offer_fee_ht: r.offer_fee_ht === null ? null : Number(r.offer_fee_ht) })

/** للفريق: كلّ المهام (الأجدد فوق)، ولّا مهام مشروع ولّا معماري */
export async function getMissions(filter: { projectId?: string; supplierId?: string } = {}): Promise<Mission[]> {
  let q = sb().from('architect_missions').select(COLUMNS).order('created_at', { ascending: false }).limit(1000)
  if (filter.projectId) q = q.eq('project_id', filter.projectId)
  if (filter.supplierId) q = q.eq('supplier_id', filter.supplierId)
  const { data } = await q
  return ((data ?? []) as Record<string, unknown>[]).map(asMission)
}

export async function getMissionByRef(ref: string): Promise<Mission | null> {
  const { data } = await sb().from('architect_missions').select(COLUMNS).eq('ref', ref).maybeSingle()
  return data ? asMission(data as Record<string, unknown>) : null
}

/** للمعماري: مهمة بمرجعها، كان متاعو هو برك */
export async function getPartnerMission(supplierId: string, ref: string): Promise<Mission | null> {
  const { data } = await sb().from('architect_missions').select(COLUMNS).eq('ref', ref).eq('supplier_id', supplierId).maybeSingle()
  return data ? asMission(data as Record<string, unknown>) : null
}

export async function getPartnerMissions(supplierId: string): Promise<Mission[]> {
  return getMissions({ supplierId })
}

/** مهام بُعثت للمعماري وما جاوبش عليها: الرقم على القائمة في فضاءو */
export async function countMissionsAwaiting(supplierId: string): Promise<number> {
  const { count } = await sb().from('architect_missions').select('id', { count: 'exact', head: true }).eq('supplier_id', supplierId).eq('status', 'sent')
  return count ?? 0
}

export async function getMissionProjects(ids: readonly string[]): Promise<Map<string, TeamProject>> {
  const unique = [...new Set(ids)]
  if (unique.length === 0) return new Map()
  const { data } = await sb().from('projects').select('id, ref, name, project_type_code, governorate_code, built_area_m2, floors').in('id', unique)
  return new Map(((data ?? []) as TeamProject[]).map((p) => [p.id, p]))
}

/** للمعماري: نفس المشروع بلا اسمو */
export const partnerView = (p: TeamProject): MissionProject => ({
  id: p.id,
  ref: p.ref,
  project_type_code: p.project_type_code,
  governorate_code: p.governorate_code,
  built_area_m2: p.built_area_m2,
  floors: p.floors,
})

export async function getMissionPartners(ids: readonly string[]): Promise<Map<string, MissionPartner>> {
  const unique = [...new Set(ids)]
  if (unique.length === 0) return new Map()
  const { data } = await sb().from('suppliers').select('id, ref, company_name, trade, status, phone, email').in('id', unique)
  return new Map(((data ?? []) as MissionPartner[]).map((s) => [s.id, s]))
}

/** المعماريين اللي ينجّمو ياخذو مهمة: معماري ولّا معماري داخلي، حسابو مقبول */
export async function getArchitects(): Promise<MissionPartner[]> {
  const { data } = await sb()
    .from('suppliers')
    .select('id, ref, company_name, trade, status, phone, email')
    .in('trade', ['architecte', 'architecteinterieur'])
    .eq('status', 'active')
    .order('company_name')
  return (data ?? []) as MissionPartner[]
}

export async function getProjectsForMissions(): Promise<{ id: string; ref: string; name: string; status: string }[]> {
  const { data } = await sb().from('projects').select('id, ref, name, status').neq('status', 'archived').order('created_at', { ascending: false }).limit(500)
  return (data ?? []) as { id: string; ref: string; name: string; status: string }[]
}

/** وثائق المشروع (للفريق: يختار منها اللي يشوفها المعماري) */
export async function getProjectDocuments(projectId: string): Promise<MissionDocument[]> {
  const { data } = await sb()
    .from('project_documents')
    .select('id, title, mime, size_bytes, kind, created_at, mission_id')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })
    .limit(300)
  return (data ?? []) as MissionDocument[]
}

export type MissionMessage = { id: string; mission_id: string; sender_kind: 'architect' | 'team'; body: string; created_at: string }

/** مراسلات المهمّة (طلب معطيات وردّ الفريق) */
export async function getMissionMessages(missionId: string): Promise<MissionMessage[]> {
  const { data } = await sb().from('mission_messages').select('id, mission_id, sender_kind, body, created_at').eq('mission_id', missionId).order('created_at')
  return (data ?? []) as MissionMessage[]
}

/** الوثائق اللي اختارها الفريق للمهمة، والخدمة اللي رفعها المعماري فيها */
export async function getMissionDocuments(missionId: string): Promise<{ shared: MissionDocument[]; delivered: MissionDocument[] }> {
  const [{ data: links }, { data: delivered }] = await Promise.all([
    sb().from('architect_mission_documents').select('project_documents(id, title, mime, size_bytes, kind, created_at, mission_id)').eq('mission_id', missionId),
    sb().from('project_documents').select('id, title, mime, size_bytes, kind, created_at, mission_id').eq('mission_id', missionId).order('created_at'),
  ])
  const shared = ((links ?? []) as unknown as { project_documents: MissionDocument | null }[]).map((l) => l.project_documents).filter((d): d is MissionDocument => !!d)
  return { shared, delivered: (delivered ?? []) as MissionDocument[] }
}

/**
 * يقدر المعماري يفتح الوثيقة هاذي؟ كان الفريق اختارها لمهمة متاعو، ولّا هو رفعها في مهمة متاعو.
 * (/api/files/project/<id>)
 */
export async function partnerMaySeeDocument(supplierId: string, documentId: string): Promise<boolean> {
  const [{ data: shared }, { data: own }] = await Promise.all([
    sb().from('architect_mission_documents').select('mission_id, architect_missions!inner(supplier_id)').eq('document_id', documentId).eq('architect_missions.supplier_id', supplierId).limit(1),
    sb().from('project_documents').select('id, architect_missions!project_documents_mission_id_fkey!inner(supplier_id)').eq('id', documentId).eq('architect_missions.supplier_id', supplierId).limit(1),
  ])
  return (shared ?? []).length > 0 || (own ?? []).length > 0
}

/**
 * «النشط جاوب على طلب سعر أو تعامل مع مهمة فعلية»: لكلّ شريك، قدّاش عرض بعث على طلبات الأسعار (المشتريات)
 * وقدّاش مهمة تقبل عرضها.
 */
export async function getPartnerActivity(supplierIds: readonly string[]): Promise<Map<string, PartnerActivity>> {
  const ids = [...new Set(supplierIds)]
  const out = new Map<string, PartnerActivity>(ids.map((id) => [id, { quotes: 0, missions: 0 }]))
  if (ids.length === 0) return out
  const [{ data: quotes }, { data: missions }] = await Promise.all([
    sb().from('supplier_quotes').select('supplier_id').in('supplier_id', ids).limit(50000),
    sb().from('architect_missions').select('supplier_id, status').in('supplier_id', ids).limit(50000),
  ])
  for (const q of (quotes ?? []) as { supplier_id: string }[]) out.get(q.supplier_id)!.quotes++
  for (const m of (missions ?? []) as { supplier_id: string; status: string }[]) if (isWorkedMission(m.status)) out.get(m.supplier_id)!.missions++
  return out
}

/** حساب المعماري (لإشعارو): المستعمل اللي يدخل بيه */
export async function partnerUserId(supplierId: string): Promise<string | null> {
  const { data } = await sb().from('suppliers').select('user_id').eq('id', supplierId).maybeSingle()
  return (data?.user_id as string | null) ?? null
}

/** إشعار للمعماري في فضاءو (داخل المنصّة برك: لا إيميل ولا SMS) */
export async function notifyPartner(supplierId: string, ref: string, event: string): Promise<void> {
  const user = await partnerUserId(supplierId)
  if (user) await sb().from('notifications').insert({ user_id: user, kind: 'partner.mission', payload: { ref, event }, link: `/fournisseur/missions/${ref}` })
}

/** إشعار للفريق اللي يكلّف المعماريين (notification_routes: staff.mission → projects.missions) */
export async function notifyTeam(ref: string, event: string): Promise<void> {
  await sb().rpc('notify_staff', { p_permission: 'projects.missions', p_kind: 'staff.mission', p_payload: { ref, event }, p_link: `/admin/missions/${ref}` })
}
