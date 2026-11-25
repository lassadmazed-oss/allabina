import 'server-only'
import { sb } from '@/lib/supabase'
import type { ActivationInput, DuplicateCandidate } from '@/lib/prospects'

/** «من نتّصل بهم» — الـCRM متاع الشركاء، للفريق وحده. لا صفحة عمومية تقرأ من هذا الجدول */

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
  // بطاقة الشريك (25/11/2026)
  contact_name: string | null
  contact_role: string | null
  email: string | null
  governorate_code: string | null
  coverage: string[]
  owner_id: string | null
  last_contact_at: string | null
  next_step: string | null
  next_step_on: string | null
  postponed_until: string | null
  refusal_reason: string | null
  supplier_id: string | null
  stage_changed_at: string
  created_at: string
}

const COLUMNS =
  'id, ref, company_name, trade, speciality, address, website, phone, market_note, source_contact, source, status, note, updated_at, contact_name, contact_role, email, governorate_code, coverage, owner_id, last_contact_at, next_step, next_step_on, postponed_until, refusal_reason, supplier_id, stage_changed_at, created_at'

/**
 * القائمة كلّها بترتيب الإضافة: بضع مئات (الهدف ألفين جهة مؤهّلة)، فالصفحة تبوّبها وتعدّ الأبواب والمراحل منها
 * مباشرة (الباب يُقرأ من المهنة، prospectGroup).
 */
export async function getProspects(): Promise<Prospect[]> {
  const { data } = await sb().from('partner_prospects').select(COLUMNS).order('created_at').order('ref').limit(5000)
  return ((data ?? []) as Prospect[]).map((p) => ({ ...p, coverage: p.coverage ?? [] }))
}

export async function getProspectByRef(ref: string): Promise<Prospect | null> {
  const { data } = await sb().from('partner_prospects').select(COLUMNS).eq('ref', ref).maybeSingle()
  return data ? { ...(data as Prospect), coverage: (data as Prospect).coverage ?? [] } : null
}

export type ProspectContact = {
  id: string
  kind: string
  outcome: string | null
  stage_from: string | null
  stage_to: string | null
  note: string | null
  created_at: string
  author: string | null
}

/** سجلّ الاتصال متاع جهة، الأجدد فوق */
export async function getProspectContacts(prospectId: string): Promise<ProspectContact[]> {
  const { data } = await sb()
    .from('partner_prospect_contacts')
    .select('id, kind, outcome, stage_from, stage_to, note, created_at, users!partner_prospect_contacts_created_by_fkey(full_name)')
    .eq('prospect_id', prospectId)
    .order('created_at', { ascending: false })
    .limit(200)
  type Row = Omit<ProspectContact, 'author'> & { users: { full_name: string } | null }
  return ((data ?? []) as unknown as Row[]).map(({ users, ...r }) => ({ ...r, author: users?.full_name ?? null }))
}

/** شكون ينجّم يكون «المسؤول» على جهة: موظّف مفعَّل عندو متابعة الشركاء (بدورو ولّا بعلامة زيدتلو) */
export async function getProspectOwners(): Promise<{ id: string; full_name: string }[]> {
  const { data: allowed } = await sb().from('user_effective_permissions').select('user_id').eq('permission_code', 'suppliers.followup')
  const ids = [...new Set((allowed ?? []).map((r) => r.user_id as string))]
  if (ids.length === 0) return []
  const { data } = await sb().from('users').select('id, full_name').eq('kind', 'staff').eq('status', 'active').in('id', ids).order('full_name')
  return (data ?? []) as { id: string; full_name: string }[]
}

/** باش نقارنو جهة جديدة بكلّ اللي عندنا: الجهات والشركاء المسجّلين */
export async function getDuplicateCandidates(): Promise<DuplicateCandidate[]> {
  const [{ data: prospects }, { data: partners }] = await Promise.all([
    sb().from('partner_prospects').select('id, ref, company_name, phone, email').limit(5000),
    sb().from('suppliers').select('id, ref, company_name, phone, email').limit(5000),
  ])
  type Row = { id: string; ref: string; company_name: string; phone: string | null; email: string | null }
  return [
    ...((prospects ?? []) as Row[]).map((r) => ({ id: r.id, ref: r.ref, name: r.company_name, phone: r.phone, email: r.email, kind: 'prospect' as const })),
    ...((partners ?? []) as Row[]).map((r) => ({ id: r.id, ref: r.ref, name: r.company_name, phone: r.phone, email: r.email, kind: 'partner' as const })),
  ]
}

export type LinkedPartner = ActivationInput & { id: string; ref: string; company_name: string }

/** حساب الشريك المربوط بجهة، بكلّ ما يلزم لشروط التفعيل (activationOf) */
export async function getLinkedPartner(supplierId: string): Promise<LinkedPartner | null> {
  const [{ data: s }, { count }] = await Promise.all([
    sb()
      .from('suppliers')
      .select('id, ref, company_name, trade, status, email_confirmed_at, coordinates_verified_at, presentation, governorate_code, phone, specialties, zones, mission_types, availability')
      .eq('id', supplierId)
      .maybeSingle(),
    sb().from('partner_articles').select('id', { count: 'exact', head: true }).eq('supplier_id', supplierId).eq('status', 'published'),
  ])
  if (!s) return null
  const row = s as Omit<LinkedPartner, 'published_products'>
  return {
    ...row,
    specialties: row.specialties ?? [],
    zones: row.zones ?? [],
    mission_types: row.mission_types ?? [],
    published_products: count ?? 0,
  }
}

/** حساب شريك بمرجعه (FRN-0012): باش الفريق يربط جهة بالحساب اللي سجّل بيه */
export async function findPartnerByRef(ref: string): Promise<{ id: string; ref: string; company_name: string } | null> {
  const { data } = await sb().from('suppliers').select('id, ref, company_name').eq('ref', ref.trim().toUpperCase()).maybeSingle()
  return (data as { id: string; ref: string; company_name: string } | null) ?? null
}

/**
 * أرقام الأسبوع (من الاثنين): قدّاش اتصال تسجّل، قدّاش جهة دخلت لكلّ مرحلة، وقدّاش تفعّلت.
 * «من الجمعة الأولى، التقرير اللي يهمّك هو: قدّاش اتصلنا، قدّاش فعّلنا، وين وقفوا الباقي».
 */
export async function getWeekActivity(since: string): Promise<{ contacts: number; reached: number; entered: Record<string, number> }> {
  const { data } = await sb()
    .from('partner_prospect_contacts')
    .select('kind, outcome, stage_to')
    .gte('created_at', `${since}T00:00:00+01:00`)
    .limit(20000)
  const rows = (data ?? []) as { kind: string; outcome: string | null; stage_to: string | null }[]
  const entered: Record<string, number> = {}
  for (const r of rows) if (r.kind === 'stage' && r.stage_to) entered[r.stage_to] = (entered[r.stage_to] ?? 0) + 1
  const contacts = rows.filter((r) => r.kind !== 'stage')
  return { contacts: contacts.length, reached: contacts.filter((r) => r.outcome === 'reached').length, entered }
}

