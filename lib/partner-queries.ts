import 'server-only'
import { cache } from 'react'
import { isSpecialty, isTrade, type LaunchOffer, type Pack, type Trade } from '@/lib/partners'
import { sb } from '@/lib/supabase'

/**
 * قراءات الشركاء والباكات. من يظهر للعموم يُقرأ من النظرة `partner_directory`
 * وحدها: حساب مفعَّل + اشتراك جارٍ اليوم. لا صفحة تعيد كتابة هذا الشرط.
 */

const num = (v: unknown): number => Number(v ?? 0)

export const getPacks = cache(async (activeOnly = true): Promise<Pack[]> => {
  let query = sb().from('packs').select('code, name_ar, name_fr, monthly_price, max_photos, max_articles, shows_phone, featured, sort, is_active').order('sort')
  if (activeOnly) query = query.eq('is_active', true)
  const { data } = await query
  return ((data ?? []) as Pack[]).map((p) => ({ ...p, monthly_price: num(p.monthly_price) }))
})

export type PackSettings = {
  launch_slots: number
  launch_discount_rate: number
  launch_months: number
  vat_rate: number
  seller_name: string | null
  seller_tax_id: string | null
  seller_address: string | null
}

export const getPackSettings = cache(async (): Promise<PackSettings> => {
  const { data } = await sb().from('pack_settings').select('launch_slots, launch_discount_rate, launch_months, vat_rate, seller_name, seller_tax_id, seller_address').maybeSingle()
  return {
    launch_slots: num(data?.launch_slots ?? 100),
    launch_discount_rate: num(data?.launch_discount_rate),
    launch_months: num(data?.launch_months),
    vat_rate: num(data?.vat_rate ?? 19),
    seller_name: (data?.seller_name as string | null) ?? null,
    seller_tax_id: (data?.seller_tax_id as string | null) ?? null,
    seller_address: (data?.seller_address as string | null) ?? null,
  }
})

/** عرض الانطلاق: كم شريكاً أخذه إلى الآن */
export const getLaunchOffer = cache(async (): Promise<LaunchOffer> => {
  const [settings, { data }] = await Promise.all([getPackSettings(), sb().from('partner_subscriptions').select('supplier_id').eq('launch_offer', true)])
  const used = new Set(((data ?? []) as { supplier_id: string }[]).map((r) => r.supplier_id)).size
  return { slots: settings.launch_slots, used, rate: settings.launch_discount_rate, months: settings.launch_months }
})

export type PartnerCard = {
  supplier_id: string
  ref: string
  company_name: string
  trade: Trade
  presentation: string | null
  governorate_code: string | null
  address: string | null
  website: string | null
  phone: string | null
  pack_code: string
  featured: boolean
  max_photos: number
  max_articles: number
  ends_on: string
  /** للمعماري: ما يتقنه، سنوات خبرته، ورقم ترسيمه بالهيئة */
  specialties: string[]
  experience_years: number | null
  order_number: string | null
  /** شعاره (صورة واحدة، خارج معرض أعماله) */
  logo_media_id: string | null
  /** أوّل صورة — واجهة البطاقة */
  cover: string | null
}

const DIRECTORY = 'supplier_id, ref, company_name, trade, presentation, governorate_code, address, website, phone, pack_code, featured, max_photos, max_articles, pack_sort, ends_on, specialties, experience_years, order_number, logo_media_id'

async function withCovers(rows: Omit<PartnerCard, 'cover'>[]): Promise<PartnerCard[]> {
  if (rows.length === 0) return []
  const { data } = await sb()
    .from('partner_media')
    .select('id, supplier_id, sort, created_at')
    .in(
      'supplier_id',
      rows.map((r) => r.supplier_id)
    )
    .is('article_id', null)
    .eq('is_logo', false)
    .order('sort')
    .order('created_at')
  const first = new Map<string, string>()
  for (const m of (data ?? []) as { id: string; supplier_id: string }[]) if (!first.has(m.supplier_id)) first.set(m.supplier_id, m.id)
  return rows.map((r) => ({ ...r, cover: first.get(r.supplier_id) ?? null }))
}

