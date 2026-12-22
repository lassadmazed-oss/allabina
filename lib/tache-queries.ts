import 'server-only'
import type { Session } from '@/lib/auth'
import { getMontageFeedback } from '@/lib/iqtirahi-queries'
import { boardRequestOf, sentChoices } from '@/lib/choice-devis-apply'
import { libraryPrices } from '@/lib/price-status'
import { getFloats, getWorkerLedgers, getWorkerList, type SiteWorker } from '@/lib/site-day-queries'
import { getPhaseRows, getPhases } from '@/lib/site-queries'
import { videoLinks } from '@/lib/site-video'
import { currentPhase, payableOf, tunisToday, weekEndOf, workerWeek, type WorkerWeek } from '@/lib/sites'
import { sb } from '@/lib/supabase'
import {
  QUICK_MATERIALS,
  bestOffer,
  fridayOf,
  isQuickMaterial,
  myTaches,
  needStage,
  offerTotal,
  scopeOf,
  type NeedStage,
  type Offer,
  type TacheKey,
  type TaskScope,
} from '@/lib/tache'

/**
 * قراية شاشات المهام (T0 … T8، 07/12/2026). كلّ قراية محدودة بنطاق المهمّة (الورشات المعطاة، ولّا الكلّ).
 * ما فمّا حتّى سوم بيع ولا هامش في T8، وما فمّا حتّى نومرو حريف في T2.
 */

const DAY = 86_400_000
const tunisStart = (iso: string) => `${iso}T00:00:00+01:00`
const daysBefore = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) - n * DAY).toISOString().slice(0, 10)

/** القراية محدودة بورشات المهمّة (ولّا الكلّ) */
function scoped<Q>(query: Q, scope: TaskScope, column = 'project_id'): Q {
  return scope === 'all' ? query : (query as unknown as { in: (c: string, v: string[]) => Q }).in(column, [...scope])
}
const empty = (scope: TaskScope) => scope !== 'all' && scope.length === 0

// ═════════════════════════════════════════════════ «مهامي»: كم حاجة تستنّى في كلّ مهمّة

export async function waitingCounts(session: Session): Promise<Partial<Record<TacheKey, number>>> {
  const today = tunisToday()
  const out: Partial<Record<TacheKey, number>> = {}
  const jobs: Promise<void>[] = []
  const put = (key: TacheKey, run: () => Promise<number>) =>
    jobs.push(
      run()
        .then((n) => {
          if (n > 0) out[key] = n
        })
        .catch(() => undefined)
    )
  const keys = new Set(myTaches(session).map((d) => d.key))

  const histoires = scopeOf(session, 'histoires')
  if (keys.has('histoires') && histoires && !empty(histoires))
    put('histoires', async () => {
      const since = new Date(Date.now() - 7 * DAY).toISOString()
      const media = scoped(sb().from('site_media').select('id', { count: 'exact', head: true }).eq('in_story', false).is('discarded_at', null).gte('created_at', since), histoires)
      const [{ count: m }, { count: f }] = await Promise.all([
        media,
        histoires === 'all' ? sb().from('citizen_feedback').select('id', { count: 'exact', head: true }).eq('status', 'new') : Promise.resolve({ count: 0 }),
      ])
      return (m ?? 0) + (f ?? 0)
    })

  if (keys.has('commercial'))
    put('commercial', async () => {
      const { count } = await sb()
        .from('partner_prospects')
        .select('id', { count: 'exact', head: true })
        .eq('owner_id', session.userId)
        .lte('next_step_on', today)
        .not('status', 'in', '(active,refused)')
      return count ?? 0
    })

  const besoins = scopeOf(session, 'besoins')
  if (keys.has('besoins') && besoins && !empty(besoins))
    put('besoins', async () => {
      const { count } = await scoped(sb().from('site_needs').select('id', { count: 'exact', head: true }).not('transport_id', 'is', null).is('arrived_at', null), besoins)
      return count ?? 0
    })

  const achats = scopeOf(session, 'achats')
  if (keys.has('achats') && achats && !empty(achats))
    put('achats', async () => {
      const [{ count: fresh }, { count: noTruck }] = await Promise.all([
        // «sent» من T5، ولّا «approved» من الإدارة وما تشراش بعد
        scoped(sb().from('site_needs').select('id', { count: 'exact', head: true }).or('status.eq.sent,and(status.eq.approved,order_id.is.null,arrived_at.is.null)'), achats),
        scoped(sb().from('site_needs').select('id', { count: 'exact', head: true }).not('order_id', 'is', null).is('transport_id', null).is('arrived_at', null), achats),
      ])
      return (fresh ?? 0) + (noTruck ?? 0)
    })

  const rapport = scopeOf(session, 'rapport')
  const validator = session.kind === 'staff' && session.permissions.has('sites.validate')
  if ((keys.has('rapport') && rapport) || validator)
    put('rapport', async () => {
      const [{ count: returned }, { count: waiting }] = await Promise.all([
        sb().from('site_weekly_reports').select('id', { count: 'exact', head: true }).eq('status', 'returned').eq('sent_by', session.userId),
        validator ? sb().from('site_weekly_reports').select('id', { count: 'exact', head: true }).eq('status', 'sent').neq('sent_by', session.userId) : Promise.resolve({ count: 0 }),
      ])
      return (returned ?? 0) + (waiting ?? 0)
    })

  if (keys.has('devis'))
    put('devis', async () => {
      const { data } = await sb().from('metres').select('id, projects!inner(status, deleted_at)').eq('status', 'draft').is('estimate_id', null).is('version_id', null).is('submitted_at', null).neq('projects.status', 'archived').is('projects.deleted_at', null).limit(200)
      return (data ?? []).length
    })

  await Promise.all(jobs)
  return out
}

