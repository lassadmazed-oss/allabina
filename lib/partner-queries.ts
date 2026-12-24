import 'server-only'
import { cache } from 'react'
import { todayIso } from '@/lib/form'
import { FREE_ARTICLES } from '@/lib/choices'
import { limitOf, queryLimit, readLimits } from '@/lib/pack-limits'
import { ARCHITECT_TRADES, FREE_PHOTOS, daysBetween, isTrialCode, followupOf, isRunning, isSpecialty, isTrade, packFits, renewalOf, tradeHasBranches, type FollowupKind, type LaunchOffer, type Pack, type Renewal, type Trade } from '@/lib/partners'
import { sb } from '@/lib/supabase'

/**
 * قراءات الشركاء والباكات. من يظهر للعموم يُقرأ من النظرة `partner_directory`
 * وحدها: حساب مفعَّل + اشتراك جارٍ اليوم. لا صفحة تعيد كتابة هذا الشرط.
 */

const num = (v: unknown): number => Number(v ?? 0)

export const getPacks = cache(async (activeOnly = true): Promise<Pack[]> => {
  let query = sb()
    .from('packs')
    .select('code, name_ar, name_fr, monthly_price, annual_price, sells_monthly, sells_annual, max_photos, max_articles, shows_phone, featured, sort, is_active, is_free, trades, has_banner, audience, max_catalogs, max_article_photos, max_ref_projects, max_collections, max_projects, max_project_photos, service_ar, service_fr, price_on_request, welcome_free_months, branches_included, branch_monthly_price, free_cards, is_trial')
    .order('sort')
  if (activeOnly) query = query.eq('is_active', true)
  const { data } = await query
  return ((data ?? []) as Pack[]).map((p) => ({
    ...p,
    monthly_price: num(p.monthly_price),
    annual_price: p.annual_price === null || p.annual_price === undefined ? null : num(p.annual_price),
    sells_monthly: p.sells_monthly !== false,
    sells_annual: p.sells_annual !== false,
    is_free: !!p.is_free,
    is_trial: !!p.is_trial,
    trades: p.trades && p.trades.length > 0 ? p.trades : null,
    has_banner: !!p.has_banner,
    audience: p.audience ?? 'supplier',
    // the four limits a pack may lift: NULL = unlimited → Infinity (lib/pack-limits.ts, owner 10/12/2026)
    max_photos: limitOf(p.max_photos),
    max_articles: limitOf(p.max_articles),
    max_catalogs: limitOf(p.max_catalogs),
    max_article_photos: limitOf(p.max_article_photos),
    // owner 10/12/2026: the welcome months, and the pack's own branches (null price = none more)
    welcome_free_months: num(p.welcome_free_months),
    branches_included: num(p.branches_included),
    free_cards: num(p.free_cards),
    branch_monthly_price: p.branch_monthly_price === null || p.branch_monthly_price === undefined ? null : num(p.branch_monthly_price),
    max_ref_projects: num(p.max_ref_projects),
    max_collections: num(p.max_collections),
    max_projects: num(p.max_projects),
    max_project_photos: p.max_project_photos == null ? 8 : num(p.max_project_photos),
    service_ar: p.service_ar ?? null,
    service_fr: p.service_fr ?? null,
    price_on_request: !!p.price_on_request,
  }))
})

export type PackSettings = {
  launch_slots: number
  launch_discount_rate: number
  launch_months: number
  vat_rate: number
  seller_name: string | null
  seller_tax_id: string | null
  seller_address: string | null
  /** تخفيض الاشتراك السنوي (%): صفر = لا تخفيض ولا إعلان */
  annual_discount_rate: number
  /** كم يوماً قبل نهاية الاشتراك يُنبَّه الشريك والفريق */
  renewal_notice_days: number
  /** زرّ إيقاف الإيميل: مطفأً تُسجَّل الرسائل ولا تُبعث */
  emails_enabled: boolean
  /** بريد الفريق: تصله التنبيهات، وإليه يجيب الشريك */
  team_email: string | null
  /** بلا باك: كم قطعة في الكاتالوج وكم صورة في الصفحة (30/11/2026، يتبدّلو من الإدارة) */
  free_articles: number
  free_photos: number
  /** «التجربة 3 شهور» (14/12/2026): مدّتها بالشهر، 0 = ما فمّاش تجربة */
  trial_months: number
  /** الخصم من المورد على الفاتورة (%) والسقف بالأداء (04/12/2026، منصّة «تاج»): نسبة صفر = بلا سطر */
  withholding_rate: number
  withholding_threshold: number
  /** الفروع (04/12/2026): كم فرع في الباك مع المقرّ الرئيسي، وسوم كلّ فرع زايد في الشهر (فارغ = بلاش) */
  branches_included: number
  branch_monthly_price: number | null
}

