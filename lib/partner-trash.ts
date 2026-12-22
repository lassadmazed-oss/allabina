import 'server-only'
import { isUuid } from '@/lib/form'
import { sb } from '@/lib/supabase'

/**
 * سلّة الشركاء (09/12/2026، Saif: «نحب accès باش نفسخ الشركاء … فما حوايج دي تيست … باش نفسخو لي كونت»).
 * القراءات متاع الشاشات: الشركاء اللي تنجّم تختار منهم، اللي في السلّة، وشنوّة مربوط بكلّ واحد (partner_footprint في
 * القاعدة: الترحيلة 20270412180000).
 */

export const FOOTPRINT_COUNTS = [
  'articles',
  'photos',
  'catalogs',
  'branches',
  'works',
  'products',
  'prices',
  'subscriptions',
  'invoices',
  'invoices_paid',
  'leads',
  'followups',
  'posts',
  'choices',
  'models',
  'client_files',
  'crm',
] as const
export type FootprintCount = (typeof FOOTPRINT_COUNTS)[number]

export type PartnerFootprint = {
  counts: Record<FootprintCount, number>
  blockers: { purchases: number; missions: number; projects: number; estimates: number; metres: number; sent: number }
  /** الحرفاء (CIT-…) والمشاريع (PRJ-…) اللي ماسكينو: يتمسحو قبل */
  ties: string[]
}

export type AccountKind = 'supplier' | 'citizen' | 'staff' | 'none'

export type PartnerRow = {
  id: string
  ref: string
  company_name: string
  trade: string | null
  status: string
  created_at: string
  deleted_at: string | null
  user_id: string | null
  account: AccountKind
}

/** «مثال» في الاسم: الشركات اللي صنعتها اللَّبنة (content/exemples) */
export const isExample = (name: string) => name.includes('(مثال)')

/** هل الشريك ينجم يتمسح نهائيًا توّا؟ */
export const isBlocked = (f: PartnerFootprint | undefined) => !!f && Object.values(f.blockers).some((n) => n > 0)

/** الـids من الرابط (?ids=a&ids=b ولّا ?ids=a,b)، صالحين وبلا تكرار، 200 على الأكثر */
export function idsOf(raw: string | string[] | undefined): string[] {
  const list = (Array.isArray(raw) ? raw : raw ? [raw] : []).flatMap((x) => x.split(','))
  return [...new Set(list.map((x) => x.trim()).filter(isUuid))].slice(0, 200)
}

type Raw = { id: string; ref: string; company_name: string; trade: string | null; status: string; created_at: string; deleted_at: string | null; user_id: string | null; user: { kind: string } | null }

const COLUMNS = 'id, ref, company_name, trade, status, created_at, deleted_at, user_id, user:users!suppliers_user_id_fkey(kind)'

function rowOf(r: Raw): PartnerRow {
  const kind = r.user?.kind
  return {
    id: r.id,
    ref: r.ref,
    company_name: r.company_name,
    trade: r.trade,
    status: r.status,
    created_at: r.created_at,
    deleted_at: r.deleted_at,
    user_id: r.user_id,
    account: !r.user_id ? 'none' : kind === 'citizen' ? 'citizen' : kind === 'staff' ? 'staff' : 'supplier',
  }
}

/** الشركاء اللي موش في السلّة، الأجدد في الأوّل */
export async function getPartnersToPick(): Promise<PartnerRow[]> {
  const { data } = await sb().from('suppliers').select(COLUMNS).is('deleted_at', null).eq('is_house', false).order('created_at', { ascending: false }).limit(2000)
  return ((data ?? []) as unknown as Raw[]).map(rowOf)
}

/** اللي في السلّة، آخر واحد تحطّ في الأوّل */
export async function getTrashedPartners(): Promise<PartnerRow[]> {
  const { data } = await sb().from('suppliers').select(COLUMNS).not('deleted_at', 'is', null).order('deleted_at', { ascending: false }).limit(2000)
  return ((data ?? []) as unknown as Raw[]).map(rowOf)
}

export async function getPartnersByIds(ids: readonly string[]): Promise<PartnerRow[]> {
  if (ids.length === 0) return []
  const { data } = await sb().from('suppliers').select(COLUMNS).in('id', [...ids]).order('ref')
  return ((data ?? []) as unknown as Raw[]).map(rowOf)
}

export async function getFootprints(ids: readonly string[]): Promise<Map<string, PartnerFootprint>> {
  const out = new Map<string, PartnerFootprint>()
  if (ids.length === 0) return out
  const { data } = await sb().rpc('partner_footprint', { p_suppliers: [...ids] })
  for (const [id, f] of Object.entries((data ?? {}) as Record<string, PartnerFootprint>)) out.set(id, f)
  return out
}

/** الـids اللي لوحة الشركاء تخبّيهم: اللي في السلّة، و«اللَّبنة» متاع الإدارة (22/12/2026، موش شريك) */
export async function getTrashedIds(): Promise<Set<string>> {
  const { data } = await sb().from('suppliers').select('id').or('deleted_at.not.is.null,is_house.eq.true').limit(5000)
  return new Set(((data ?? []) as { id: string }[]).map((r) => r.id))
}