// ═════════════════════════════════════════════════ T1

export type MediaThumb = { id: string; kind: 'photo' | 'video'; caption: string | null; created_at: string; in_story: boolean }

/** اللي بعثو الشخص اليوم في هذي الورشة (النتيجة فوق) */
export async function myMediaToday(projectId: string, userId: string): Promise<MediaThumb[]> {
  const { data } = await sb()
    .from('site_media')
    .select('id, kind, caption, created_at, in_story')
    .eq('project_id', projectId)
    .eq('uploaded_by', userId)
    .eq('taken_on', tunisToday())
    .is('discarded_at', null)
    .order('created_at', { ascending: false })
    .limit(60)
  return (data ?? []) as MediaThumb[]
}

/** المراحل (من القاعدة، بلا عدد مكتوب) والمرحلة اللي توّا في الورشة */
export async function phasesOf(projectId: string) {
  const [phases, rows] = await Promise.all([getPhases(), getPhaseRows(projectId)])
  return { phases, rows, current: currentPhase(phases, rows) }
}

// ═════════════════════════════════════════════════ T2

export type InboxMedia = MediaThumb & { phase_code: string | null; taken_on: string; play: string | null }
export type InboxFeedback = { id: string; rating: number | null; message: string | null; status: string; created_at: string; allow_social: boolean; citizen: string; play: string | null }

/** اللي وصل من الورشات (7 أيّام، موش في قصّة بعد): العدد في النطاق الكلّ، وآخر ورشة وصل منها — الشاشة تتحلّ عليها */
export async function freshMedia(scope: TaskScope): Promise<{ count: number; latest: string | null }> {
  if (empty(scope)) return { count: 0, latest: null }
  const since = new Date(Date.now() - 7 * DAY).toISOString()
  const { data, count } = await scoped(
    sb().from('site_media').select('project_id', { count: 'exact' }).eq('in_story', false).is('discarded_at', null).gte('created_at', since).order('created_at', { ascending: false }).limit(1),
    scope
  )
  return { count: count ?? 0, latest: ((data ?? []) as { project_id: string }[])[0]?.project_id ?? null }
}

