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
  // الدعوة (الدفعة الثانية، 25/11/2026)
  invite_token: string | null
  invited_at: string | null
  // الإحالة (الدفعة الرابعة، 25/11/2026): الشريك اللي عرّفنا بيها
  referred_by: string | null
}

const COLUMNS =
  'id, ref, company_name, trade, speciality, address, website, phone, market_note, source_contact, source, status, note, updated_at, contact_name, contact_role, email, governorate_code, coverage, owner_id, last_contact_at, next_step, next_step_on, postponed_until, refusal_reason, supplier_id, stage_changed_at, created_at, invite_token, invited_at, referred_by'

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

/**
 * The CRM card of an account, in one read (speed, 11/12/2026): before, the partner file read the card's ref by
 * supplier_id, then the card by that ref. A card has at most one account (unique index partner_prospects_supplier_idx),
 * so this is the same row.
 */
export async function getProspectBySupplier(supplierId: string): Promise<Prospect | null> {
  const { data } = await sb().from('partner_prospects').select(COLUMNS).eq('supplier_id', supplierId).limit(1).maybeSingle()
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

/**
 * شكون ينجّم يكون «المسؤول» على جهة: موظّف مفعَّل عندو متابعة الشركاء (بدورو ولّا بعلامة زيدتلو)، ولّا عون تجاري:
 * دور «عون تجاري» ولّا مهمّة «عرض الشركات» (لوحة «Prospection»، 10/12/2026: «نعطيوه أسامي متاع شركات يمشي لهم»).
 * صاحب المهمّة ينجّم يكون حساب عادي (مهام برك): يلقى شركاتو في باب «عرض الشركات».
 */
export async function getProspectOwners(): Promise<{ id: string; full_name: string }[]> {
  // the agents' role read through its code in the same wave (speed, 11/12/2026: was roles → user_roles, one wave more);
  // roles.code is unique, so these are the same rows
  const [{ data: allowed }, { data: agents }, { data: tasks }] = await Promise.all([
    sb().from('user_effective_permissions').select('user_id').eq('permission_code', 'suppliers.followup'),
    sb().from('user_roles').select('user_id, roles!inner(code)').eq('roles.code', 'agent_commercial'),
    sb().from('user_tasks').select('user_id').eq('task', 'commercial'),
  ])
  const staffIds = [...new Set([...(allowed ?? []), ...(agents ?? [])].map((r) => r.user_id as string))]
  const taskIds = [...new Set((tasks ?? []).map((r) => r.user_id as string))]
  if (staffIds.length === 0 && taskIds.length === 0) return []
  const [{ data: staff }, { data: doers }] = await Promise.all([
    staffIds.length ? sb().from('users').select('id, full_name').eq('kind', 'staff').eq('status', 'active').in('id', staffIds) : Promise.resolve({ data: [] }),
    taskIds.length ? sb().from('users').select('id, full_name').eq('status', 'active').in('id', taskIds) : Promise.resolve({ data: [] }),
  ])
  const byId = new Map<string, { id: string; full_name: string }>()
  for (const u of [...(staff ?? []), ...(doers ?? [])] as { id: string; full_name: string }[]) byId.set(u.id, u)
  return [...byId.values()].sort((a, b) => (a.full_name ?? '').localeCompare(b.full_name ?? ''))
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
 * شروط التفعيل لكلّ الجهات المربوطة بحساب، مرّة وحدة (تقرير الجمعة): الحسابات وعدد المنتجات المنشورة.
 * المفتاح هو الـid متاع الجهة.
 */
export async function getLinkedPartners(links: readonly { id: string; supplier_id: string }[]): Promise<Map<string, LinkedPartner>> {
  const out = new Map<string, LinkedPartner>()
  const ids = [...new Set(links.map((l) => l.supplier_id))]
  if (ids.length === 0) return out
  const [{ data: rows }, { data: articles }] = await Promise.all([
    sb()
      .from('suppliers')
      .select('id, ref, company_name, trade, status, email_confirmed_at, coordinates_verified_at, presentation, governorate_code, phone, specialties, zones, mission_types, availability')
      .in('id', ids),
    sb().from('partner_articles').select('supplier_id').eq('status', 'published').in('supplier_id', ids).limit(50000),
  ])
  const products = new Map<string, number>()
  for (const a of (articles ?? []) as { supplier_id: string }[]) products.set(a.supplier_id, (products.get(a.supplier_id) ?? 0) + 1)
  const bySupplier = new Map(((rows ?? []) as Omit<LinkedPartner, 'published_products'>[]).map((r) => [r.id, r]))
  for (const l of links) {
    const r = bySupplier.get(l.supplier_id)
    if (!r) continue
    out.set(l.id, { ...r, specialties: r.specialties ?? [], zones: r.zones ?? [], mission_types: r.mission_types ?? [], published_products: products.get(r.id) ?? 0 })
  }
  return out
}

export type PartnerQuoteRequest = {
  id: string
  ref: string
  status: string
  reason: string
  created_at: string
  project_ref: string | null
  /** عرض المزوّد على المطلب هذا (حالتو ونهارو)، ولّا null كي ما جاوبش */
  quote: { ref: string; status: string; submitted_at: string } | null
}

/**
 * طلبات الأسعار (مطالب الشراء) اللي استُشير فيها المزوّد، وعرضو على كلّ واحد (الـCRM، الدفعة السادسة، 25/11/2026):
 * «النشط جاوب على طلب سعر». للفريق اللي يشوف الشراءات.
 */
export async function getPartnerQuoteRequests(supplierId: string): Promise<PartnerQuoteRequest[]> {
  const [{ data: links }, { data: quotes }] = await Promise.all([
    sb()
      .from('purchase_request_suppliers')
      .select('purchase_requests(id, ref, status, reason, created_at, projects(ref))')
      .eq('supplier_id', supplierId)
      .limit(200),
    sb().from('supplier_quotes').select('request_id, ref, status, submitted_at').eq('supplier_id', supplierId).limit(500),
  ])
  type Link = { purchase_requests: { id: string; ref: string; status: string; reason: string; created_at: string; projects: { ref: string } | null } | null }
  const byRequest = new Map(((quotes ?? []) as { request_id: string; ref: string; status: string; submitted_at: string }[]).map((q) => [q.request_id, q]))
  return ((links ?? []) as unknown as Link[])
    .map((l) => l.purchase_requests)
    .filter((r): r is NonNullable<Link['purchase_requests']> => !!r)
    .map((r) => {
      const q = byRequest.get(r.id)
      return { id: r.id, ref: r.ref, status: r.status, reason: r.reason, created_at: r.created_at, project_ref: r.projects?.ref ?? null, quote: q ? { ref: q.ref, status: q.status, submitted_at: q.submitted_at } : null }
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
}

/** سجلّ الاتصال والمراحل متاع أسبوع ([من، لـ) بتوقيت تونس) */
export async function getReportLogs(from: string, to: string): Promise<{ prospect_id: string; kind: string; outcome: string | null; stage_to: string | null; note: string | null; created_by: string | null }[]> {
  const { data } = await sb()
    .from('partner_prospect_contacts')
    .select('prospect_id, kind, outcome, stage_to, note, created_by')
    .gte('created_at', `${from}T00:00:00+01:00`)
    .lt('created_at', `${to}T00:00:00+01:00`)
    .limit(50000)
  return (data ?? []) as { prospect_id: string; kind: string; outcome: string | null; stage_to: string | null; note: string | null; created_by: string | null }[]
}

/** أسماء الفريق اللي كتبو في السجلّ (حتّى اللي ما عادش عندو متابعة الشركاء) */
export async function getStaffNames(ids: readonly string[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids)]
  if (unique.length === 0) return new Map()
  const { data } = await sb().from('users').select('id, full_name').in('id', unique)
  return new Map(((data ?? []) as { id: string; full_name: string }[]).map((u) => [u.id, u.full_name]))
}

/**
 * الجهة اللي عندها رابط الدعوة هذا، كي الرابط مازال يخدم: البطاقة موش مربوطة بحساب، وموش مرفوضة.
 * صفحة التسجيل (عمومية) تقرا منها الاسم والإيميل والتليفون والصنف باش تعمّرهم للزائر.
 */
export async function getProspectByInvite(token: string): Promise<Pick<Prospect, 'id' | 'ref' | 'company_name' | 'contact_name' | 'email' | 'phone' | 'governorate_code' | 'trade' | 'status'> | null> {
  if (!/^[A-Za-z0-9_-]{24}$/.test(token)) return null
  const { data } = await sb()
    .from('partner_prospects')
    .select('id, ref, company_name, contact_name, email, phone, governorate_code, trade, status')
    .eq('invite_token', token)
    .is('supplier_id', null)
    .neq('status', 'refused')
    .maybeSingle()
  return (data as Pick<Prospect, 'id' | 'ref' | 'company_name' | 'contact_name' | 'email' | 'phone' | 'governorate_code' | 'trade' | 'status'> | null) ?? null
}

/** فروع الجهة (04/12/2026، «عندك شي مقر آخر»): يكتبهم الفريق في البطاقة، ويتعمّرو في التسجيل بالدعوة */
export type ProspectBranch = { id: string; label: string; address: string | null; governorate_code: string | null }
export async function getProspectBranches(prospectId: string): Promise<ProspectBranch[]> {
  const { data } = await sb().from('partner_prospect_branches').select('id, label, address, governorate_code').eq('prospect_id', prospectId).order('sort').order('created_at')
  return (data ?? []) as ProspectBranch[]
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

