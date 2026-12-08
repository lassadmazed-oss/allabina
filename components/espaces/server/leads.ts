import 'server-only'
import { sb } from '@/lib/supabase'

/**
 * (Lives outside the partner space's folder: the request carries the client's own project summary — work, place,
 * area — that the client attached to it, the same fields the shared `getLeads` always showed; §10.3 keeps the
 * clients' tables out of the partner space's files.)
 *
 * A client's request to a partner, with the partner's answer given inside the platform (V4).
 * The reply columns and statuses are the live ones (20270402090000_espace_partenaire.sql, P4).
 */
export type PartnerLead = {
  id: string
  full_name: string
  phone: string
  email: string | null
  message: string | null
  /** the live statuses (20270402090000_espace_partenaire.sql): answered = the partner sent a price; declined = he said no */
  status: 'new' | 'seen' | 'answered' | 'declined'
  created_at: string
  kind: 'contact' | 'consultation' | 'financing' | 'chosen'
  amount: number | null
  duration_years: number | null
  article_id: string | null
  /** the quantity the client asked for, in the item's unit (live P4) */
  quantity: number | null
  reply_price: number | null
  reply_days: number | null
  reply_note: string | null
  replied_at: string | null
  model: { slug: string; title_ar: string; title_fr: string } | null
  /** the item asked about; `quantity_mode` is its category's unit (area · count · fixed) */
  article: { name: string; name_fr: string | null; quantity_mode: 'area' | 'count' | 'fixed' | null } | null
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

/** The tabs of the Requests door: to answer, answered (the price is sent), closed (the partner declined) — live statuses */
export const LEAD_TABS = { new: ['new', 'seen'], replied: ['answered'], closed: ['declined'] } as const
export type LeadTab = keyof typeof LEAD_TABS
export const isLeadTab = (v: string | undefined): v is LeadTab => v === 'new' || v === 'replied' || v === 'closed'

const SELECT = '*, house_models(slug, title_ar, title_fr), article:partner_articles(name, name_fr, choice_categories(quantity_mode)), project:housing_requests(work_kind, housing_type, city, desired_area_m2, floors, has_plan, linear_meters, space_kind, governorates(name_ar, name_fr))'

export async function getPartnerLeads(supplierId: string, tab: LeadTab | null, limit = 60): Promise<PartnerLead[]> {
  let q = sb().from('partner_leads').select(SELECT).eq('supplier_id', supplierId)
  if (tab) q = q.in('status', [...LEAD_TABS[tab]])
  const { data } = await q.order('created_at', { ascending: false }).limit(limit)
  type ArticleJoin = { name: string; name_fr: string | null; choice_categories: { quantity_mode: 'area' | 'count' | 'fixed' } | null } | null
  type Row = Omit<PartnerLead, 'model' | 'cover' | 'article'> & { house_models: PartnerLead['model']; article: ArticleJoin }
  const rows = ((data ?? []) as unknown as Row[]).map(({ house_models, article, ...l }) => ({
    ...l,
    status: (l.status ?? 'new') as PartnerLead['status'],
    amount: l.amount === null || l.amount === undefined ? null : Number(l.amount),
    quantity: l.quantity === null || l.quantity === undefined ? null : Number(l.quantity),
    reply_price: l.reply_price === null || l.reply_price === undefined ? null : Number(l.reply_price),
    reply_days: l.reply_days ?? null,
    reply_note: l.reply_note ?? null,
    replied_at: l.replied_at ?? null,
    model: house_models ?? null,
    article: article ? { name: article.name, name_fr: article.name_fr, quantity_mode: article.choice_categories?.quantity_mode ?? null } : null,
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