/** الخام متاع الورشة (تصاور وفيديوهات)، القصّة، والفيديوهات بروابط مشاهدة قصيرة */
export async function storyInbox(projectId: string) {
  const [{ data }, { data: storyRow }] = await Promise.all([
    sb()
      .from('site_media')
      .select('id, kind, caption, created_at, in_story, phase_code, taken_on, storage_path')
      .eq('project_id', projectId)
      .is('discarded_at', null)
      .order('created_at', { ascending: false })
      .limit(80),
    sb().from('success_stories').select('slug, title_ar, title_fr, summary_ar, summary_fr, cover_media_id, status, published_at, submitted_at').eq('project_id', projectId).maybeSingle(),
  ])
  type Row = MediaThumb & { phase_code: string | null; taken_on: string; storage_path: string }
  const rows = (data ?? []) as Row[]
  const links = await videoLinks(rows.filter((r) => r.kind === 'video').map((r) => r.storage_path))
  const media: InboxMedia[] = rows.map(({ storage_path, ...r }) => ({ ...r, play: r.kind === 'video' ? (links.get(storage_path) ?? null) : null }))
  const story = (storyRow as StoryDraft | null) ?? null
  return { media, story }
}

export type StoryDraft = {
  slug: string
  title_ar: string
  title_fr: string
  summary_ar: string | null
  summary_fr: string | null
  cover_media_id: string | null
  status: string
  published_at: string | null
  submitted_at: string | null
}

/** شهادات الحرفاء من «اقتراحي»: الكلّ، ولّا حرفاء مشاريع النطاق برك. الاسم الأوّل، بلا نومرو */
export async function feedbackInbox(scope: TaskScope): Promise<InboxFeedback[]> {
  let rows = await getMontageFeedback()
  if (scope !== 'all') {
    if (scope.length === 0) return []
    const { data } = await sb().from('housing_requests').select('citizen_id').in('project_id', [...scope])
    const own = new Set(((data ?? []) as { citizen_id: string }[]).map((r) => r.citizen_id))
    rows = rows.filter((r) => own.has(r.citizen_id))
  }
  const links = await videoLinks(rows.map((r) => r.video_path).filter((p): p is string => !!p))
  return rows.map((r) => ({
    id: r.id,
    rating: r.rating,
    message: r.message,
    status: r.status,
    created_at: r.created_at,
    allow_social: r.allow_social,
    citizen: (r.citizen_name ?? '').trim().split(/\s+/)[0] ?? '',
    play: r.video_path ? (links.get(r.video_path) ?? null) : null,
  }))
}

// ═════════════════════════════════════════════════ T3

export type ProspectCard = {
  id: string
  ref: string
  company_name: string
  trade: string | null
  phone: string | null
  status: string
  offered_pack: string | null
  next_step: string | null
  next_step_on: string | null
  last_contact_at: string | null
  /** رابط الدعوة (يتحضّر كي يختار الباك): الشركة تحلّ حسابها منّو */
  invite_token: string | null
  supplier_id: string | null
}
const PROSPECT = 'id, ref, company_name, trade, phone, status, offered_pack, next_step, next_step_on, last_contact_at, invite_token, supplier_id'

/** البحث بالاسم ولّا بالنومرو؛ بلا بحث: شركاتي الأخيرة */
export async function findProspects(q: string, userId: string): Promise<ProspectCard[]> {
  const text = q.replace(/[%,()*\\]/g, ' ').trim().slice(0, 60)
  if (text.length >= 2) {
    const digits = text.replace(/\D/g, '')
    const query = sb().from('partner_prospects').select(PROSPECT)
    const { data } = await (digits.length >= 4 ? query.or(`company_name.ilike.%${text}%,phone.ilike.%${digits}%`) : query.ilike('company_name', `%${text}%`)).order('updated_at', { ascending: false }).limit(12)
    return (data ?? []) as ProspectCard[]
  }
  const { data } = await sb().from('partner_prospects').select(PROSPECT).or(`owner_id.eq.${userId},created_by.eq.${userId}`).not('status', 'in', '(active,refused)').order('updated_at', { ascending: false }).limit(8)
  return (data ?? []) as ProspectCard[]
}

export async function prospectCard(id: string): Promise<ProspectCard | null> {
  const { data } = await sb().from('partner_prospects').select(PROSPECT).eq('id', id).maybeSingle()
  return (data as ProspectCard | null) ?? null
}

export type PackChoice = { code: string; name_ar: string; name_fr: string; monthly_price: number | null; audience: string; price_on_request: boolean }