export const getPackSettings = cache(async (): Promise<PackSettings> => {
  const { data } = await sb().from('pack_settings').select('launch_slots, launch_discount_rate, launch_months, vat_rate, seller_name, seller_tax_id, seller_address, annual_discount_rate, renewal_notice_days, emails_enabled, team_email, branches_included, branch_monthly_price, free_articles, free_photos, withholding_rate, withholding_threshold, trial_months').maybeSingle()
  return {
    launch_slots: num(data?.launch_slots ?? 100),
    launch_discount_rate: num(data?.launch_discount_rate),
    launch_months: num(data?.launch_months),
    vat_rate: num(data?.vat_rate ?? 19),
    seller_name: (data?.seller_name as string | null) ?? null,
    seller_tax_id: (data?.seller_tax_id as string | null) ?? null,
    seller_address: (data?.seller_address as string | null) ?? null,
    annual_discount_rate: num(data?.annual_discount_rate),
    renewal_notice_days: num(data?.renewal_notice_days ?? 30),
    emails_enabled: data?.emails_enabled !== false,
    team_email: (data?.team_email as string | null) ?? null,
    free_articles: num(data?.free_articles ?? FREE_ARTICLES),
    free_photos: num(data?.free_photos ?? FREE_PHOTOS),
    trial_months: num(data?.trial_months ?? 3),
    withholding_rate: num(data?.withholding_rate ?? 1),
    withholding_threshold: num(data?.withholding_threshold ?? 1000),
    branches_included: num(data?.branches_included ?? 1),
    branch_monthly_price: data?.branch_monthly_price == null ? null : num(data.branch_monthly_price),
  }
})

/** ولايات فروع كلّ شركة (البحث بالولاية، 04/12/2026): الحريف يلقى الشركة بولاية أيّ فرع من فروعها */
export async function getBranchZones(supplierIds: readonly string[]): Promise<Map<string, string[]>> {
  const zones = new Map<string, string[]>()
  if (supplierIds.length === 0) return zones
  const { data } = await sb().from('partner_branches').select('supplier_id, governorate_code').in('supplier_id', [...supplierIds]).not('governorate_code', 'is', null)
  for (const row of data ?? []) {
    const list = zones.get(row.supplier_id as string) ?? []
    if (!list.includes(row.governorate_code as string)) list.push(row.governorate_code as string)
    zones.set(row.supplier_id as string, list)
  }
  return zones
}

/** عدد فروع كلّ شركة (للفوترة: قبول طلب باك) */
export async function getBranchCounts(supplierIds: string[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>()
  if (supplierIds.length === 0) return counts
  const { data } = await sb().from('partner_branches').select('supplier_id').in('supplier_id', supplierIds)
  for (const row of data ?? []) counts.set(row.supplier_id as string, (counts.get(row.supplier_id as string) ?? 0) + 1)
  return counts
}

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
  /** null على المستوى المجّاني: لا اشتراك، فلا نهاية */
  ends_on: string | null
  is_free: boolean
  /** للمعماري: ما يتقنه، سنوات خبرته، ورقم ترسيمه بالهيئة */
  specialties: string[]
  experience_years: number | null
  order_number: string | null
  /** شعاره (صورة واحدة، خارج معرض أعماله) */
  logo_media_id: string | null
  /** أوّل صورة — واجهة البطاقة */
  cover: string | null
  /** صفحة الشركة (23/11/2026): سطر تحت الاسم، كلمات تعرّفها، أوقات العمل، ورابط خريطتها */
  tagline: string | null
  tags: string[]
  opening_hours: string | null
  maps_url: string | null
  /** النسخة الفرنسية (04/12/2026): فارغة = الصفحة الفرنسية تعرض الأصل — lib/french-text.ts */
  company_name_fr: string | null
  tagline_fr: string | null
  presentation_fr: string | null
  /** «شركاء اللّبنة» (05/12/2026): بلاصة المقرّ على الخريطة — الزوز ولّا لا */
  lat: number | null
  lng: number | null
  /** امتياز لحرفاء اللّبنة (تكتبو الإدارة برك): سطر قصير للبطاقة، والشرح لصفحة الشركة */
  perk_label: string | null
  perk_text: string | null
  perk_label_fr: string | null
  perk_text_fr: string | null
  /**
   * «شريك اللَّبنة» (24/12/2026): الفريق ثبّتو في الفوق — الأوّل في كلّ قائمة شركاء، وبطاقتو بشريطة «✓ شريك اللَّبنة».
   * null = موش مثبّت. يتبدّل كان من ملفّ الشريك في الإدارة (pinSupplierAction)، موش كيف «موثّق».
   */
  pinned_at?: string | null
  /** خدمات المعماري وطريقة التوريد للمزوّد + حدود الباك الموسّعة */
  mission_types?: string[]
  availability?: string | null
  supply_mode?: string | null
  max_catalogs?: number
  max_article_photos?: number
  max_ref_projects?: number
  max_collections?: number
  max_projects?: number
  max_project_photos?: number
}

