import 'server-only'
import { cache } from 'react'
import { articleAllowance } from '@/lib/choices'
import { completionOf, isPriceRequest, type Completion, type CompletionInput, type DoorCounters } from '@/lib/esp-partenaire'
import { countMissionsAwaiting } from '@/lib/mission-queries'
import { getPackSettings, getPacks, getRunningPack, type RunningPack } from '@/lib/partner-queries'
import { isUnlimited, partnerSpaceOf, photoAllowance, portfolioProjectAllowance, type Pack, type PartnerSpace } from '@/lib/partners'
import { sb } from '@/lib/supabase'
import { countRfqsAwaiting } from '@/lib/supplier-rfq'

/**
 * حالة الشريك في فضائو (07/12/2026، P1–P5): مقروءة مرّة في الطلب (`cache`) — الهيكل (علامات الأبواب) والشاشة
 * (لوحة الانطلاق، صفحتي…) يقسموها. كلّ قراءة بمعرّف شركة الجلسة.
 */

export type PartnerState = {
  space: PartnerSpace
  trade: string | null
  ref: string
  company: string
  status: string
  referralCode: string | null
  requestedPack: string | null
  pack: RunningPack | null
  packRow: Pack | null
  logo: boolean
  photos: number
  photosAllowed: number
  /** القطع (موش مسحوبة) / النماذج / مشاريع ملفّ الأعمال */
  items: number
  /** المنشورة منها */
  published: number
  /** الحدّ؛ null = بلا سقف */
  itemsMax: number | null
  /** الحدّ اللي يتستعمل في حساب الاكتمال (المزوّد) */
  itemsAllowed: number
  /** طلبات جديدة: طلبات أسعار الحرفاء + الاتّصالات الجديدة + طلبات الفريق اللي تستنّى + المهام */
  newRequests: number
  /** منها طلبات الأسعار برك (حريف على قطعة + فريق) */
  newPriceRequests: number
  /** منها الاتّصالات الجديدة (صفحة الشركة، تصميم، تمويل…) */
  newContacts: number
  /** منها المهام اللي تستنّى ردّو (المعماري) */
  newMissions: number
  visible: boolean
  completion: Completion
}

const count = (r: { count: number | null }): number => r.count ?? 0

export const getPartnerState = cache(async (supplierId: string, base: string): Promise<PartnerState> => {
  const [{ data: s }, running, settings, packs, { count: logos }, { count: photos }, { data: leads }] = await Promise.all([
    sb()
      .from('suppliers')
      .select('ref, company_name, trade, status, governorate_code, phone, tagline, presentation, opening_hours, address, lat, lng, referral_code, requested_pack')
      .eq('id', supplierId)
      .maybeSingle(),
    getRunningPack(supplierId),
    getPackSettings(),
    getPacks(false),
    sb().from('partner_media').select('id', { count: 'exact', head: true }).eq('supplier_id', supplierId).eq('is_logo', true),
    sb().from('partner_media').select('id', { count: 'exact', head: true }).eq('supplier_id', supplierId).is('article_id', null).eq('is_logo', false),
    sb().from('partner_leads').select('id, article_id').eq('supplier_id', supplierId).eq('status', 'new').limit(500),
  ])
  const trade = (s?.trade as string | null | undefined) ?? null
  const space = partnerSpaceOf(trade)
  const status = (s?.status as string | undefined) ?? 'pending'

  // القطع حسب الفضاء: المزوّد قطعو، المعماري نماذجو، المعماري الداخلي مشاريع ملفّ أعمالو
  let items = 0
  let published = 0
  let itemsMax: number | null = null
  let itemsAllowed = 0
  if (space === 'supplier') {
    const [all, pub] = await Promise.all([
      sb().from('partner_articles').select('id', { count: 'exact', head: true }).eq('supplier_id', supplierId).neq('status', 'archived'),
      sb().from('partner_articles').select('id', { count: 'exact', head: true }).eq('supplier_id', supplierId).eq('status', 'published'),
    ])
    items = count(all)
    published = count(pub)
    itemsAllowed = articleAllowance(running, settings.free_articles)
    itemsMax = isUnlimited(itemsAllowed) ? null : itemsAllowed
  } else if (space === 'architect' && trade === 'architecte') {
    const [all, pub] = await Promise.all([
      sb().from('house_models').select('id', { count: 'exact', head: true }).eq('architect_id', supplierId).neq('status', 'archived'),
      sb().from('house_models').select('id', { count: 'exact', head: true }).eq('architect_id', supplierId).eq('status', 'published'),
    ])
    items = count(all)
    published = count(pub)
    itemsAllowed = 1
  } else if (space === 'architect') {
    const all = await sb().from('partner_projects').select('id', { count: 'exact', head: true }).eq('supplier_id', supplierId).eq('kind', 'portfolio')
    items = count(all)
    published = items
    itemsAllowed = portfolioProjectAllowance(running)
    itemsMax = itemsAllowed
  }

  const fresh = (leads ?? []) as { id: string; article_id: string | null }[]
  const priceLeads = fresh.filter(isPriceRequest).length
  const [rfqs, missions] = await Promise.all([
    space === 'supplier' ? countRfqsAwaiting(supplierId) : Promise.resolve(0),
    space === 'architect' ? countMissionsAwaiting(supplierId) : Promise.resolve(0),
  ])

  const visible = status === 'active' && !!running
  const input: CompletionInput = {
    space,
    trade,
    name: ((s?.company_name as string | undefined) ?? '').trim().length >= 2,
    governorate: !!s?.governorate_code,
    phone: !!s?.phone,
    logo: count({ count: logos }) > 0,
    tagline: (s?.tagline as string | null | undefined) ?? null,
    presentation: (s?.presentation as string | null | undefined) ?? null,
    hours: (s?.opening_hours as string | null | undefined) ?? null,
    address: (s?.address as string | null | undefined) ?? null,
    pin: s?.lat != null && s?.lng != null,
    photos: count({ count: photos }),
    items,
    itemsAllowed: space === 'supplier' ? itemsAllowed : 1,
    visible,
  }

  return {
    space,
    trade,
    ref: (s?.ref as string | undefined) ?? '',
    company: (s?.company_name as string | undefined) ?? '',
    status,
    referralCode: (s?.referral_code as string | null | undefined) ?? null,
    requestedPack: (s?.requested_pack as string | null | undefined) ?? null,
    pack: running,
    packRow: packs.find((p) => p.code === running?.pack_code) ?? null,
    logo: input.logo,
    photos: input.photos,
    photosAllowed: photoAllowance(running, settings.free_photos),
    items,
    published,
    itemsMax,
    itemsAllowed,
    newRequests: fresh.length + rfqs + missions,
    newPriceRequests: priceLeads + rfqs,
    newContacts: fresh.length - priceLeads,
    newMissions: missions,
    visible,
    completion: completionOf(input, base),
  }
})