export async function packChoices(): Promise<PackChoice[]> {
  const { data } = await sb().from('packs').select('code, name_ar, name_fr, monthly_price, audience, price_on_request').eq('is_active', true).eq('is_free', false).order('sort')
  return ((data ?? []) as PackChoice[]).map((p) => ({ ...p, monthly_price: p.monthly_price === null ? null : Number(p.monthly_price) }))
}

/** زيارات اليوم متاعي: كم شركة، وشكون */
export async function visitsToday(userId: string): Promise<{ id: string; company: string; status: string; at: string }[]> {
  const { data } = await sb()
    .from('partner_prospect_contacts')
    .select('prospect_id, created_at, partner_prospects(company_name, status)')
    .eq('kind', 'visit')
    .eq('created_by', userId)
    .gte('created_at', tunisStart(tunisToday()))
    .order('created_at', { ascending: false })
    .limit(50)
  type Row = { prospect_id: string; created_at: string; partner_prospects: { company_name: string; status: string } | null }
  const seen = new Set<string>()
  const out: { id: string; company: string; status: string; at: string }[] = []
  for (const r of (data ?? []) as unknown as Row[]) {
    if (seen.has(r.prospect_id)) continue
    seen.add(r.prospect_id)
    out.push({ id: r.prospect_id, company: r.partner_prospects?.company_name ?? '—', status: r.partner_prospects?.status ?? 'new', at: r.created_at })
  }
  return out
}

// ═════════════════════════════════════════════════ T4

export type CrewRow = { worker: SiteWorker; today: number; week: WorkerWeek; payable: number }

/** الفرقة اليوم: الحضور، الأسبوع حتّى السبت، والعهدة متاعي مقابل اللي لازم يتخلّص */
export async function crewBoard(projectId: string, userId: string) {
  const today = tunisToday()
  const saturday = weekEndOf(today)
  const [roster, ledgers, floats, { data: report }] = await Promise.all([
    getWorkerList(projectId),
    getWorkerLedgers(projectId),
    getFloats(projectId),
    sb().from('site_reports').select('id, ref, status').eq('project_id', projectId).eq('report_date', today).maybeSingle(),
  ])
  const todayLines = ledgers.attendance.filter((a) => a.report_date === today)
  const rows: CrewRow[] = roster
    .filter((w) => w.active)
    .map((w) => {
      const week = workerWeek(
        ledgers.attendance.filter((a) => a.worker_id === w.id),
        ledgers.payments.filter((p) => p.worker_id === w.id),
        saturday
      )
      return { worker: w, today: todayLines.filter((a) => a.worker_id === w.id).reduce((s, a) => s + a.quantity, 0), week, payable: week.paid > 0 ? 0 : payableOf(week) }
    })
  const float = floats.get(userId) ?? { given: 0, returned: 0, spent: 0, pending: 0, left: 0 }
  const due = Math.round(rows.reduce((s, r) => s + r.payable * 1000, 0)) / 1000
  const { count: requests } = await sb().from('site_advance_requests').select('id', { count: 'exact', head: true }).eq('project_id', projectId).eq('user_id', userId).eq('status', 'pending')
  return { rows, float, due, missing: Math.max(0, Math.round((due - float.left) * 1000) / 1000), saturday, report: (report as { id: string; ref: string; status: string } | null) ?? null, requestPending: (requests ?? 0) > 0 }
}

// ═════════════════════════════════════════════════ T5 / T7

export type NeedRow = {
  id: string
  ref: string
  project_id: string
  need: string
  material_key: string | null
  quantity: number | null
  unit: string | null
  needed_on: string | null
  status: string
  decision_note: string | null
  order_id: string | null
  transport_id: string | null
  arrived_at: string | null
  created_at: string
  stage: NeedStage
  site: { ref: string; name: string } | null
  supplier: string | null
  transport: { carrier: string; needed_on: string | null } | null
}
const NEED = 'id, ref, project_id, need, material_key, quantity, unit, needed_on, status, decision_note, order_id, transport_id, arrived_at, created_at, projects(ref, name), suppliers(company_name), site_transports!site_needs_transport_id_fkey(carrier, needed_on)'

