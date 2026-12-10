import 'server-only'
import { sb } from '@/lib/supabase'

/** عرض أشغال كما تقرؤه الشاشات: مرجعه، ديفيه وإصداره، مبلغه وجوابه */
export type OfferRow = {
  id: string
  ref: string
  request_id: string
  version_id: string
  status: string
  amount_ht: number
  valid_until: string | null
  /** «مدّة الإنجاز» بالأيّام (فارغة في العروض القديمة) ونسبة التسبقة نهار بُعث */
  duration_days: number | null
  advance_percent: number | null
  message: string | null
  sent_at: string
  responded_at: string | null
  response_note: string | null
  closed_at: string | null
  version: { id: string; version_no: number; status: string; estimate: { ref: string; title: string; project?: { deleted_at: string | null } | null } | null } | null
  request: { id: string; ref: string; citizen_id: string; deleted_at?: string | null; citizen: { full_name: string } | null } | null
}

const SELECT =
  'id, ref, request_id, version_id, status, amount_ht, valid_until, duration_days, advance_percent, message, sent_at, responded_at, response_note, closed_at, version:estimate_versions(id, version_no, status, estimate:cost_estimates(ref, title, project:projects(deleted_at))), request:housing_requests!inner(id, ref, citizen_id, deleted_at, citizen:citizens(full_name))'

const rows = (data: unknown): OfferRow[] =>
  ((data ?? []) as OfferRow[]).map((o) => ({
    ...o,
    amount_ht: Number(o.amount_ht),
    duration_days: o.duration_days === null || o.duration_days === undefined ? null : Number(o.duration_days),
    advance_percent: o.advance_percent === null || o.advance_percent === undefined ? null : Number(o.advance_percent),
  }))

/**
 * An offer the CLIENT may see (manager 10/12/2026): neither its request nor its quote's project is in the bin. A binned
 * request or project hides everything that hangs off it from him — its offer page is «not found», its lists skip it,
 * and an answer to it is refused. The team's screens keep their own rules.
 */
export const offerShown = (o: Pick<OfferRow, 'request' | 'version'>): boolean => !o.request?.deleted_at && !o.version?.estimate?.project?.deleted_at

/** عروض مطلب، الأحدث أوّلاً */
export async function getOffersByRequest(requestId: string): Promise<OfferRow[]> {
  const { data } = await sb().from('client_offers').select(SELECT).eq('request_id', requestId).order('sent_at', { ascending: false })
  return rows(data)
}

/** عروض مطلب كما يراها الحريف: بلا ما في السلّة (offerShown) */
export async function getOffersForClient(requestId: string): Promise<OfferRow[]> {
  return (await getOffersByRequest(requestId)).filter(offerShown)
}

/** عروض إصدار ديفي (لأيّ مطلب كانت) */
export async function getOffersByVersion(versionId: string): Promise<OfferRow[]> {
  const { data } = await sb().from('client_offers').select(SELECT).eq('version_id', versionId).order('sent_at', { ascending: false })
  return rows(data)
}

/** عروض مشروع (كلّ إصدارات ديفياتو) — ملفّ المشروع الواحد، الأحدث أوّلاً */
export async function getOffersByVersions(versionIds: readonly string[]): Promise<OfferRow[]> {
  if (versionIds.length === 0) return []
  const { data } = await sb().from('client_offers').select(SELECT).in('version_id', [...versionIds]).order('sent_at', { ascending: false })
  return rows(data)
}

/**
 * عرضٌ يقرؤه الحريف: بمعرّفه **وبمعرّف مطلبه وملفّه معاً** — عرض مطلب آخر أو حريف آخر
 * «غير موجود».
 */
export async function getOfferForCitizen(offerId: string, requestId: string, citizenId: string): Promise<OfferRow | null> {
  const { data } = await sb().from('client_offers').select(SELECT).eq('id', offerId).eq('request_id', requestId).maybeSingle()
  const offer = data ? rows([data])[0] : null
  if (!offer || offer.request?.citizen_id !== citizenId || !offerShown(offer)) return null
  return offer
}

/** كلّ العروض، الأحدث أوّلاً — «الردود على الديفيات وحدهم» (المرحلة 3، 21/11/2026). `statuses` فارغة = الكلّ */
export async function getOffers(statuses: readonly string[] = [], limit = 300): Promise<OfferRow[]> {
  // السلّة (29/11/2026): عروض المطالب المحذوفة ما تبانش في «الردود»
  let q = sb().from('client_offers').select(SELECT).is('request.deleted_at', null).order('sent_at', { ascending: false }).limit(limit)
  if (statuses.length > 0) q = q.in('status', [...statuses])
  const { data } = await q
  return rows(data)
}
