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