/** فرعٌ من فروع الشريك: مقرّ ثانٍ، معرض، مخزن… */
export type PartnerBranch = { id: string; label: string; address: string | null; governorate_code: string | null; phone: string | null; opening_hours: string | null; maps_url: string | null; sort: number }

const DIRECTORY_BASE = 'supplier_id, ref, company_name, trade, presentation, governorate_code, address, website, phone, pack_code, featured, max_photos, max_articles, pack_sort, ends_on, is_free, specialties, experience_years, order_number, logo_media_id, tagline, tags, opening_hours, maps_url, company_name_fr, tagline_fr, presentation_fr, lat, lng, perk_label, perk_text, perk_label_fr, perk_text_fr, pinned_at'
const DIRECTORY = `${DIRECTORY_BASE}, mission_types, availability, supply_mode, max_catalogs, max_article_photos, max_ref_projects, max_collections, max_projects, max_project_photos`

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
    .is('project_id', null)
    .eq('is_logo', false)
    .order('sort')
    .order('created_at')
  const first = new Map<string, string>()
  for (const m of (data ?? []) as { id: string; supplier_id: string }[]) if (!first.has(m.supplier_id)) first.set(m.supplier_id, m.id)
  return rows.map((r) => ({ ...withPlace(r), tags: r.tags ?? [], cover: first.get(r.supplier_id) ?? null }))
}

const coord = (v: unknown): number | null => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))

/**
 * البلاصة والامتياز كما يلزم: الأرقام أرقام (numeric ينجم يجي نصّ)، والدبّوس الزوز ولّا لا. سطر قديم من الحفظ
 * (قبل الترحيل 20270326090000_shuraka) ما فيهش الخانات: يرجعو null.
 */
function withPlace<T extends Partial<Pick<PartnerCard, 'lat' | 'lng' | 'perk_label' | 'perk_text' | 'perk_label_fr' | 'perk_text_fr'>>>(row: T): T & Pick<PartnerCard, 'lat' | 'lng' | 'perk_label' | 'perk_text' | 'perk_label_fr' | 'perk_text_fr'> {
  const lat = coord(row.lat)
  const lng = coord(row.lng)
  const both = lat !== null && lng !== null
  return {
    // a pack's limits: NULL = unlimited → Infinity (lib/pack-limits.ts)
    ...readLimits(row),
    lat: both ? lat : null,
    lng: both ? lng : null,
    perk_label: row.perk_label ?? null,
    perk_text: row.perk_text ?? null,
    perk_label_fr: row.perk_label_fr ?? null,
    perk_text_fr: row.perk_text_fr ?? null,
  }
}

/** الدليل العمومي: «شريك اللَّبنة» أوّلاً (بالدور اللي تثبّتو بيه)، ثمّ المميَّز، ثمّ الباك الأعلى، ثمّ الاسم */
export async function getDirectory(filter: { trade?: string; governorate?: string; specialty?: string } = {}): Promise<PartnerCard[]> {
  // «اللَّبنة» متاع الإدارة (22/12/2026) موش شريك: منتوجاتها في الكاتالوج برك
  let query = sb().from('partner_directory').select(DIRECTORY).eq('is_house', false)
  if (filter.trade && isTrade(filter.trade)) query = query.eq('trade', filter.trade)
  if (filter.specialty && isSpecialty(filter.specialty)) query = query.contains('specialties', [filter.specialty])
  if (filter.governorate) query = query.eq('governorate_code', filter.governorate)
  const { data } = await query
    .order('pinned_at', { ascending: true, nullsFirst: false })
    .order('featured', { ascending: false })
    .order('pack_sort', { ascending: false })
    .order('company_name')
    .limit(300)
  return withCovers((data ?? []) as unknown as Omit<PartnerCard, 'cover'>[])
}

export type PartnerMedia = { id: string; caption: string | null; sort: number }

/** شريكٌ ظاهر للعموم، بمرجعه. غير الظاهر = غير موجود */
export async function getVisiblePartner(ref: string): Promise<(PartnerCard & { media: PartnerMedia[]; branches: PartnerBranch[] }) | null> {
  const { data, error } = await sb().from('partner_directory').select(DIRECTORY).eq('ref', ref).eq('is_house', false).maybeSingle()
  // قراءة فشلت ≠ شريك موش موجود (أوديت 05/12/2026 العشية): ترمي، باش الصفحة القديمة تقعد وما يتحفظش 404
  if (error) throw new Error(`partner_directory: ${error.code ?? 'read failed'}`)
  if (!data) return null
  const row = withPlace(data as unknown as Omit<PartnerCard, 'cover'>)
  // الفروع للشركات والبنوك برك (04/12/2026): فروع معماري قديمة تقعد محفوظة وما تظهرش
  const [media, branches] = await Promise.all([
    getPartnerMedia(row.supplier_id, row.max_photos),
    tradeHasBranches(row.trade) ? getPartnerBranches(row.supplier_id) : Promise.resolve([] as PartnerBranch[]),
  ])
  // هاتف الفرع يتبع هاتف الشريك: الباك الذي لا يُظهر رقمه لا يُظهر أرقام فروعه
  const shown = row.phone ? branches : branches.map((b) => ({ ...b, phone: null }))
  return { ...row, tags: row.tags ?? [], cover: media[0]?.id ?? null, media, branches: shown }
}

