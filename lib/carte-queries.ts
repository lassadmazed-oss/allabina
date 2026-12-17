import 'server-only'
import { type CardUseStatus, cardDiscountOf, isCardUseStatus, tunisDayStart } from '@/lib/carte'
import { sb } from '@/lib/supabase'

/**
 * «بطاقة اللّبنة» ظاهرة للزوّار والحرفاء؟ (Saif 17/12/2026: مخبّية حتّى يكثرو الشركاء). قراءة فشلت ترمي، باش الحافظة
 * ما تحفظش «مسكّرة» غالطة (lib/public-cache.ts: publicCardOpen، والاحتياط مسكّرة).
 */
export async function loadCardOpen(): Promise<boolean> {
  const { data, error } = await sb().from('card_settings').select('public_open').eq('id', true).maybeSingle()
  if (error) throw new Error(`card_settings: ${error.code ?? 'read failed'}`)
  return !!data?.public_open
}

/** للإدارة ولفضاء الحريف: ديما آخر حالة، والفشل = مسكّرة */
export async function getCardOpenFresh(): Promise<boolean> {
  try {
    return await loadCardOpen()
  } catch {
    return false
  }
}

/** تخفيض شريك لحاملي «بطاقة اللّبنة» كيما يتقرا للصفحة العمومية (الظهور يتفحص مع «شركاء اللّبنة») */
export type CardOffer = {
  supplier_id: string
  discount: number
  terms: string | null
  terms_fr: string | null
}

/**
 * الشركاء اللي حطّو تخفيض (القطعة الأولى، 11/12/2026). قراءة فشلت ترمي: الحافظة ما تحفظش «حتّى شريك» (keptOr في
 * lib/public-cache.ts). شكون يبان فيهم يقرّرو «شركاء اللّبنة» (حساب مفعّل وباك جاري)، موش هذي القراءة.
 */
export async function loadCardOffers(): Promise<CardOffer[]> {
  const { data, error } = await sb().from('suppliers').select('id, card_discount, card_terms, card_terms_fr').not('card_discount', 'is', null).limit(2000)
  if (error) throw new Error(`suppliers card: ${error.code ?? 'read failed'}`)
  return (data ?? []).flatMap((r) => {
    const discount = cardDiscountOf(r.card_discount)
    return discount === null
      ? []
      : [
          {
            supplier_id: r.id as string,
            discount,
            terms: (r.card_terms as string | null) ?? null,
            terms_fr: (r.card_terms_fr as string | null) ?? null,
          },
        ]
  })
}

/* ——— القطعة الثانية (11/12/2026): البطاقة نفسها ——— */

/** بطاقة كيما تتقرا (cards، الترحيل 20270424090000_bitaqa_cartes). السوم والأداء كيما كانو نهار الخلاص */
export type CardRow = {
  id: string
  number: string
  citizen_id: string | null
  request_id: string | null
  holder_name: string
  locale: 'ar' | 'fr'
  token: string
  price_ttc: number
  vat_percent: number
  /** 'pack' = مجّانية مع باك شركة (12/12/2026) */
  pay_method: 'cash' | 'pack'
  paid_on: string
  valid_until: string
  status: 'active' | 'cancelled'
  cancel_reason: string | null
  cancelled_at: string | null
  created_at: string
  received_by: string | null
  /** 'pack' = مجّانية مع باك شركة، 'paid' = تخلّصت (12/12/2026) */
  source: 'paid' | 'pack'
}

const CARD_COLUMNS =
  'id, number, citizen_id, request_id, holder_name, locale, token, price_ttc, vat_percent, pay_method, paid_on, valid_until, status, cancel_reason, cancelled_at, created_at, received_by, source'

const toCard = (r: Record<string, unknown>): CardRow => ({
  ...(r as unknown as CardRow),
  locale: r.locale === 'fr' ? 'fr' : 'ar',
  price_ttc: Number(r.price_ttc),
  vat_percent: Number(r.vat_percent),
  status: r.status === 'cancelled' ? 'cancelled' : 'active',
  source: r.source === 'pack' ? 'pack' : 'paid',
})

/** بطاقة بالـid متاعها (طلب تجديد يشير ليها بـ card_id) */
export async function cardById(cardId: string): Promise<CardRow | null> {
  const { data } = await sb().from('cards').select(CARD_COLUMNS).eq('id', cardId).maybeSingle()
  return data ? toCard(data) : null
}

