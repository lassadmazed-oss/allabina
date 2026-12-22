import 'server-only'
import { byOffice, compareQuotes, lineMaterial, quoteRefOfDoc, rankSellers, type NamedMaterial, type Nearness, type QuoteCompared, type Seller, type SourcingLine, type SupplierPrice } from '@/lib/need-lines'
import { directionsHref } from '@/lib/shuraka'
import { tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'

/**
 * طلب السلعة سطور + «شكون يبيع؟» (11/12/2026) — القراءة. الصفحات اللي تنادي من هنا مرّت بباب الحضيرة ولّا بصلاحية
 * الشراءات قبل.
 */

export type CatalogueItem = { id: string; ref: string; name_ar: string; name_fr: string; unit_code: string; is_family: boolean }

/** القائمة اللي يختار منها الشاف: موادّ الكاتالوج المصادق عليها (العائلات ومراجعها) */
export async function needCatalogue(): Promise<CatalogueItem[]> {
  const { data } = await sb().from('materials').select('id, ref, name_ar, name_fr, unit_code, is_family').eq('status', 'validated').order('name_ar').limit(2000)
  return (data ?? []) as CatalogueItem[]
}

export type NeedUnit = { code: string; symbol: string | null; name_ar: string; name_fr: string }
export async function needUnits(): Promise<NeedUnit[]> {
  const { data } = await sb().from('material_units').select('code, symbol, name_ar, name_fr').order('code')
  return (data ?? []) as NeedUnit[]
}

export type NeedLine = { id: string; position: number; material_id: string | null; label: string; quantity: number; unit_code: string | null }
export async function needLines(needId: string): Promise<NeedLine[]> {
  const { data } = await sb().from('site_need_lines').select('id, position, material_id, label, quantity, unit_code').eq('need_id', needId).order('position')
  return ((data ?? []) as NeedLine[]).map((l) => ({ ...l, quantity: Number(l.quantity) }))
}

/** hasSpace: عندها حساب في الموقع ← طلب الديفي يوصلها إشعار وإيميل؛ بلاش ← نكلّموها بالتليفون */
export type SourcingCompany = { id: string; name: string; governorate: { name_ar: string; name_fr: string } | null; phone: string | null; near: Nearness; hasSpace: boolean }
export type Sourcing = {
  governorate: { name_ar: string; name_fr: string } | null
  lines: (NeedLine & { materialIds: string[] })[]
  sellers: (Seller & { company: SourcingCompany })[]
  companies: SourcingCompany[]
}

type SupplierRow = { id: string; company_name: string; phone: string | null; user_id: string | null; governorate_code: string | null; zones: string[] | null; governorates: { name_ar: string; name_fr: string } | null }

/** الشركات اللي تبيع سلعة: موش مكاتب الهندسة ولا البنوك */
export const NOT_SELLER_TRADES: readonly string[] = ['architecte', 'architecteinterieur', 'banque']
export const NOT_SELLERS = `(${NOT_SELLER_TRADES.join(',')})`

/**
 * «شكون يبيع؟» لطلب فيه سطور: أسوام الشركات المصادق عليها والجارية اليوم على موادّ السطور (العائلة تجيب مراجعها
 * زادة)، والشركات الكلّ مرتّبة بالقرب من الحضيرة: نفس الولاية (المقرّ ولّا فرع)، ثمّ اللي تخدم الجهة، ثمّ الباقي.
 */
export async function needSourcing(projectId: string, lineList: NeedLine[] | Promise<NeedLine[]>): Promise<Sourcing> {
  const today = tunisToday()
  // السرعة (11/12/2026، «الإدارة رزينة»): نفس القرايات، أما كلّ وحدة تبدا كي يوصل اللي تستحقّو برك — الحضيرة والشركات
  // ما يستنّاو حتّى شيء (حتّى السطور، اللي تنجم تجي promise من الصفحة)؛ العائلات تستنّى السطور؛ والأسوام تستنّى
  // العائلات (موش الفروع كيما قبل). الفروع والجهات في ولاية الحضيرة تجي مع الحضيرة (عبر الولاية): كانت رحلة بعد الشركات
  // بمعرّفاتهم الكلّ في العنوان؛ توّا الفروع والجهات الكلّ في الولاية، وما نشوفو فيها كان الشركات اللي في القائمة — نفس النتيجة.
  // Promise.resolve: الطلب يتبعث مرّة برك (طلب supabase يتعاود كلّ ما نستنّاوه، وهنا نستنّاوه زوز مرّات)
  const projectRead = Promise.resolve(
    sb().from('projects').select('governorate_code, governorates(name_ar, name_fr, partner_branches(supplier_id), supplier_zones(supplier_id))').eq('id', projectId).maybeSingle(),
  )
  const suppliersRead = Promise.resolve(
    sb()
    .from('suppliers')
    .select('id, company_name, phone, user_id, governorate_code, zones, governorates!suppliers_governorate_code_fkey(name_ar, name_fr)')
    .eq('status', 'active')
    .eq('is_house', false)
    .is('deleted_at', null)
    .not('trade', 'in', NOT_SELLERS)
    .order('company_name')
    .limit(500),
  )
  const childrenRead = Promise.resolve(lineList).then(async (lines) => {
    const picked = [...new Set(lines.map((l) => l.material_id).filter((v): v is string => !!v))]
    const { data } = picked.length > 0 ? await sb().from('materials').select('id, parent_id').in('parent_id', picked).eq('status', 'validated') : { data: [] as { id: string; parent_id: string }[] }
    // العائلة تجيب مراجعها: السوم يكون عادة على المرجع
    const kids = new Map<string, string[]>()
    for (const c of (data ?? []) as { id: string; parent_id: string }[]) kids.set(c.parent_id, [...(kids.get(c.parent_id) ?? []), c.id])
    return lines.map((l) => ({ ...l, materialIds: l.material_id ? [l.material_id, ...(kids.get(l.material_id) ?? [])] : [] }))
  })
  type PriceRow = { supplier_id: string; material_id: string; unit_code: string; amount: number | string; transport_included: boolean | null; transport_cost: number | string | null }
  const pricesRead = childrenRead.then(async (withIds): Promise<PriceRow[]> => {
    const allIds = [...new Set(withIds.flatMap((l) => l.materialIds))]
    if (allIds.length === 0) return []
    const { data } = await sb()
      .from('material_prices')
      .select('supplier_id, material_id, unit_code, amount, transport_included, transport_cost')
      .in('material_id', allIds)
      .eq('price_type', 'fournisseur')
      .eq('status', 'validated')
      .not('supplier_id', 'is', null)
      .lte('valid_from', today)
      .or(`valid_to.is.null,valid_to.gte.${today}`)
      .limit(2000)
    return (data ?? []) as PriceRow[]
  })
  const [{ data: project }, { data: supplierData }, withIds, priceRows] = await Promise.all([projectRead, suppliersRead, childrenRead, pricesRead])
  const gov = (project?.governorate_code as string | null) ?? null
  const suppliers = (supplierData ?? []) as unknown as SupplierRow[]
  type GovRow = { name_ar: string; name_fr: string; partner_branches: { supplier_id: string }[] | null; supplier_zones: { supplier_id: string }[] | null }
  const { partner_branches: branches, supplier_zones: zones, ...governorate } = (project?.governorates as unknown as GovRow | null) ?? { partner_branches: null, supplier_zones: null }

  const branchHere = new Set((branches ?? []).map((b) => b.supplier_id as string))
  const zoneHere = new Set((zones ?? []).map((z) => z.supplier_id as string))
  const nearOf = (s: SupplierRow): Nearness => (gov && (s.governorate_code === gov || branchHere.has(s.id)) ? 0 : gov && (zoneHere.has(s.id) || (s.zones ?? []).includes(gov)) ? 1 : 2)
  const companies: SourcingCompany[] = suppliers
    .map((s) => ({ id: s.id, name: s.company_name, governorate: s.governorates, phone: s.phone, near: nearOf(s), hasSpace: !!s.user_id }))
    .sort((a, b) => a.near - b.near || a.name.localeCompare(b.name, 'ar'))
  const byId = new Map(companies.map((c) => [c.id, c]))

  const prices: SupplierPrice[] = priceRows
    .filter((r) => byId.has(r.supplier_id))
    .map((r) => ({ supplierId: r.supplier_id, materialId: r.material_id, unit: r.unit_code, unitPrice: Number(r.amount), transport: r.transport_included ? 0 : Number(r.transport_cost ?? 0) }))

  const sourcing: SourcingLine[] = withIds.map((l) => ({ id: l.id, materialIds: l.materialIds, unit: l.unit_code, quantity: l.quantity }))
  const sellers = rankSellers(sourcing, prices, (id) => byId.get(id)?.near ?? 2).map((s) => ({ ...s, company: byId.get(s.supplierId)! }))
  return { governorate: project?.governorates ? (governorate as { name_ar: string; name_fr: string }) : null, lines: withIds, sellers, companies }
}

// ───────────────────────────────────────────────── اطلب ديفي (القطعة 2)

export type NeedQuote = { id: string; ref: string; status: string; consulted: number; answered: number; createdAt: string }

/** آخر طلب ديفي (مطلب شراء DA) تعمل من طلب الشيف هذا: لشكون تبعث وقدّاش ردّو */
export async function needQuote(needId: string): Promise<NeedQuote | null> {
  const { data } = await sb()
    .from('purchase_requests')
    .select('id, ref, status, created_at, purchase_request_suppliers(supplier_id, responded_at)')
    .eq('need_id', needId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (!data) return null
  const consulted = (data.purchase_request_suppliers ?? []) as { supplier_id: string; responded_at: string | null }[]
  return {
    id: data.id as string,
    ref: data.ref as string,
    status: data.status as string,
    consulted: consulted.length,
    answered: consulted.filter((c) => c.responded_at).length,
    createdAt: data.created_at as string,
  }
}

/** طلب الديفي مازال يخدم (موش ملغى ولا مرفوض): ما نعملوش ثاني لنفس طلب الشيف */
export const isQuoteOpen = (status: string): boolean => !['cancelled', 'refused'].includes(status)

// ───────────────────────────────────────────────── اختار الشركة، وكيفاش نخلّصوها (القطعة 3أ)

type Gov = { name_ar: string; name_fr: string } | null
export type OfferItem = { id: string; material_id: string | null; name: NamedMaterial; quantity: number; unit_code: string }
/** byOffice: السوم عمّرو المكتب (الشراءات 3ب-2)؛ docId: ديفي الشركة (تصويرة ولّا PDF) كان تحطّ */
export type NeedOffer = QuoteCompared & { quoteRef: string; name: string; phone: string | null; hasSpace: boolean; governorate: Gov; alternative: boolean; byOffice: boolean; docId: string | null }
export type NeedOffers = { items: OfferItem[]; offers: NeedOffer[] }

/** سطور طلب الديفي (مطلب DA) بلا أسوام: للمقارنة، ولـ«ما دخلوش في الطلبية» اللي يشوفها الشيف زادة */
export async function requestItems(requestId: string): Promise<OfferItem[]> {
  const { data } = await sb().from('purchase_request_items').select('id, material_id, label, quantity, unit_code, created_at, materials(ref, name_ar, name_fr)').eq('request_id', requestId).order('created_at')
  type ItemRow = { id: string; material_id: string | null; label: string | null; quantity: number | string; unit_code: string; materials: { ref: string; name_ar: string; name_fr: string } | null }
  return ((data ?? []) as unknown as ItemRow[]).map((i) => ({
    id: i.id,
    material_id: i.material_id,
    name: lineMaterial(i.materials, i.label),
    quantity: Number(i.quantity),
    unit_code: i.unit_code,
  }))
}

/** العروض اللي جات على طلب الديفي (مطلب DA)، مقارنة بسطورو: اللي تغطّي أكثر، ثمّ الأرخص، ثمّ الأسرع */
export async function needOffers(requestId: string): Promise<NeedOffers> {
  const [items, { data: quoteData }, docs] = await Promise.all([
    requestItems(requestId),
    sb()
      .from('supplier_quotes')
      .select('id, ref, supplier_id, delivery_days, response_kind, submitted_by, supplier_quote_items(request_item_id, unit_price), suppliers(company_name, phone, user_id, governorates!suppliers_governorate_code_fkey(name_ar, name_fr))')
      .eq('request_id', requestId)
      .eq('status', 'submitted'),
    quoteDocs(requestId),
  ])
  type QuoteRow = {
    id: string
    ref: string
    supplier_id: string
    delivery_days: number | null
    response_kind: string
    submitted_by: string | null
    supplier_quote_items: { request_item_id: string; unit_price: number | string }[]
    suppliers: { company_name: string; phone: string | null; user_id: string | null; governorates: Gov } | null
  }
  const quotes = (quoteData ?? []) as unknown as QuoteRow[]
  const byId = new Map(quotes.map((q) => [q.supplier_id, q]))
  const compared = compareQuotes(
    items,
    quotes.map((q) => ({ supplierId: q.supplier_id, deliveryDays: q.delivery_days, prices: new Map(q.supplier_quote_items.map((x) => [x.request_item_id, Number(x.unit_price)])) })),
  )
  const offers = compared.map((c) => {
    const q = byId.get(c.supplierId)!
    return {
      ...c,
      quoteRef: q.ref,
      name: q.suppliers?.company_name ?? '—',
      phone: q.suppliers?.phone ?? null,
      hasSpace: !!q.suppliers?.user_id,
      governorate: q.suppliers?.governorates ?? null,
      alternative: q.response_kind === 'alternative',
      byOffice: byOffice(q.submitted_by, q.suppliers?.user_id ?? null),
      docId: docs.get(q.ref) ?? null,
    }
  })
  return { items, offers }
}

/** «ديفي الشركة» على طلب الديفي (الشراءات 3ب-2): مرجع العرض ← آخر وثيقة */
async function quoteDocs(requestId: string): Promise<Map<string, string>> {
  const { data } = await sb().from('project_documents').select('id, title').eq('request_id', requestId).eq('kind', 'devis_fournisseur').order('created_at', { ascending: false }).limit(200)
  const map = new Map<string, string>()
  for (const d of (data ?? []) as { id: string; title: string }[]) {
    const ref = quoteRefOfDoc(d.title)
    if (ref && !map.has(ref)) map.set(ref, d.id)
  }
  return map
}

// ───────────────────────────────────────────────── «عمّر السوم اللي عطاتهولنا الشركة» (الشراءات 3ب-2)

/** شركة طلبنا منها الديفي: ردّت ولّا لا، وكان عندها سوم، شكون عمّرو */
export type NeedAsked = {
  supplierId: string
  name: string
  phone: string | null
  hasSpace: boolean
  governorate: Gov
  /** pending · quote · alternative · details · declined */
  response: string
  quote: { ref: string; byOffice: boolean } | null
}

/** الشركات الكلّ اللي طلبنا منها الديفي هذا: اللي ما ردّتش الأوّلين (هوما اللي نكلّموهم)، ثمّ بالاسم */
export async function needAsked(requestId: string): Promise<NeedAsked[]> {
  const [{ data: rows }, { data: quotes }] = await Promise.all([
    sb()
      .from('purchase_request_suppliers')
      .select('supplier_id, response_kind, suppliers(company_name, phone, user_id, governorates!suppliers_governorate_code_fkey(name_ar, name_fr))')
      .eq('request_id', requestId),
    sb().from('supplier_quotes').select('supplier_id, ref, submitted_by').eq('request_id', requestId),
  ])
  type Row = { supplier_id: string; response_kind: string | null; suppliers: { company_name: string; phone: string | null; user_id: string | null; governorates: Gov } | null }
  const quoteOf = new Map(((quotes ?? []) as { supplier_id: string; ref: string; submitted_by: string | null }[]).map((q) => [q.supplier_id, q]))
  return ((rows ?? []) as unknown as Row[])
    .map((r) => {
      const q = quoteOf.get(r.supplier_id)
      return {
        supplierId: r.supplier_id,
        name: r.suppliers?.company_name ?? '—',
        phone: r.suppliers?.phone ?? null,
        hasSpace: !!r.suppliers?.user_id,
        governorate: r.suppliers?.governorates ?? null,
        response: q ? (r.response_kind === 'alternative' ? 'alternative' : 'quote') : (r.response_kind ?? 'pending'),
        quote: q ? { ref: q.ref, byOffice: byOffice(q.submitted_by, r.suppliers?.user_id ?? null) } : null,
      }
    })
    .sort((a, b) => Number(!!a.quote) - Number(!!b.quote) || a.name.localeCompare(b.name, 'ar'))
}

export type OfficeQuoteTarget = {
  supplier: { id: string; name: string; phone: string | null; hasSpace: boolean; governorate: Gov }
  consulted: boolean
  /** العرض اللي موجود: كان الشركة عمّراتو من فضاءها، المكتب ما يبدّلوش */
  quote: { id: string; ref: string; status: string; byOffice: boolean; deliveryDays: number | null; note: string | null; prices: Map<string, number> } | null
}

/** الشركة اللي باش نعمّرو سومها على طلب الديفي هذا: خدّامة وتبيع سلعة (كيما «شكون يبيع؟»)، ولّا null */
export async function officeQuoteTarget(requestId: string, supplierId: string): Promise<OfficeQuoteTarget | null> {
  const [{ data: s }, { data: asked }, { data: q }] = await Promise.all([
    sb()
      .from('suppliers')
      .select('id, company_name, phone, user_id, status, deleted_at, trade, governorates!suppliers_governorate_code_fkey(name_ar, name_fr)')
      .eq('id', supplierId)
      .maybeSingle(),
    sb().from('purchase_request_suppliers').select('supplier_id').eq('request_id', requestId).eq('supplier_id', supplierId).maybeSingle(),
    sb()
      .from('supplier_quotes')
      .select('id, ref, status, submitted_by, delivery_days, note, supplier_quote_items(request_item_id, unit_price)')
      .eq('request_id', requestId)
      .eq('supplier_id', supplierId)
      .maybeSingle(),
  ])
  if (!s || s.status !== 'active' || s.deleted_at || NOT_SELLER_TRADES.includes((s.trade as string | null) ?? '')) return null
  type QuoteRow = { id: string; ref: string; status: string; submitted_by: string | null; delivery_days: number | null; note: string | null; supplier_quote_items: { request_item_id: string; unit_price: number | string }[] }
  const quote = q as unknown as QuoteRow | null
  return {
    supplier: {
      id: s.id as string,
      name: s.company_name as string,
      phone: (s.phone as string | null) ?? null,
      hasSpace: !!s.user_id,
      governorate: (s.governorates as unknown as Gov) ?? null,
    },
    consulted: !!asked,
    quote: quote
      ? {
          id: quote.id,
          ref: quote.ref,
          status: quote.status,
          byOffice: byOffice(quote.submitted_by, (s.user_id as string | null) ?? null),
          deliveryDays: quote.delivery_days,
          note: quote.note,
          prices: new Map(quote.supplier_quote_items.map((x) => [x.request_item_id, Number(x.unit_price)])),
        }
      : null,
  }
}

export type NeedOrder = {
  id: string
  ref: string
  status: string
  paymentWay: string | null
  traiteDue: string | null
  collectMode: string | null
  total: number
  supplier: { name: string; phone: string | null; address: string | null; map: string | null; governorate: Gov }
  lines: { id: string; name: NamedMaterial; quantity: number; unit_code: string }[]
  /** سطور طلب الديفي اللي ما دخلتش في الطلبية (الشركة ما عطاتش فيها سوم) */
  left: NamedMaterial[]
  /** قدّاش تخلّص على الطلبية (موش الملغى) */
  paid: number
  /** اللي تخلّص من عهدة (الشراءات 3ب-1): قدّاش، وقتاش، ومن عهدة شكون */
  floatPays: { amount: number; on: string; by: string }[]
}

/** الطلبية اللي تعملت من طلب الديفي (واحدة لكلّ مطلب): الشركة وين وكيفاش تتخلّص، والسطور بلا أسوام */
export async function needOrder(requestId: string, itemList: readonly OfferItem[] | Promise<readonly OfferItem[]>): Promise<NeedOrder | null> {
  // السطور تنجم تجي promise (11/12/2026): الطلبية تتقرا في نفس الوقت، موش بعدها
  const [{ data }, items] = await Promise.all([
    sb()
      .from('purchase_orders')
      .select(
        'id, ref, status, payment_way, traite_due, collect_mode, suppliers(company_name, phone, address, lat, lng, maps_url, governorates!suppliers_governorate_code_fkey(name_ar, name_fr)), purchase_order_items(id, material_id, label, quantity, unit_code, unit_price, created_at, materials(ref, name_ar, name_fr)), invoices(payments(amount, paid_on, cancelled_at, float_user_id, payer:users!payments_float_user_id_fkey(full_name)))'
      )
      .eq('request_id', requestId)
      .neq('status', 'cancelled')
      .maybeSingle(),
    itemList,
  ])
  if (!data) return null
  type Row = {
    id: string
    material_id: string | null
    label: string | null
    quantity: number | string
    unit_code: string
    unit_price: number | string
    created_at: string
    materials: { ref: string; name_ar: string; name_fr: string } | null
  }
  const rows = ([...((data.purchase_order_items ?? []) as unknown as Row[])]).sort((a, b) => a.created_at.localeCompare(b.created_at))
  const s = data.suppliers as unknown as { company_name: string; phone: string | null; address: string | null; lat: number | string | null; lng: number | string | null; maps_url: string | null; governorates: Gov } | null
  const total = rows.reduce((sum, r) => sum + Math.round(Number(r.quantity) * Number(r.unit_price) * 1000), 0) / 1000
  const inOrder = (i: OfferItem) => rows.some((r) => (i.material_id ? r.material_id === i.material_id : !r.material_id && r.label === i.name.name_ar))
  type Pay = { amount: number | string; paid_on: string; cancelled_at: string | null; float_user_id: string | null; payer: { full_name: string } | null }
  const pays = ((data.invoices ?? []) as unknown as { payments: Pay[] | null }[]).flatMap((i) => i.payments ?? []).filter((x) => x.cancelled_at === null)
  return {
    id: data.id as string,
    ref: data.ref as string,
    status: data.status as string,
    paymentWay: (data.payment_way as string | null) ?? null,
    traiteDue: (data.traite_due as string | null) ?? null,
    collectMode: (data.collect_mode as string | null) ?? null,
    total,
    supplier: {
      name: s?.company_name ?? '—',
      phone: s?.phone ?? null,
      address: s?.address ?? null,
      map: s ? directionsHref({ maps_url: s.maps_url, lat: s.lat === null ? null : Number(s.lat), lng: s.lng === null ? null : Number(s.lng) }) : null,
      governorate: s?.governorates ?? null,
    },
    lines: rows.map((r) => ({ id: r.id, name: lineMaterial(r.materials, r.label), quantity: Number(r.quantity), unit_code: r.unit_code })),
    left: items.filter((i) => !inOrder(i)).map((i) => i.name),
    paid: pays.reduce((sum, x) => sum + Math.round(Number(x.amount) * 1000), 0) / 1000,
    floatPays: pays
      .filter((x) => x.float_user_id !== null)
      .sort((a, b) => a.paid_on.localeCompare(b.paid_on))
      .map((x) => ({ amount: Number(x.amount), on: x.paid_on, by: x.payer?.full_name ?? '—' })),
  }
}

/** صاحب طلب السلعة (الشيف): يتبلّغ، والعهدة متاعو هي اللي تتحسب */
export async function needRequester(needId: string): Promise<{ id: string; name: string } | null> {
  const { data } = await sb().from('site_needs').select('requested_by, users!site_needs_requested_by_fkey(full_name)').eq('id', needId).maybeSingle()
  if (!data?.requested_by) return null
  return { id: data.requested_by as string, name: (data.users as unknown as { full_name: string } | null)?.full_name ?? '—' }
}

/** طلب الديفي يقبل أسوام من المكتب: مبعوث ولّا مصادق، وما تعملتش منو طلبية */
export async function quoteTakesPrices(quote: NeedQuote | null): Promise<boolean> {
  if (!quote || (quote.status !== 'submitted' && quote.status !== 'validated')) return false
  const { data } = await sb().from('purchase_orders').select('id').eq('request_id', quote.id).neq('status', 'cancelled').limit(1).maybeSingle()
  return !data
}
