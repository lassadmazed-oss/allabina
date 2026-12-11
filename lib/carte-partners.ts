import { metierIcon } from '@/components/ds/partenaires/metiers'
import { byDiscount, cardTermsIn } from '@/lib/carte'
import { partnerIn } from '@/lib/french-text'
import { getDict, nameOf, type Locale } from '@/lib/i18n'
import { isExampleName } from '@/lib/opening'
import { partnerSlug } from '@/lib/partners'
import { publicCardOffers, publicDirectory, publicGovernorates } from '@/lib/public-cache'

/**
 * شركاء «بطاقة اللّبنة» بتخفيضاتهم (Saif 11/12/2026، «باهي ابدا بالخطّة»): نفس القائمة في الصفحة العمومية، في نافذة
 * «شوف الشركاء والتخفيضات» في «بطاقتي»، وفي قسم البطاقة في الصفحة الأولى (العدد وأكبر تخفيض). اللي ظاهرين في «شركاء
 * اللّبنة» وعندهم تخفيض، الأكبر الأوّل. القراءات المخبّية متاع الصفحات العمومية، فما تزيدش طلب للقاعدة.
 */
export type CardPartner = {
  slug: string
  /** بلا «(مثال)»: العلامة تبان وحدها */
  name: string
  trade: string
  tradeCode: string
  /** اسم الأيقونة ثلاثية الأبعاد متاع الصنف */
  icon: string
  place: string
  discount: number
  terms: string | null
  example: boolean
  phone: string | null
  pin: { lat: number; lng: number; address: string | null } | null
}

export async function cardPartners(locale: Locale): Promise<CardPartner[]> {
  const t = getDict(locale)
  const [offers, directory, governorates] = await Promise.all([publicCardOffers(), publicDirectory(undefined, undefined, undefined), publicGovernorates()])
  const shown = new Map(directory.map((d) => [d.supplier_id, d]))
  const govName = new Map(governorates.map((g) => [g.code, nameOf(locale, g)]))
  return offers
    .flatMap((o) => {
      const d = shown.get(o.supplier_id)
      if (!d) return []
      const named = partnerIn(locale, d)
      return [
        {
          slug: partnerSlug(d.ref),
          // «… (مثال)» ← الاسم بلا العلامة، والعلامة «مثال» تبان وحدها (كيما «شركاء اللّبنة»)
          name: named.company_name.replace(/\s*\((مثال|exemple)\)\s*$/i, ''),
          trade: t.partners.trades[d.trade] ?? d.trade,
          tradeCode: d.trade,
          icon: metierIcon(d.trade),
          place: d.governorate_code ? (govName.get(d.governorate_code) ?? '') : '',
          discount: o.discount,
          terms: cardTermsIn(locale, { card_terms: o.terms, card_terms_fr: o.terms_fr }),
          example: isExampleName(d.company_name),
          phone: d.phone ?? null,
          pin: d.lat !== null && d.lng !== null ? { lat: d.lat, lng: d.lng, address: d.address ?? null } : null,
        },
      ]
    })
    .sort(byDiscount)
}