type NeedData = Omit<NeedRow, 'stage' | 'site' | 'supplier' | 'transport' | 'quantity'> & {
  quantity: number | string | null
  projects: { ref: string; name: string } | null
  suppliers: { company_name: string } | null
  site_transports: { carrier: string; needed_on: string | null } | null
}
const toNeed = ({ projects, suppliers, site_transports, ...n }: NeedData): NeedRow => {
  const row = { ...n, quantity: n.quantity === null ? null : Number(n.quantity) }
  return { ...row, stage: needStage(row), site: projects, supplier: suppliers?.company_name ?? null, transport: site_transports }
}

/** طلبات الورشة (T5): الأحدث فوق */
export async function siteNeeds(projectId: string): Promise<NeedRow[]> {
  const { data } = await sb().from('site_needs').select(NEED).eq('project_id', projectId).order('created_at', { ascending: false }).limit(40)
  return ((data ?? []) as unknown as NeedData[]).map(toNeed)
}

/** شاشة المشتريات (T7): اللي يستنّى الشراء، اللي يستنّى كميون، والواصل مؤخّراً */
export async function purchaseQueue(scope: TaskScope): Promise<NeedRow[]> {
  if (empty(scope)) return []
  const since = daysBefore(tunisToday(), 14)
  const { data } = await scoped(
    sb().from('site_needs').select(NEED).or(`status.eq.sent,and(status.eq.approved,arrived_at.is.null),arrived_at.gte.${since}`).order('created_at', { ascending: true }).limit(120),
    scope
  )
  const rows = ((data ?? []) as unknown as NeedData[]).map(toNeed)
  const rank: Record<NeedStage, number> = { pending: 0, bought: 1, on_the_way: 2, arrived: 3, refused: 4 }
  // المستعجل (نهار الحاجة الأقرب) فوق في كلّ حالة
  return rows.filter((r) => r.stage !== 'refused').sort((a, b) => rank[a.stage] - rank[b.stage] || (a.needed_on ?? '9999').localeCompare(b.needed_on ?? '9999'))
}

export async function needOf(id: string): Promise<NeedRow | null> {
  const { data } = await sb().from('site_needs').select(NEED).eq('id', id).maybeSingle()
  return data ? toNeed(data as unknown as NeedData) : null
}

/** إسم الوحدة للشاشة (SAC ← كيس): الكود يقعد في القاعدة، والإسم يبان */
export async function unitNamer(locale: 'ar' | 'fr'): Promise<(code: string | null) => string> {
  const { data } = await sb().from('material_units').select('code, name_ar, name_fr')
  const names = new Map(((data ?? []) as { code: string; name_ar: string; name_fr: string }[]).map((u) => [u.code, locale === 'fr' ? u.name_fr : u.name_ar]))
  return (code) => (code ? (names.get(code) ?? code) : '')
}

export type PriceOffer = Offer & { priceId: string; supplierId: string; supplier: string; materialId: string; material: string; materialAr: string; transportIncluded: boolean; total: number; best: boolean }
export type MaterialPick = { id: string; name_ar: string; name_fr: string; unit_code: string }
export type SupplierPick = { id: string; company_name: string }

/** الموادّ اللي تقابل زرّ الطلب في الكاتالوج (Ciment…، Sable…)، المصادق عليها */
async function candidateMaterials(key: string | null): Promise<MaterialPick[]> {
  const like = isQuickMaterial(key) ? (QUICK_MATERIALS.find((m) => m.key === key)?.like ?? []) : []
  let query = sb().from('materials').select('id, name_ar, name_fr, unit_code').eq('status', 'validated').eq('is_family', false)
  if (like.length > 0) query = query.or(like.map((p) => `name_fr.ilike.${p.replace(/,/g, ' ')}`).join(','))
  const { data } = await query.order('name_fr').limit(like.length > 0 ? 60 : 300)
  return (data ?? []) as MaterialPick[]
}

/**
 * «مقارنة أثمان الشركاء»: أسوام الشركاء المصادق عليها لنفس المادّة ونفس الوحدة، الجارية اليوم، وشريكها مفعّل؛ ومرجع
 * الإدارة (يتقارن بيه، ما يتشراش منّو). أحسن عرض = الأرخص للكمّية الكلّ مع النقل.
 */