/** فروع الشريك، بترتيبها. للصفحة العمومية (بعد فحص الظهور) ولفضائه هو */
export async function getPartnerBranches(supplierId: string): Promise<PartnerBranch[]> {
  const { data } = await sb().from('partner_branches').select('id, label, address, governorate_code, phone, opening_hours, maps_url, sort').eq('supplier_id', supplierId).order('sort').order('created_at')
  return (data ?? []) as PartnerBranch[]
}

/**
 * أوّل صور كلّ شريك (غير الشعار وصور القطع والمشاريع)، بنفس ترتيب صفحتو — «من خدمة شركائنا» في /partenaires
 * (09/12/2026): البطاقة تاخذ الأولى، والشريط ياخذ صورة أخرى كي تكون. `per`: كم صورة لكلّ شريك على الأكثر.
 */
export async function getGalleryHeads(supplierIds: readonly string[], per = 2): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>()
  if (supplierIds.length === 0) return out
  const { data } = await sb()
    .from('partner_media')
    .select('id, supplier_id')
    .in('supplier_id', [...supplierIds])
    .is('article_id', null)
    .is('project_id', null)
    .eq('is_logo', false)
    .order('sort')
    .order('created_at')
  for (const m of (data ?? []) as { id: string; supplier_id: string }[]) {
    const list = out.get(m.supplier_id) ?? []
    if (list.length < per) out.set(m.supplier_id, [...list, m.id])
  }
  return out
}

/** صور الشريك (غير صور القطع والمشاريع). `limit`: ما يسمح به باكه — الزائد محفوظ ولا يُعرض */
export async function getPartnerMedia(supplierId: string, limit?: number): Promise<PartnerMedia[]> {
  let query = sb().from('partner_media').select('id, caption, sort').eq('supplier_id', supplierId).is('article_id', null).is('project_id', null).eq('is_logo', false).order('sort').order('created_at')
  const n = queryLimit(limit) // an unlimited pack (Infinity): all of them
  if (n !== undefined) query = query.limit(n)
  const { data } = await query
  return (data ?? []) as PartnerMedia[]
}

export type Subscription = {
  id: string
  pack_code: string
  starts_on: string
  ends_on: string
  months: number
  /** owner 10/12/2026: the welcome months, after the paid ones (ends_on counts them) */
  free_months: number
  monthly_price: number
  launch_offer: boolean
  discount_rate: number
  discount_months: number
  /** ثمن العام اللي تطبّق (اشتراك بالعام بثمنه المكتوب)؛ null غير ذلك */
  annual_price: number | null
  status: string
  cancel_reason: string | null
  created_at: string
  /** «3 شهور بلاش» (19/12/2026): months given by the team, with no invoice */
  is_gift: boolean
}

export async function getSubscriptions(supplierId: string): Promise<Subscription[]> {
  const { data } = await sb()
    .from('partner_subscriptions')
    .select('id, pack_code, starts_on, ends_on, months, free_months, monthly_price, launch_offer, discount_rate, discount_months, annual_price, status, cancel_reason, created_at, is_gift')
    .eq('supplier_id', supplierId)
    .order('starts_on', { ascending: false })
  return ((data ?? []) as Subscription[]).map((s) => ({ ...s, free_months: num(s.free_months), monthly_price: num(s.monthly_price), discount_rate: num(s.discount_rate), annual_price: s.annual_price === null ? null : num(s.annual_price), is_gift: s.is_gift === true }))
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
  /** owner 10/12/2026: the welcome months, a line at 0 on the paper (toInvoice always sets it) */
  free_months?: number
  monthly_price: number
  discount_amount: number
  /** الفروع الزايدة على الباك (04/12/2026): العدد، سوم الواحد في الشهر، والمبلغ */
  extra_branches: number
  branch_monthly_price: number
  branches_amount: number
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
  partner_subscriptions?: { starts_on: string; ends_on: string; launch_offer: boolean; discount_rate: number; discount_months: number; annual_price: number | null } | null
}

const INVOICE =
  'id, ref, subscription_id, supplier_id, issued_on, pack_name_ar, pack_name_fr, months, free_months, monthly_price, discount_amount, extra_branches, branch_monthly_price, branches_amount, amount_ht, vat_rate, amount_vat, amount_ttc, status, paid_on, payment_method, payment_note, cancel_reason'