/** الدليل العمومي: المميَّز أوّلاً، ثمّ الباك الأعلى، ثمّ الاسم */
export async function getDirectory(filter: { trade?: string; governorate?: string; specialty?: string } = {}): Promise<PartnerCard[]> {
  let query = sb().from('partner_directory').select(DIRECTORY)
  if (filter.trade && isTrade(filter.trade)) query = query.eq('trade', filter.trade)
  if (filter.specialty && isSpecialty(filter.specialty)) query = query.contains('specialties', [filter.specialty])
  if (filter.governorate) query = query.eq('governorate_code', filter.governorate)
  const { data } = await query.order('featured', { ascending: false }).order('pack_sort', { ascending: false }).order('company_name').limit(300)
  return withCovers((data ?? []) as unknown as Omit<PartnerCard, 'cover'>[])
}

export type PartnerMedia = { id: string; caption: string | null; sort: number }

/** شريكٌ ظاهر للعموم، بمرجعه. غير الظاهر = غير موجود */
export async function getVisiblePartner(ref: string): Promise<(PartnerCard & { media: PartnerMedia[] }) | null> {
  const { data } = await sb().from('partner_directory').select(DIRECTORY).eq('ref', ref).maybeSingle()
  if (!data) return null
  const row = data as unknown as Omit<PartnerCard, 'cover'>
  const media = await getPartnerMedia(row.supplier_id, row.max_photos)
  return { ...row, cover: media[0]?.id ?? null, media }
}

/** صور الشريك (غير صور القطع). `limit`: ما يسمح به باكه — الزائد محفوظ ولا يُعرض */
export async function getPartnerMedia(supplierId: string, limit?: number): Promise<PartnerMedia[]> {
  let query = sb().from('partner_media').select('id, caption, sort').eq('supplier_id', supplierId).is('article_id', null).eq('is_logo', false).order('sort').order('created_at')
  if (limit !== undefined) query = query.limit(limit)
  const { data } = await query
  return (data ?? []) as PartnerMedia[]
}

export type Subscription = {
  id: string
  pack_code: string
  starts_on: string
  ends_on: string
  months: number
  monthly_price: number
  launch_offer: boolean
  discount_rate: number
  discount_months: number
  status: string
  cancel_reason: string | null
  created_at: string
}

export async function getSubscriptions(supplierId: string): Promise<Subscription[]> {
  const { data } = await sb()
    .from('partner_subscriptions')
    .select('id, pack_code, starts_on, ends_on, months, monthly_price, launch_offer, discount_rate, discount_months, status, cancel_reason, created_at')
    .eq('supplier_id', supplierId)
    .order('starts_on', { ascending: false })
  return ((data ?? []) as Subscription[]).map((s) => ({ ...s, monthly_price: num(s.monthly_price), discount_rate: num(s.discount_rate) }))
}

export type PackInvoice = {
  id: string
  ref: string
  subscription_id: string
  supplier_id: string
  issued_on: string
  pack_name_ar: string
  pack_name_fr: string
  months: number
  monthly_price: number
  discount_amount: number
  amount_ht: number
  vat_rate: number
  amount_vat: number
  amount_ttc: number
  status: 'issued' | 'paid' | 'cancelled'
  paid_on: string | null
  payment_method: string | null
  payment_note: string | null
  cancel_reason: string | null
  suppliers?: { ref: string; company_name: string; tax_id: string | null; address: string | null; governorate_code: string | null } | null
  partner_subscriptions?: { starts_on: string; ends_on: string; launch_offer: boolean; discount_rate: number; discount_months: number } | null
}

const INVOICE =
  'id, ref, subscription_id, supplier_id, issued_on, pack_name_ar, pack_name_fr, months, monthly_price, discount_amount, amount_ht, vat_rate, amount_vat, amount_ttc, status, paid_on, payment_method, payment_note, cancel_reason'