export async function offersFor(need: NeedRow): Promise<{ offers: PriceOffer[]; reference: PriceOffer | null; materials: MaterialPick[]; suppliers: SupplierPick[] }> {
  const today = tunisToday()
  const [materials, { data: supplierData }] = await Promise.all([
    candidateMaterials(need.material_key),
    sb().from('suppliers').select('id, company_name').eq('status', 'active').eq('is_house', false).not('trade', 'in', '(architecte,architecteinterieur,banque)').order('company_name').limit(300),
  ])
  const suppliers = (supplierData ?? []) as SupplierPick[]
  const ids = materials.map((m) => m.id)
  if (ids.length === 0 || !need.unit) return { offers: [], reference: null, materials, suppliers }
  const { data } = await sb()
    .from('material_prices')
    .select('id, material_id, supplier_id, price_type, is_reference, amount, transport_included, transport_cost, valid_from, valid_to, suppliers(company_name, status)')
    .in('material_id', ids)
    .eq('unit_code', need.unit)
    .eq('status', 'validated')
    .or(`valid_to.is.null,valid_to.gte.${today}`)
    .limit(200)
  type Row = {
    id: string
    material_id: string
    supplier_id: string | null
    price_type: string
    is_reference: boolean
    amount: number | string | null
    transport_included: boolean | null
    transport_cost: number | string | null
    suppliers: { company_name: string; status: string } | null
  }
  const nameOf = new Map(materials.map((m) => [m.id, m.name_fr]))
  const nameAr = new Map(materials.map((m) => [m.id, m.name_ar]))
  const quantity = need.quantity ?? 0
  const all = ((data ?? []) as unknown as Row[])
    .filter((r) => r.amount !== null && Number(r.amount) > 0)
    .map((r) => {
      const partner = r.price_type === 'fournisseur' && !!r.supplier_id && r.suppliers?.status === 'active'
      const offer = {
        key: r.id,
        priceId: r.id,
        supplierId: r.supplier_id ?? '',
        supplier: r.suppliers?.company_name ?? '',
        materialId: r.material_id,
        material: nameOf.get(r.material_id) ?? '',
        materialAr: nameAr.get(r.material_id) ?? '',
        unitPrice: Number(r.amount),
        transport: r.transport_included ? 0 : Number(r.transport_cost ?? 0),
        transportIncluded: !!r.transport_included,
        reference: !partner,
        total: 0,
        best: false,
      }
      return { ...offer, total: offerTotal(offer, quantity), isRef: r.is_reference }
    })
  const offers = all.filter((o) => !o.reference)
  const win = bestOffer(offers, quantity)
  const refs = all.filter((o) => o.reference).sort((a, b) => Number(b.isRef) - Number(a.isRef))
  const strip = ({ isRef, ...o }: (typeof all)[number]): PriceOffer => (void isRef, { ...o, best: o.key === win?.key })
  return { offers: offers.map(strip).sort((a, b) => a.total - b.total), reference: refs[0] ? strip(refs[0]) : null, materials, suppliers }
}

// ═════════════════════════════════════════════════ T6

export type WeeklyRow = {
  id: string
  ref: string
  project_id: string
  week_end: string
  phase_code: string | null
  summary: string
  media_ids: string[]
  status: 'sent' | 'validated' | 'returned'
  sent_at: string
  decided_at: string | null
  return_note: string | null
  sender: string | null
  site: { ref: string; name: string } | null
}
const WEEKLY = 'id, ref, project_id, week_end, phase_code, summary, media_ids, status, sent_at, decided_at, return_note, sender:users!site_weekly_reports_sent_by_fkey(full_name), projects(ref, name)'
type WeeklyData = Omit<WeeklyRow, 'sender' | 'site'> & { sender: { full_name: string } | null; projects: { ref: string; name: string } | null }
const toWeekly = ({ sender, projects, ...w }: WeeklyData): WeeklyRow => ({ ...w, media_ids: w.media_ids ?? [], sender: sender?.full_name ?? null, site: projects })