const toInvoice = (r: PackInvoice): PackInvoice => ({
  ...r,
  free_months: num(r.free_months),
  monthly_price: num(r.monthly_price),
  discount_amount: num(r.discount_amount),
  extra_branches: num(r.extra_branches),
  branch_monthly_price: num(r.branch_monthly_price),
  branches_amount: num(r.branches_amount),
  amount_ht: num(r.amount_ht),
  vat_rate: num(r.vat_rate),
  amount_vat: num(r.amount_vat),
  amount_ttc: num(r.amount_ttc),
})

/** أوّل يوم من الشهر الموالي لـ«YYYY-MM» */
const nextMonth = (month: string): string => {
  const y = Number(month.slice(0, 4))
  const mo = Number(month.slice(5, 7))
  return mo === 12 ? `${y + 1}-01-01` : `${y}-${String(mo + 1).padStart(2, '0')}-01`
}
export const isMonth = (v: string | null | undefined): v is string => /^\d{4}-(0[1-9]|1[0-2])$/.test(v ?? '')

/**
 * الفواتير: لشريك، بحالة، لشهر إصدار («YYYY-MM»)، وببحث في رقم الفاتورة واسم الشريك ومرجعه.
 * مع كلّ فاتورة مدّة اشتراكها (للمحاسب: من … إلى).
 */
export async function getInvoices(filter: { supplierId?: string; status?: string; month?: string; q?: string; limit?: number } = {}): Promise<PackInvoice[]> {
  let query = sb().from('pack_invoices').select(`${INVOICE}, suppliers(ref, company_name, tax_id, address, governorate_code), partner_subscriptions(starts_on, ends_on, launch_offer, discount_rate, discount_months, annual_price)`)
  if (filter.supplierId) query = query.eq('supplier_id', filter.supplierId)
  if (filter.status) query = query.eq('status', filter.status)
  if (isMonth(filter.month)) query = query.gte('issued_on', `${filter.month}-01`).lt('issued_on', nextMonth(filter.month))
  const { data } = await query.order('issued_on', { ascending: false }).order('created_at', { ascending: false }).limit(filter.limit ?? 300)
  const rows = ((data ?? []) as unknown as PackInvoice[]).map(toInvoice)
  const q = (filter.q ?? '').trim().toLowerCase()
  return q ? rows.filter((i) => [i.ref, i.suppliers?.company_name, i.suppliers?.ref, i.suppliers?.tax_id].some((v) => (v ?? '').toLowerCase().includes(q))) : rows
}

/** الشركاء اللي عندهم فاتورة باك، بالاسم — لقائمة «كشف حساب الشريك» (04/12/2026) */
export async function getInvoicedPartners(): Promise<{ id: string; ref: string; company_name: string }[]> {
  const { data } = await sb().from('pack_invoices').select('supplier_id, suppliers(ref, company_name)').limit(5000)
  const seen = new Map<string, { id: string; ref: string; company_name: string }>()
  for (const r of (data ?? []) as unknown as { supplier_id: string; suppliers: { ref: string; company_name: string } | null }[]) {
    if (!seen.has(r.supplier_id)) seen.set(r.supplier_id, { id: r.supplier_id, ref: r.suppliers?.ref ?? '', company_name: r.suppliers?.company_name ?? '—' })
  }
  return [...seen.values()].sort((a, b) => a.company_name.localeCompare(b.company_name, 'ar'))
}

/** الأشهر اللي فيها فواتير، الأحدث أوّلاً — لقائمة الترشيح */
export async function getInvoiceMonths(): Promise<string[]> {
  const { data } = await sb().from('pack_invoices').select('issued_on').order('issued_on', { ascending: false }).limit(5000)
  return [...new Set(((data ?? []) as { issued_on: string }[]).map((r) => r.issued_on.slice(0, 7)))]
}

export async function getInvoice(id: string): Promise<PackInvoice | null> {
  const { data } = await sb()
    .from('pack_invoices')
    .select(`${INVOICE}, suppliers(ref, company_name, tax_id, address, governorate_code), partner_subscriptions(starts_on, ends_on, launch_offer, discount_rate, discount_months, annual_price)`)
    .eq('id', id)
    .maybeSingle()
  return data ? toInvoice(data as unknown as PackInvoice) : null
}

export type Lead = {
  id: string
  full_name: string
  phone: string
  /** إيميل الحريف (الديفي مباشرة للشركة، 04/12/2026): الطلبات القديمة ما فيهاش */
  email: string | null
  message: string | null
  status: string
  created_at: string
  article_id?: string | null
  kind: string
  amount: number | null
  duration_years: number | null
  /** التصميم الذي سُئل عنه المعماري */
  model: { slug: string; title_ar: string; title_fr: string } | null
  /** حريف اختاره معمارياً في مطلبه (21/11/2026): ملخّص المشروع، بلا قدّاش عنده */
  project?: { work_kind: string; housing_type: string; city: string | null; desired_area_m2: number | null; floors: number | null; has_plan: boolean | null; linear_meters: number | null; space_kind: string | null; governorates: { name_ar: string; name_fr: string } | null } | null
}