/** البطاقة اللي تفعّلت من طلب (وحدة على الأكثر: request_id unique) */
export async function cardOfRequest(requestId: string): Promise<CardRow | null> {
  const { data } = await sb().from('cards').select(CARD_COLUMNS).eq('request_id', requestId).maybeSingle()
  return data ? toCard(data) : null
}

/** بطاقة صالحة اليوم لحريف (موش ملغاة وما انتهاتش)، ولّا null */
export async function activeCardOf(citizenId: string, today: string): Promise<CardRow | null> {
  const { data } = await sb().from('cards').select(CARD_COLUMNS).eq('citizen_id', citizenId).eq('status', 'active').gte('valid_until', today).order('valid_until', { ascending: false }).limit(1).maybeSingle()
  return data ? toCard(data) : null
}

/** آخر بطاقة متاع حريف («بطاقتي»): الصالحة قبل، وإلّا الأحدث (انتهات ولّا تلغات) */
export async function latestCardOf(citizenId: string, today: string): Promise<CardRow | null> {
  const active = await activeCardOf(citizenId, today)
  if (active) return active
  const { data } = await sb().from('cards').select(CARD_COLUMNS).eq('citizen_id', citizenId).order('created_at', { ascending: false }).limit(1).maybeSingle()
  return data ? toCard(data) : null
}

/** صفحة التحقّق: البطاقة بالسرّ اللي في رمز QR */
export async function cardByToken(token: string): Promise<CardRow | null> {
  const { data } = await sb().from('cards').select(CARD_COLUMNS).eq('token', token).maybeSingle()
  return data ? toCard(data) : null
}

/** القائمة في الإدارة: البطاقة متاع كلّ طلب (الرقم والحالة) */
export async function cardsOfRequests(requestIds: readonly string[]): Promise<Map<string, Pick<CardRow, 'number' | 'status' | 'valid_until'>>> {
  if (requestIds.length === 0) return new Map()
  const { data } = await sb().from('cards').select('request_id, number, status, valid_until').in('request_id', [...requestIds])
  return new Map((data ?? []).map((r) => [r.request_id as string, { number: r.number as string, status: r.status === 'cancelled' ? 'cancelled' : 'active', valid_until: r.valid_until as string }]))
}

/** القائمة في الإدارة: البطاقة اللي يجدّدها كلّ طلب تجديد (card_id) */
export async function cardsByIds(cardIds: readonly string[]): Promise<Map<string, Pick<CardRow, 'number' | 'status' | 'valid_until'>>> {
  if (cardIds.length === 0) return new Map()
  const { data } = await sb().from('cards').select('id, number, status, valid_until').in('id', [...cardIds])
  return new Map((data ?? []).map((r) => [r.id as string, { number: r.number as string, status: r.status === 'cancelled' ? 'cancelled' : 'active', valid_until: r.valid_until as string }]))
}

/* ——— تجديد البطاقة (11/12/2026): الخلاصات ——— */

/** خلاص بطاقة (card_payments، الترحيل 20270427090000_bitaqa_tajdid): الأوّل ولّا تجديد، بالفترة اللي يغطّيها */
export type CardPaymentRow = {
  id: string
  card_id: string
  kind: 'first' | 'renewal'
  request_id: string | null
  paid_on: string
  valid_from: string
  valid_until: string
  price_ttc: number
  vat_percent: number
  received_by: string | null
  created_at: string
}

const PAYMENT_COLUMNS = 'id, card_id, kind, request_id, paid_on, valid_from, valid_until, price_ttc, vat_percent, received_by, created_at'

const toPayment = (r: Record<string, unknown>): CardPaymentRow => ({
  ...(r as unknown as CardPaymentRow),
  kind: r.kind === 'renewal' ? 'renewal' : 'first',
  price_ttc: Number(r.price_ttc),
  vat_percent: Number(r.vat_percent),
})

/** خلاصات بطاقة، الأقدم الأوّل (الأوّل، ثمّ التجديدات) */
export async function paymentsOfCard(cardId: string): Promise<CardPaymentRow[]> {
  const { data } = await sb().from('card_payments').select(PAYMENT_COLUMNS).eq('card_id', cardId).order('valid_from', { ascending: true }).limit(100)
  return (data ?? []).map(toPayment)
}