const toInvoice = (r: PackInvoice): PackInvoice => ({
  ...r,
  monthly_price: num(r.monthly_price),
  discount_amount: num(r.discount_amount),
  amount_ht: num(r.amount_ht),
  vat_rate: num(r.vat_rate),
  amount_vat: num(r.amount_vat),
  amount_ttc: num(r.amount_ttc),
})

export async function getInvoices(filter: { supplierId?: string; status?: string } = {}): Promise<PackInvoice[]> {
  let query = sb().from('pack_invoices').select(`${INVOICE}, suppliers(ref, company_name, tax_id, address, governorate_code)`)
  if (filter.supplierId) query = query.eq('supplier_id', filter.supplierId)
  if (filter.status) query = query.eq('status', filter.status)
  const { data } = await query.order('created_at', { ascending: false }).limit(300)
  return ((data ?? []) as unknown as PackInvoice[]).map(toInvoice)
}

export async function getInvoice(id: string): Promise<PackInvoice | null> {
  const { data } = await sb()
    .from('pack_invoices')
    .select(`${INVOICE}, suppliers(ref, company_name, tax_id, address, governorate_code), partner_subscriptions(starts_on, ends_on, launch_offer, discount_rate, discount_months)`)
    .eq('id', id)
    .maybeSingle()
  return data ? toInvoice(data as unknown as PackInvoice) : null
}

export type Lead = {
  id: string
  full_name: string
  phone: string
  message: string | null
  status: string
  created_at: string
  article_id?: string | null
  kind: string
  amount: number | null
  duration_years: number | null
  /** التصميم الذي سُئل عنه المعماري */
  model: { slug: string; title_ar: string; title_fr: string } | null
}

export async function getLeads(supplierId: string): Promise<Lead[]> {
  const { data } = await sb()
    .from('partner_leads')
    .select('id, full_name, phone, message, status, created_at, kind, amount, duration_years, house_models(slug, title_ar, title_fr)')
    .eq('supplier_id', supplierId)
    .order('created_at', { ascending: false })
    .limit(200)
  type Row = Omit<Lead, 'model'> & { house_models: Lead['model'] }
  return ((data ?? []) as unknown as Row[]).map(({ house_models, ...l }) => ({ ...l, amount: l.amount === null ? null : Number(l.amount), model: house_models ?? null }))
}

/** شعار شريكٍ كما يراه هو في فضائه (ظاهراً كان أو لا) */
export async function getMyLogo(supplierId: string): Promise<string | null> {
  const { data } = await sb().from('partner_media').select('id').eq('supplier_id', supplierId).eq('is_logo', true).maybeSingle()
  return (data?.id as string | undefined) ?? null
}

/** شركاء ظاهرون بمعرّفاتهم — لنسبة تصميمٍ إلى صاحبه برابط صفحته وشعاره */
export async function getVisibleByIds(ids: readonly string[]): Promise<Map<string, { ref: string; company_name: string; logo_media_id: string | null }>> {
  const out = new Map<string, { ref: string; company_name: string; logo_media_id: string | null }>()
  if (ids.length === 0) return out
  const { data } = await sb().from('partner_directory').select('supplier_id, ref, company_name, logo_media_id').in('supplier_id', [...new Set(ids)])
  for (const r of (data ?? []) as { supplier_id: string; ref: string; company_name: string; logo_media_id: string | null }[]) out.set(r.supplier_id, r)
  return out
}

export async function countNewLeads(supplierId: string): Promise<number> {
  const { count } = await sb().from('partner_leads').select('id', { count: 'exact', head: true }).eq('supplier_id', supplierId).eq('status', 'new')
  return count ?? 0
}

/** الباك الجاري لشريك، أو null — من النظرة نفسها التي تقرّر الظهور */
export async function getRunningPack(supplierId: string): Promise<{ pack_code: string; max_photos: number; max_articles: number; ends_on: string } | null> {
  const { data } = await sb().from('partner_directory').select('pack_code, max_photos, max_articles, ends_on').eq('supplier_id', supplierId).maybeSingle()
  return (data as { pack_code: string; max_photos: number; max_articles: number; ends_on: string } | null) ?? null
}
