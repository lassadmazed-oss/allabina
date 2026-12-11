import 'server-only'
import { cardDiscountOf } from '@/lib/carte'
import { sb } from '@/lib/supabase'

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
  pay_method: 'cash'
  paid_on: string
  valid_until: string
  status: 'active' | 'cancelled'
  cancel_reason: string | null
  cancelled_at: string | null
  created_at: string
  received_by: string | null
}

const CARD_COLUMNS =
  'id, number, citizen_id, request_id, holder_name, locale, token, price_ttc, vat_percent, pay_method, paid_on, valid_until, status, cancel_reason, cancelled_at, created_at, received_by'

const toCard = (r: Record<string, unknown>): CardRow => ({
  ...(r as unknown as CardRow),
  locale: r.locale === 'fr' ? 'fr' : 'ar',
  price_ttc: Number(r.price_ttc),
  vat_percent: Number(r.vat_percent),
  status: r.status === 'cancelled' ? 'cancelled' : 'active',
})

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
