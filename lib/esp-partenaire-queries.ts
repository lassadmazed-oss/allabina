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
