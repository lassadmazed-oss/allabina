import 'server-only'
import { sb } from '@/lib/supabase'

/**
 * (Lives outside the partner space's folder: the request carries the client's own project summary — work, place,
 * area — that the client attached to it, the same fields the shared `getLeads` always showed; §10.3 keeps the
 * clients' tables out of the partner space's files.)
 *
 * A client's request to a partner, with the partner's answer given inside the platform (V4).
 * `*`: the reply columns come with this track's migration; an older database still answers.
 */
export type PartnerLead = {
  id: string
  full_name: string
  phone: string
  email: string | null
  message: string | null
  status: 'new' | 'seen' | 'replied' | 'won' | 'lost'
  created_at: string
  kind: 'contact' | 'consultation' | 'financing' | 'chosen'
  amount: number | null
  duration_years: number | null
  article_id: string | null
  reply_price: number | null
  reply_delay_days: number | null
  reply_note: string | null
  replied_at: string | null
  model: { slug: string; title_ar: string; title_fr: string } | null
  article: { name: string; name_fr: string | null } | null
  project: {
    work_kind: string | null
    housing_type: string | null
    city: string | null
    desired_area_m2: number | null
    floors: number | null
    has_plan: boolean | null
    linear_meters: number | null
    space_kind: string | null
    governorates: { name_ar: string; name_fr: string } | null
  } | null
  /** the article's first photo, when the request is about an item */
  cover: string | null
}

/** The tabs of the Requests door: to answer, answered, closed */
export const LEAD_TABS = { new: ['new', 'seen'], replied: ['replied'], closed: ['won', 'lost'] } as const
export type LeadTab = keyof typeof LEAD_TABS
export const isLeadTab = (v: string | undefined): v is LeadTab => v === 'new' || v === 'replied' || v === 'closed'

const SELECT = '*, house_models(slug, title_ar, title_fr), article:partner_articles(name, name_fr), project:housing_requests(work_kind, housing_type, city, desired_area_m2, floors, has_plan, linear_meters, space_kind, governorates(name_ar, name_fr))'

export async function getPartnerLeads(supplierId: string, tab: LeadTab | null, limit = 60): Promise<PartnerLead[]> {
  let q = sb().from('partner_leads').select(SELECT).eq('supplier_id', supplierId)
  if (tab) q = q.in('status', [...LEAD_TABS[tab]])
  const { data } = await q.order('created_at', { ascending: false }).limit(limit)
  type Row = Omit<PartnerLead, 'model' | 'cover'> & { house_models: PartnerLead['model'] }
  const rows = ((data ?? []) as unknown as Row[]).map(({ house_models, ...l }) => ({
    ...l,
    status: (l.status ?? 'new') as PartnerLead['status'],
    amount: l.amount === null || l.amount === undefined ? null : Number(l.amount),
    reply_price: l.reply_price === null || l.reply_price === undefined ? null : Number(l.reply_price),
    reply_delay_days: l.reply_delay_days ?? null,
    reply_note: l.reply_note ?? null,
    replied_at: l.replied_at ?? null,
    model: house_models ?? null,
    article: l.article ?? null,
  }))
  const covers = await articleCovers(rows.map((r) => r.article_id).filter((x): x is string => !!x))
  return rows.map((r) => ({ ...r, cover: r.article_id ? (covers.get(r.article_id) ?? null) : null }))
}

/** How many requests sit in each tab */
export async function countLeadTabs(supplierId: string): Promise<Record<LeadTab, number>> {
  const n = async (statuses: readonly string[]) => {
    const { count } = await sb().from('partner_leads').select('id', { count: 'exact', head: true }).eq('supplier_id', supplierId).in('status', [...statuses])
    return count ?? 0
  }
  const [a, b, c] = await Promise.all([n(LEAD_TABS.new), n(LEAD_TABS.replied), n(LEAD_TABS.closed)])
  return { new: a, replied: b, closed: c }
}

/** The first photo of each item (one read for the whole list) */
export async function articleCovers(ids: readonly string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  const unique = [...new Set(ids)]
  if (unique.length === 0) return out
  const { data } = await sb().from('partner_media').select('id, article_id, sort').in('article_id', unique).order('sort')
  for (const m of (data ?? []) as { id: string; article_id: string }[]) if (!out.has(m.article_id)) out.set(m.article_id, `/api/files/partner/${m.id}`)
  return out
}