/**
 * طلبات الحرفاء لشريك، بالتليفون والإيميل. الديفي مباشرة للشركة (04/12/2026): كلّ الشركات تاخذ تفاصيل الحريف كيف
 * المعماريين والبنوك — قبل كان المزوّد ما ياخذش التليفون (21/11/2026).
 */
export async function getLeads(supplierId: string): Promise<Lead[]> {
  const { data } = await sb()
    .from('partner_leads')
    .select('id, full_name, phone, email, message, status, created_at, kind, amount, duration_years, house_models(slug, title_ar, title_fr), project:housing_requests(work_kind, housing_type, city, desired_area_m2, floors, has_plan, linear_meters, space_kind, governorates(name_ar, name_fr))')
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

/**
 * عدد طلبات الحرفاء لشركة، للإدارة (04/12/2026، «عدد الطلبات نخليه رقم… اللي يخدمنا في الباكيت»): رقم برك، بلا
 * أسماء ولا تليفونات — المعاملة بين الحريف والشركة. الكلّ، وآخر 30 يوم.
 */
export async function countLeads(supplierId: string): Promise<{ total: number; recent: number }> {
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString()
  const [all, recent] = await Promise.all([
    sb().from('partner_leads').select('id', { count: 'exact', head: true }).eq('supplier_id', supplierId),
    sb().from('partner_leads').select('id', { count: 'exact', head: true }).eq('supplier_id', supplierId).gte('created_at', since),
  ])
  return { total: all.count ?? 0, recent: recent.count ?? 0 }
}

export type RunningPack = {
  pack_code: string
  max_photos: number
  max_articles: number
  ends_on: string | null
  is_free: boolean
  max_catalogs?: number
  max_article_photos?: number
  max_ref_projects?: number
  max_collections?: number
  max_projects?: number
  max_project_photos?: number
}

/**
 * المستوى الذي يظهر به شريك اليوم، أو null إن كان لا يظهر — من النظرة نفسها التي تقرّر الظهور.
 * باكٌ مدفوع جارٍ، أو المستوى المجّاني إن كان مشغَّلاً (وعندها `ends_on` فارغ).
 */
/** «التجربة 3 شهور ببلاش» (14/12/2026) كيف تتعلن: المدّة من الإعدادات، والتصاور والمنتوجات من باك التجربة. null = مسكّرة */
export type TrialOffer = { months: number; photos: number; articles: number }
export async function getTrialOffer(): Promise<TrialOffer | null> {
  const [settings, { data }] = await Promise.all([getPackSettings(), sb().from('packs').select('max_photos, max_articles').eq('is_trial', true).maybeSingle()])
  if (!data || settings.trial_months < 1) return null
  return { months: settings.trial_months, photos: num(data.max_photos), articles: num(data.max_articles) }
}

export async function getRunningPack(supplierId: string): Promise<RunningPack | null> {
  const { data } = await sb()
    .from('partner_directory')
    .select('pack_code, max_photos, max_articles, ends_on, is_free, max_catalogs, max_article_photos, max_ref_projects, max_collections, max_projects, max_project_photos')
    .eq('supplier_id', supplierId)
    .maybeSingle()
  // a pack's limits: NULL = unlimited → Infinity (lib/pack-limits.ts)
  return data ? readLimits(data as RunningPack) : null
}

// ───────────────────────────────────────────────── المتابعة: حتّى لا يُنسى أحد

export type Followup = { id: string; note: string; created_at: string; author: string | null }

/** ما كتبه الفريق عن اتّصالاته بشريك، الأحدث أوّلاً */
export async function getFollowups(supplierId: string): Promise<Followup[]> {
  const { data } = await sb().from('partner_followups').select('id, note, created_at, users(full_name)').eq('supplier_id', supplierId).order('created_at', { ascending: false }).limit(30)
  type Row = { id: string; note: string; created_at: string; users: { full_name: string } | null }
  return ((data ?? []) as unknown as Row[]).map((r) => ({ id: r.id, note: r.note, created_at: r.created_at, author: r.users?.full_name ?? null }))
}

export type FollowupRow = {
  id: string
  ref: string
  company_name: string
  trade: string
  phone: string | null
  created_at: string
  requested_pack: string | null
  pack_requested_at: string | null
  /** اختياره في الطلب: بالشهر ولّا بالعام */
  requested_period: string | null
  /** حالة حسابه: «pending» = القبول يفعّله أوّلاً */
  status: string
  /** ما عندو حتى اشتراك قبل: عرض الانطلاق يخصّو */
  firstTime: boolean
  /** owner 10/12/2026: none but cancelled ones before — the welcome months are his (welcomeMonths) */
  firstPaid: boolean
  kind: FollowupKind
  /** نهاية ما يغطّيه اشتراكه (ending / requested) أو آخر نهاية (ended) */
  date: string | null
  /** الباك الجاري اليوم، إن وُجد */
  pack_code: string | null
  lastNote: { note: string; created_at: string } | null
}

/**
 * من ينتظر شيئاً من الفريق — القاعدة في `followupOf`، وهنا القراءة وحدها.
 * الحسابات الموقوفة خارج المتابعة.
 */
export async function getPackFollowup(noticeDays: number): Promise<FollowupRow[]> {
  return buildFollowup(await readFollowup(), noticeDays)
}

/** القراءة وحدها — تنجم تمشي مع إعدادات الباكات في نفس الرحلة (countPackFollowup) */
function readFollowup() {
  return Promise.all([
    sb().from('suppliers').select('id, ref, company_name, trade, phone, status, created_at, requested_pack, pack_requested_at, requested_period').in('status', ['pending', 'active']).eq('is_house', false).order('created_at', { ascending: false }).limit(1000),
    sb().from('partner_subscriptions').select('supplier_id, pack_code, status, starts_on, ends_on').limit(5000),
    sb().from('partner_followups').select('supplier_id, note, created_at').order('created_at', { ascending: false }).limit(2000),
  ])
}

function buildFollowup([{ data: supplierData }, { data: subData }, { data: noteData }]: Awaited<ReturnType<typeof readFollowup>>, noticeDays: number): FollowupRow[] {
  type Sub = { supplier_id: string; pack_code: string; status: string; starts_on: string; ends_on: string }
  const subs = new Map<string, Sub[]>()
  for (const x of (subData ?? []) as Sub[]) subs.set(x.supplier_id, [...(subs.get(x.supplier_id) ?? []), x])
  const notes = new Map<string, { note: string; created_at: string }>()
  for (const n of (noteData ?? []) as { supplier_id: string; note: string; created_at: string }[]) if (!notes.has(n.supplier_id)) notes.set(n.supplier_id, { note: n.note, created_at: n.created_at })

  const today = todayIso()
  type Supplier = Omit<FollowupRow, 'kind' | 'date' | 'pack_code' | 'lastNote' | 'firstTime' | 'firstPaid'>
  const rows: FollowupRow[] = []
  for (const sup of (supplierData ?? []) as Supplier[]) {
    const mine = subs.get(sup.id) ?? []
    const state = followupOf(sup, mine, today, noticeDays)
    if (!state) continue
    rows.push({ ...sup, firstTime: mine.length === 0, firstPaid: mine.every((x) => x.status === 'cancelled'), kind: state.kind, date: state.date, pack_code: mine.find((x) => isRunning(x, today))?.pack_code ?? null, lastNote: notes.get(sup.id) ?? null })
  }
  return rows
}

/**
 * «صفحتي للعموم» (05/12/2026): طريقة الخلاص المفضّلة مع طلب الباك — تحويل، شيك، ولّا عند استلام الفاتورة.
 * قراءة وحدها، خارج `readFollowup`: عدّاد المتابعة في قائمة الإدارة ما يتعلّقش بخانة جديدة.
 */
export async function getRequestedPayments(supplierId?: string): Promise<Map<string, string>> {
  let query = sb().from('suppliers').select('id, requested_payment').not('requested_payment', 'is', null)
  if (supplierId) query = query.eq('id', supplierId)
  const { data } = await query.limit(1000)
  return new Map(((data ?? []) as { id: string; requested_payment: string }[]).map((r) => [r.id, r.requested_payment]))
}

export type RunningSubscription = { id: string; supplier_id: string; company_name: string; ref: string; pack_code: string; starts_on: string; ends_on: string; months: number; invoice: { id: string; ref: string; status: string; amount_ttc: number } | null }

/** الاشتراكات الجارية اليوم: شكون عندو أنا باك، وحتى لوقتاش، وفاتورتو تخلّصت ولّا لا */
export async function getRunningSubscriptions(): Promise<RunningSubscription[]> {
  const today = todayIso()
  const { data } = await sb()
    .from('partner_subscriptions')
    .select('id, supplier_id, pack_code, starts_on, ends_on, months, suppliers(company_name, ref), pack_invoices(id, ref, status, amount_ttc)')
    .eq('status', 'active')
    .lte('starts_on', today)
    .gt('ends_on', today)
    .order('ends_on')
    .limit(500)
  type Row = Omit<RunningSubscription, 'company_name' | 'ref' | 'invoice'> & { suppliers: { company_name: string; ref: string } | null; pack_invoices: { id: string; ref: string; status: string; amount_ttc: number | string } | { id: string; ref: string; status: string; amount_ttc: number | string }[] | null }
  return ((data ?? []) as unknown as Row[]).map(({ suppliers, pack_invoices, ...r }) => {
    const inv = Array.isArray(pack_invoices) ? (pack_invoices[0] ?? null) : pack_invoices
    return { ...r, company_name: suppliers?.company_name ?? '—', ref: suppliers?.ref ?? '', invoice: inv ? { id: inv.id, ref: inv.ref, status: inv.status, amount_ttc: num(inv.amount_ttc) } : null }
  })
}

export type RenewalState = {
  renewal: Renewal | null
  /** طلب باكاً (أو تجديداً) وينتظر اتّصال الفريق */
  requested: boolean
  /** الباك الذي يُجدَّد ما زال معروضاً لمهنته: الزرّ يطلبه مباشرةً */
  canRenew: boolean
  /** يظهر اليوم بالمستوى المجّاني */
  onFree: boolean
  /** «التجربة 3 شهور» (14/12/2026): جارية — قدّاش باقي وأوّل نهار برّا؛ ولّا وفات وما خذا حتّى باك */
  trial: { daysLeft: number; endsOn: string } | null
  trialEnded: boolean
  /** an architect's trial ends on the free level, not on a hidden page (19/12/2026) */
  office: boolean
}

/** ما يُقال للشريك عن اشتراكه في فضائه (لوحته وصفحة اشتراكه) — القاعدة في `renewalOf` */
export async function getRenewalState(supplierId: string): Promise<RenewalState> {
  const [subscriptions, settings, packs, running, { data: supplier }] = await Promise.all([
    getSubscriptions(supplierId),
    getPackSettings(),
    getPacks(),
    getRunningPack(supplierId),
    sb().from('suppliers').select('requested_pack, trade').eq('id', supplierId).maybeSingle(),
  ])
  const today = todayIso()
  const found = renewalOf(subscriptions, today, settings.renewal_notice_days)
  // a trial is told every day on its own line; its «ends soon» waits the same 15 days as the bell
  const renewal = found?.kind === 'soon' && isTrialCode(found.pack_code) ? null : found
  const trialSub = subscriptions.find((s) => isTrialCode(s.pack_code) && s.status === 'active' && s.starts_on <= today && s.ends_on > today) ?? null
  const pack = renewal ? packs.find((x) => x.code === renewal.pack_code) : undefined
  return {
    renewal,
    requested: !!supplier?.requested_pack,
    canRenew: !!pack && !pack.is_free && packFits(pack, (supplier?.trade as string | undefined) ?? null),
    onFree: !!running?.is_free,
    trial: trialSub ? { daysLeft: daysBetween(today, trialSub.ends_on), endsOn: trialSub.ends_on } : null,
    trialEnded: !trialSub && renewal?.kind === 'ended' && isTrialCode(renewal.pack_code),
    office: (ARCHITECT_TRADES as readonly string[]).includes((supplier?.trade as string | undefined) ?? ''),
  }
}

/** كم شريكاً ينتظر الفريقَ اليوم: طلب باكاً، يقرب اشتراكه من نهايته، أو حسابه ينتظر التفعيل */
// القائمة ولوحة القيادة تحسبوه في نفس الطلب: مرّة وحدة (السرعة، 25/11/2026)
export const countPackFollowup = cache(async (): Promise<number> => {
  // السرعة (25/11/2026): الإعدادات والقراءة مع بعضها — رقم القائمة يتحسب في كلّ صفحة
  const [settings, data] = await Promise.all([getPackSettings(), readFollowup()])
  const rows = buildFollowup(data, settings.renewal_notice_days)
  return rows.filter((r) => r.kind === 'requested' || r.kind === 'ending' || r.kind === 'pending').length
})

// ───────────────────────────────────────────────── البانيير الإشهاري

export type Banner = { supplier_id: string; ref: string; company_name: string; trade: string; governorate_code: string | null; logo_media_id: string | null; slogan: string | null; company_name_fr: string | null }

/** من يدور في الشريط: من النظرة `partner_banners` وحدها — المميَّز أوّلاً، ثمّ الباك الأعلى */
export const getBanners = cache(async (): Promise<Banner[]> => {
  const { data } = await sb()
    .from('partner_banners')
    .select('supplier_id, ref, company_name, trade, governorate_code, logo_media_id, slogan, company_name_fr')
    .order('featured', { ascending: false })
    .order('pack_sort', { ascending: false })
    .order('company_name')
    .limit(40)
  return (data ?? []) as Banner[]
})

export type PendingSlogan = { id: string; ref: string; company_name: string; banner_text: string }

/** جمل البانيير التي تنتظر مصادقة الفريق */
export async function getPendingSlogans(): Promise<PendingSlogan[]> {
  const { data } = await sb().from('suppliers').select('id, ref, company_name, banner_text').eq('banner_status', 'pending').order('updated_at', { ascending: false }).limit(100)
  return (data ?? []) as PendingSlogan[]
}