/** الجمعة متاع هذا الأسبوع، التقارير اللي فاتت، وتصاور الأسبوعين اللي فاتو (من التصوير الميداني، بلا إعادة رفع) */
export async function weeklyBoard(projectId: string) {
  const today = tunisToday()
  const weekEnd = fridayOf(today)
  const [{ phases, rows, current }, { data: reports }, { data: media }] = await Promise.all([
    phasesOf(projectId),
    sb().from('site_weekly_reports').select(WEEKLY).eq('project_id', projectId).order('week_end', { ascending: false }).limit(8),
    sb()
      .from('site_media')
      .select('id, caption, taken_on, phase_code')
      .eq('project_id', projectId)
      .eq('kind', 'photo')
      .is('discarded_at', null)
      .gte('taken_on', daysBefore(weekEnd, 13))
      .order('created_at', { ascending: false })
      .limit(48),
  ])
  const list = ((reports ?? []) as unknown as WeeklyData[]).map(toWeekly)
  return {
    weekEnd,
    phases,
    rows,
    current,
    thisWeek: list.find((r) => r.week_end === weekEnd) ?? null,
    history: list.filter((r) => r.week_end !== weekEnd),
    photos: (media ?? []) as { id: string; caption: string | null; taken_on: string; phase_code: string | null }[],
  }
}

/** للّي يصادق: التقارير المبعوثة في النطاق، موش متاعو */
export async function weeklyToValidate(scope: TaskScope, userId: string): Promise<WeeklyRow[]> {
  if (empty(scope)) return []
  const { data } = await scoped(sb().from('site_weekly_reports').select(WEEKLY).eq('status', 'sent').neq('sent_by', userId).order('sent_at').limit(30), scope)
  return ((data ?? []) as unknown as WeeklyData[]).map(toWeekly)
}

/** فضاء الحريف: تقارير الجمعة المصادق عليها في مشروعو برك (المرحلة، السطرين، التصاور) */
export async function clientWeeklyReports(projectId: string): Promise<Pick<WeeklyRow, 'id' | 'week_end' | 'phase_code' | 'summary' | 'media_ids'>[]> {
  const { data } = await sb()
    .from('site_weekly_reports')
    .select('id, week_end, phase_code, summary, media_ids')
    .eq('project_id', projectId)
    .eq('status', 'validated')
    .order('week_end', { ascending: false })
    .limit(6)
  const rows = (data ?? []) as { id: string; week_end: string; phase_code: string | null; summary: string; media_ids: string[] | null }[]
  const ids = [...new Set(rows.flatMap((r) => r.media_ids ?? []))]
  const { data: alive } = ids.length > 0 ? await sb().from('site_media').select('id').in('id', ids).eq('project_id', projectId).is('discarded_at', null) : { data: [] }
  const ok = new Set(((alive ?? []) as { id: string }[]).map((m) => m.id))
  return rows.map((r) => ({ ...r, media_ids: (r.media_ids ?? []).filter((id) => ok.has(id)) }))
}

// ═════════════════════════════════════════════════ T8

export type MetreFile = { id: string; ref: string; title: string | null; created_at: string; submitted_at: string | null; project: { id: string; ref: string; name: string } | null; lines: number }