/** الأرقام في الإدارة: التجديدات في الفترة، وإذا البطاقة تلغات */
export async function renewalsForFigures(from: string | null): Promise<{ paid_on: string; price_ttc: number; vat_percent: number; cancelled: boolean }[]> {
  let query = sb().from('card_payments').select('paid_on, price_ttc, vat_percent, cards!inner(status)').eq('kind', 'renewal')
  if (from) query = query.gte('paid_on', from)
  const { data } = await query.limit(FIGURES_MAX)
  return (data ?? []).map((r) => {
    const card = (Array.isArray(r.cards) ? r.cards[0] : r.cards) as { status?: string } | null
    return { paid_on: r.paid_on as string, price_ttc: Number(r.price_ttc), vat_percent: Number(r.vat_percent), cancelled: card?.status === 'cancelled' }
  })
}

/* ——— القطعة الثالثة (11/12/2026): الشراءات بالبطاقة ——— */

/** شراء سجّلو شريك (card_uses، الترحيل 20270425090000_bitaqa_achats): المبلغ والنسبة والتخفيض كيما كانو نهارها */
export type CardUseRow = {
  id: string
  card_id: string
  supplier_id: string | null
  supplier_name: string
  amount: number
  discount_percent: number
  saving: number
  status: CardUseStatus
  created_at: string
  decided_at: string | null
}

/** مع رقم البطاقة واسم حاملها (للشريك والحريف) */
export type CardUseWithCard = CardUseRow & { number: string; holder_name: string }

const USE_COLUMNS = 'id, card_id, supplier_id, supplier_name, amount, discount_percent, saving, status, created_at, decided_at'

const toUse = (r: Record<string, unknown>): CardUseRow => ({
  id: r.id as string,
  card_id: r.card_id as string,
  supplier_id: (r.supplier_id as string | null) ?? null,
  supplier_name: r.supplier_name as string,
  amount: Number(r.amount),
  discount_percent: Number(r.discount_percent),
  saving: Number(r.saving),
  status: isCardUseStatus(r.status) ? r.status : 'pending',
  created_at: r.created_at as string,
  decided_at: (r.decided_at as string | null) ?? null,
})

/** البطاقة المربوطة (PostgREST يرجّعها كائن، ساعات قائمة) */
const cardOf = (r: Record<string, unknown>): { number: string; holder_name: string } => {
  const c = (Array.isArray(r.cards) ? r.cards[0] : r.cards) as { number?: string; holder_name?: string } | null
  return { number: c?.number ?? '', holder_name: c?.holder_name ?? '' }
}

/** صفحة البطاقة في الإدارة: شراءاتها، الأحدث قبل */
export async function usesOfCard(cardId: string): Promise<CardUseRow[]> {
  const { data } = await sb().from('card_uses').select(USE_COLUMNS).eq('card_id', cardId).order('created_at', { ascending: false }).limit(100)
  return (data ?? []).map(toUse)
}

/** «بطاقتي»: شراءات الحريف بكلّ بطاقاتو، الأحدث قبل */
export async function usesOfCitizen(citizenId: string): Promise<CardUseWithCard[]> {
  const { data } = await sb()
    .from('card_uses')
    .select(`${USE_COLUMNS}, cards!inner(number, holder_name, citizen_id)`)
    .eq('cards.citizen_id', citizenId)
    .order('created_at', { ascending: false })
    .limit(100)
  return (data ?? []).map((r) => ({ ...toUse(r), ...cardOf(r) }))
}

/** تبويب الشريك: الشراءات اللي سجّلها، الأحدث قبل */
export async function usesOfSupplier(supplierId: string): Promise<CardUseWithCard[]> {
  const { data } = await sb()
    .from('card_uses')
    .select(`${USE_COLUMNS}, cards!inner(number, holder_name)`)
    .eq('supplier_id', supplierId)
    .order('created_at', { ascending: false })
    .limit(100)
  return (data ?? []).map((r) => ({ ...toUse(r), ...cardOf(r) }))
}

/** صفحة التحقّق بعد «سجّل الشراء»: آخر شراء سجّلو الشريك على البطاقة هذي (في الساعة الأخيرة) */
export async function lastUseBy(cardId: string, supplierId: string): Promise<CardUseRow | null> {
  const since = new Date(Date.now() - 60 * 60_000).toISOString()
  const { data } = await sb()
    .from('card_uses')
    .select(USE_COLUMNS)
    .eq('card_id', cardId)
    .eq('supplier_id', supplierId)
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  return data ? toUse(data) : null
}

/* ——— القطعة الرابعة (11/12/2026): الأرقام ——— */

/** حدّ القراءة للأرقام: ياسر قدّام اللي عندنا توّا؛ كي يقرب، نحسبو في قاعدة البيانات */
const FIGURES_MAX = 5000