/** علامات الأبواب الخمسة من الحالة */
export const countersOf = (st: PartnerState): DoorCounters => ({
  completion: st.completion.pct,
  items: { count: st.items, max: st.itemsMax },
  requests: st.newRequests,
})

// ───────────────────────────────────────────────── P4: طلبات الأسعار

type ProjectJoin = {
  work_kind: string | null
  housing_type: string
  city: string | null
  desired_area_m2: number | null
  floors: number | null
  has_plan: boolean | null
  linear_meters: number | null
  space_kind: string | null
  governorates: { name_ar: string; name_fr: string } | null
}

export type PriceRequest = {
  id: string
  full_name: string
  phone: string
  email: string | null
  message: string | null
  status: string
  created_at: string
  /** contact · finance (بنك) · ... */
  kind: string
  /** طلب التمويل: المبلغ والمدّة */
  amount: number | null
  duration_years: number | null
  quantity: number | null
  reply_price: number | null
  reply_days: number | null
  reply_note: string | null
  replied_at: string | null
  article: { id: string; ref: string; name: string; price: number; quantity_mode: 'area' | 'count' | 'fixed' | null } | null
  project: ProjectJoin | null
}

const LEAD_FIELDS =
  'id, full_name, phone, email, message, status, created_at, kind, amount, duration_years, quantity, reply_price, reply_days, reply_note, replied_at, partner_articles(id, ref, name, price, choice_categories(quantity_mode)), project:housing_requests(work_kind, housing_type, city, desired_area_m2, floors, has_plan, linear_meters, space_kind, governorates(name_ar, name_fr))'

type LeadRow = Omit<PriceRequest, 'article'> & {
  partner_articles: { id: string; ref: string; name: string; price: number; choice_categories: { quantity_mode: 'area' | 'count' | 'fixed' } | null } | null
}

const shapeLead = ({ partner_articles: a, ...l }: LeadRow): PriceRequest => ({
  ...l,
  amount: l.amount === null ? null : Number(l.amount),
  quantity: l.quantity === null ? null : Number(l.quantity),
  reply_price: l.reply_price === null ? null : Number(l.reply_price),
  article: a ? { id: a.id, ref: a.ref, name: a.name, price: Number(a.price), quantity_mode: a.choice_categories?.quantity_mode ?? null } : null,
})

/** طلبات الأسعار من الحرفاء (حريف على قطعة من الكاتالوج) — متاع شركة الجلسة برك، الجديدة الأولى */
export async function getPriceRequests(supplierId: string): Promise<PriceRequest[]> {
  const { data } = await sb().from('partner_leads').select(LEAD_FIELDS).eq('supplier_id', supplierId).not('article_id', 'is', null).order('created_at', { ascending: false }).limit(300)
  return ((data ?? []) as unknown as LeadRow[]).map(shapeLead)
}

/** طلب واحد للردّ عليه — طلب شركة أخرى = غير موجود */
export async function getMyLead(supplierId: string, id: string): Promise<PriceRequest | null> {
  const { data } = await sb().from('partner_leads').select(LEAD_FIELDS).eq('id', id).eq('supplier_id', supplierId).maybeSingle()
  return data ? shapeLead(data as unknown as LeadRow) : null
}