/** الملفّات اللي تستنّى المتري والديفي برك: مسودّة، بلا ديفي ولا إصدار، في مشروع مفتوح */
export async function metreFiles(): Promise<MetreFile[]> {
  const { data } = await sb()
    .from('metres')
    .select('id, ref, title, created_at, submitted_at, projects!inner(id, ref, name, status, deleted_at), metre_lines(count)')
    .eq('status', 'draft')
    .is('estimate_id', null)
    .is('version_id', null)
    .neq('projects.status', 'archived')
    .is('projects.deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(60)
  type Row = { id: string; ref: string; title: string | null; created_at: string; submitted_at: string | null; projects: { id: string; ref: string; name: string } | null; metre_lines: { count: number }[] }
  return ((data ?? []) as unknown as Row[]).map((r) => ({ id: r.id, ref: r.ref, title: r.title, created_at: r.created_at, submitted_at: r.submitted_at, project: r.projects ? { id: r.projects.id, ref: r.projects.ref, name: r.projects.name } : null, lines: r.metre_lines?.[0]?.count ?? 0 }))
}

export type CostLine = {
  id: string
  code: string | null
  designation: string
  unit: string
  quantity: number | null
  labor: number | null
  supply: number | null
  status: 'confirmed' | 'provisional' | 'missing'
  cost: number | null
}

/**
 * ملفّ المتري: السطور بكمّياتها، وكلفة كلّ سطر من أسوام المرجع (يد عاملة + سلعة من مكتبة البنود) — موش سوم البيع،
 * لا هامش ولا ربح. البلان (وثيقة المشروع «مخطّط») واختيارات الحريف من الكاتالوج (بلا أسوام).
 */
export async function metreFile(id: string) {
  const { data: metre } = await sb()
    .from('metres')
    .select('id, ref, title, status, estimate_id, version_id, submitted_at, plan_document_id, projects(id, ref, name, status, deleted_at, built_area_m2)')
    .eq('id', id)
    .maybeSingle()
  type Project = { id: string; ref: string; name: string; status: string; deleted_at: string | null; built_area_m2: number | string | null }
  const project = (metre?.projects as unknown as Project | null) ?? null
  if (!metre || !project || project.status === 'archived' || project.deleted_at) return null
  const [{ data: lineData }, { data: docs }, requestId] = await Promise.all([
    sb().from('metre_lines').select('id, work_item_id, code, designation, unit, quantity, sort, created_at').eq('metre_id', id).order('sort').order('created_at'),
    sb().from('project_documents').select('id, title, mime, created_at').eq('project_id', project.id).eq('kind', 'plan').order('created_at', { ascending: false }).limit(10),
    boardRequestOf(project.id),
  ])
  type LineRow = { id: string; work_item_id: string | null; code: string | null; designation: string; unit: string; quantity: number | string | null }
  const lines = (lineData ?? []) as LineRow[]
  const itemIds = [...new Set(lines.map((l) => l.work_item_id).filter((x): x is string => !!x))]
  const { data: items } = itemIds.length
    ? await sb().from('work_items').select('id, labor_min, labor_max, labor_rate, supply_min, supply_max, supply_rate, supply_provisional').in('id', itemIds)
    : { data: [] }
  const n = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v))
  const priceOf = new Map(
    ((items ?? []) as Record<string, unknown>[]).map((w) => [
      w.id as string,
      libraryPrices({
        labor_min: n(w.labor_min),
        labor_max: n(w.labor_max),
        labor_rate: n(w.labor_rate),
        supply_min: n(w.supply_min),
        supply_max: n(w.supply_max),
        supply_rate: n(w.supply_rate),
        supply_provisional: Boolean(w.supply_provisional),
      }),
    ])
  )
  const costLines: CostLine[] = lines.map((l) => {
    const p = l.work_item_id ? priceOf.get(l.work_item_id) : undefined
    const quantity = l.quantity === null ? null : Number(l.quantity)
    const labor = p?.labor_rate ?? null
    const supply = p?.supply_rate ?? null
    const statuses = [p?.labor_price_status ?? 'missing', p?.supply_price_status ?? 'missing']
    const status: CostLine['status'] = labor === null && supply === null ? 'missing' : statuses.includes('provisional') || statuses.includes('missing') ? 'provisional' : 'confirmed'
    const unit = (labor ?? 0) + (supply ?? 0)
    return { id: l.id, code: l.code, designation: l.designation, unit: l.unit, quantity, labor, supply, status, cost: quantity === null || (labor === null && supply === null) ? null : Math.round(quantity * unit * 1000) / 1000 }
  })
  const choices = requestId ? ((await sentChoices(requestId))?.choices ?? []) : []
  return {
    metre: metre as { id: string; ref: string; title: string | null; status: string; estimate_id: string | null; version_id: string | null; submitted_at: string | null; plan_document_id: string | null },
    project: { id: project.id, ref: project.ref, name: project.name, built_area_m2: n(project.built_area_m2) },
    lines: costLines,
    total: Math.round(costLines.reduce((s, l) => s + (l.cost ?? 0) * 1000, 0)) / 1000,
    plans: (docs ?? []) as { id: string; title: string; mime: string; created_at: string }[],
    choices: choices.map((c) => ({ ref: c.ref, name: c.name, company: c.company_name, quantity: c.quantity })),
  }
}