/** بطاقة كيما تلزم للأرقام و«تنتهي قريب»: مع تليفون الطلب باش الفريق يكلّمو */
export type FigureCardRow = {
  id: string
  number: string
  holder_name: string
  request_id: string | null
  status: string
  paid_on: string
  valid_until: string
  price_ttc: number
  vat_percent: number
  phone: string | null
  /** 'pack' = مجّانية مع باك شركة (12/12/2026)، والشركة اللي عطاتها */
  source: string
  company: string | null
}

/** البطاقات الكلّ (الصالحة توّا ما تهمّهاش الفترة)؛ الفترة تتحسب في lib/carte.ts */
export async function cardsForFigures(): Promise<FigureCardRow[]> {
  const { data } = await sb()
    .from('cards')
    // التجديد (11/12/2026): card_requests.card_id يزيد رابط ثاني بين الجدولين؛ نسمّيو الرابط باش PostgREST ما يحتارش
    .select('id, number, holder_name, request_id, status, paid_on, valid_until, price_ttc, vat_percent, source, holder_phone, card_requests!cards_request_id_fkey(phone), suppliers(company_name)')
    .order('paid_on', { ascending: false })
    .limit(FIGURES_MAX)
  return (data ?? []).map((r) => {
    const req = (Array.isArray(r.card_requests) ? r.card_requests[0] : r.card_requests) as { phone?: string } | null
    return {
      id: r.id as string,
      number: r.number as string,
      holder_name: r.holder_name as string,
      request_id: (r.request_id as string | null) ?? null,
      status: r.status as string,
      paid_on: r.paid_on as string,
      valid_until: r.valid_until as string,
      price_ttc: Number(r.price_ttc),
      vat_percent: Number(r.vat_percent),
      phone: req?.phone ?? (r.holder_phone as string | null) ?? null,
      source: r.source === 'pack' ? 'pack' : 'paid',
      company: ((Array.isArray(r.suppliers) ? r.suppliers[0] : r.suppliers) as { company_name?: string } | null)?.company_name ?? null,
    }
  })
}

/** شراء مع بطاقتو (رقمها، حاملها، وطلبها باش الرابط يحلّ صفحتها في الإدارة) */
export type FigureUseRow = CardUseWithCard & { request_id: string | null }

/** الشراءات اللي تسجّلت في الفترة، الأحدث قبل */
export async function usesForFigures(from: string | null): Promise<FigureUseRow[]> {
  let query = sb().from('card_uses').select(`${USE_COLUMNS}, cards!inner(number, holder_name, request_id)`)
  if (from) query = query.gte('created_at', tunisDayStart(from))
  const { data } = await query.order('created_at', { ascending: false }).limit(FIGURES_MAX)
  return (data ?? []).map((r) => {
    const c = (Array.isArray(r.cards) ? r.cards[0] : r.cards) as { request_id?: string | null } | null
    return { ...toUse(r), ...cardOf(r), request_id: c?.request_id ?? null }
  })
}

/** أرقام الشريك: شراءاتو الكلّ (موش آخر 100 متاع القائمة)، الأعمدة اللي تلزم للحساب برك */
export async function supplierUseTotals(supplierId: string): Promise<{ status: string; amount: number; saving: number; card_id: string }[]> {
  const { data } = await sb().from('card_uses').select('status, amount, saving, card_id').eq('supplier_id', supplierId).limit(FIGURES_MAX)
  return (data ?? []).map((r) => ({ status: r.status as string, amount: Number(r.amount), saving: Number(r.saving), card_id: r.card_id as string }))
}

/** «بطاقاتي المجّانية» (12/12/2026): البطاقات اللي عطاتها الشركة مع باكها، الأحدث قبل */
export type PackCardRow = { id: string; number: string; holder_name: string; holder_phone: string | null; token: string; locale: 'ar' | 'fr'; status: string; valid_until: string; created_at: string; cancel_reason: string | null }
export async function packCardsOf(supplierId: string): Promise<PackCardRow[]> {
  const { data } = await sb()
    .from('cards')
    .select('id, number, holder_name, holder_phone, token, locale, status, valid_until, created_at, cancel_reason')
    .eq('supplier_id', supplierId)
    .eq('source', 'pack')
    .order('created_at', { ascending: false })
    .limit(100)
  return (data ?? []).map((r) => ({ ...(r as PackCardRow), locale: r.locale === 'fr' ? 'fr' : 'ar', status: r.status === 'cancelled' ? 'cancelled' : 'active' }))
}
