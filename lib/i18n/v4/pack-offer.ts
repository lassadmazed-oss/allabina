import { currencyLabel, formatNumber } from '@/lib/format'
import type { Locale } from '@/lib/i18n'

/**
 * What a pack offers beyond its figures, in both languages (owner 10/12/2026: «99 gives 2 months free, 199 gives 3
 * months free, 299 gives 4 months free… they pay one month and they get the 2 or 3 or 4 free»; «PACK 299: catalog and
 * post images UNLIMITED, and can create ANOTHER AGENCY»; «Extra agency place 30 TND for the pack 199», per month).
 * The branches keep the site's words: «فرع» / «agence» (the partner's page and its places already say them).
 */
export type PackOfferText = {
  /** «بلا حدود» / «Illimité» */
  unlimited: string
  /** the months offered: «3 أشهر مجّانية» / «3 mois offerts» */
  freeMonths: (n: number) => string
  /** the perk line of a pack with welcome months */
  welcome: (n: number) => string
  /** a short tag after a pack's name in a choice: «+3 أشهر بلاش» */
  welcomeTag: (n: number) => string
  /** the invoice and pro-forma line, at 0 */
  invoiceFree: (n: number) => string
  /** its note: on the first subscription only */
  invoiceFreeNote: string
  /** the perk line of a pack's branches; null = the main place only (nothing to say) */
  branches: (included: number, price: string | null) => string | null
  /** the partner's places page: his pack takes no more branches */
  branchesClosed: (packs: string) => string
  /** the partner's places page: one more is billed */
  branchesPaid: (price: string) => string
  /** unlimited perk lines */
  photosUnlimited: string
  catalogsUnlimited: string
  articlePhotosUnlimited: string
  /** the admin pack editor: a blank limit */
  blankUnlimited: string
  welcomeLabel: string
  welcomeHint: string
  branchesIncluded: string
  branchPrice: string
  branchPriceHint: string
}

const freeAr = (n: number): string => (n === 1 ? 'شهر مجّاني' : n === 2 ? 'شهرين مجّانيين' : n <= 10 ? `${n} أشهر مجّانية` : `${n} شهر مجّاني`)
const blashAr = (n: number): string => (n === 1 ? 'شهر بلاش' : n === 2 ? 'شهرين بلاش' : n <= 10 ? `${n} أشهر بلاش` : `${n} شهر بلاش`)
const branchesAr = (n: number): string => (n === 1 ? 'فرع' : n === 2 ? 'زوز فروع' : n <= 10 ? `${n} فروع` : `${n} فرع`)

const AR: PackOfferText = {
  unlimited: 'بلا حدود',
  freeMonths: freeAr,
  welcome: (n) => `أوّل اشتراك: تخلّص شهر وتاخذ معاه ${blashAr(n)}`,
  welcomeTag: (n) => `+${blashAr(n)}`,
  invoiceFree: (n) => `${freeAr(n)} — هدية أوّل اشتراك`,
  invoiceFreeNote: 'على أوّل اشتراك برك، من بعد الأشهر المدفوعة.',
  branches: (included, price) =>
    included > 0
      ? `مقرّك و${branchesAr(included)} آخر في الباك${price ? `، وكلّ فرع زايد بـ${price} في الشهر` : ''}`
      : price
        ? `تزيد فروع أخرى، كلّ فرع بـ${price} في الشهر`
        : null,
  branchesClosed: (packs) => `باكك فيه مقرّك برك. باش تزيد فرع، بدّل لـ${packs}.`,
  branchesPaid: (price) => `الفرع الزايد بـ${price} في الشهر، يتحسب في الفاتورة الجاية.`,
  photosUnlimited: 'تصاورك بلا حدود',
  catalogsUnlimited: 'كاتالوجاتك بلا حدود',
  articlePhotosUnlimited: 'تصاور بلا حدود لكلّ قطعة',
  blankUnlimited: 'فارغ = بلا حدود',
  welcomeLabel: 'أشهر الترحيب (بلاش)',
  welcomeHint: 'يزيدو بعد الأشهر المدفوعة، في أوّل اشتراك للشريك برك. 0 = بلاش.',
  branchesIncluded: 'فروع في الباك (غير المقرّ)',
  branchPrice: 'سوم الفرع الزايد في الشهر',
  branchPriceHint: 'فارغ = الباك ما ياخذش فروع زايدة.',
}

const FR: PackOfferText = {
  unlimited: 'Illimité',
  freeMonths: (n) => `${n} mois offert${n > 1 ? 's' : ''}`,
  welcome: (n) => `1er abonnement : 1 mois payé, ${n} mois offert${n > 1 ? 's' : ''} en plus`,
  welcomeTag: (n) => `+${n} mois offert${n > 1 ? 's' : ''}`,
  invoiceFree: (n) => `${n} mois offert${n > 1 ? 's' : ''} — cadeau du 1er abonnement`,
  invoiceFreeNote: 'Au premier abonnement seulement, après les mois payés.',
  branches: (included, price) =>
    included > 0
      ? `Votre siège et ${included} agence${included > 1 ? 's' : ''} de plus dans le pack${price ? `, puis ${price} par mois par agence` : ''}`
      : price
        ? `Ajoutez des agences, ${price} par mois chacune`
        : null,
  branchesClosed: (packs) => `Votre pack comprend votre siège seulement. Pour ajouter une agence, passez à ${packs}.`,
  branchesPaid: (price) => `Une agence en plus : ${price} par mois, sur la prochaine facture.`,
  photosUnlimited: 'Vos photos sans limite',
  catalogsUnlimited: 'Vos catalogues sans limite',
  articlePhotosUnlimited: 'Photos sans limite par article',
  blankUnlimited: 'Vide = illimité',
  welcomeLabel: 'Mois de bienvenue (offerts)',
  welcomeHint: 'Ajoutés après les mois payés, au premier abonnement du partenaire seulement. 0 = aucun.',
  branchesIncluded: 'Agences dans le pack (hors siège)',
  branchPrice: 'Prix mensuel d’une agence en plus',
  branchPriceHint: 'Vide = le pack ne prend pas d’agence en plus.',
}

export const packOfferText = (locale: Locale): PackOfferText => (locale === 'fr' ? FR : AR)

/**
 * The lines a pack's card adds under its price: the welcome months, its branches, its unlimited photos and catalogues.
 * A price is written as /packs writes it inside a sentence («30 د.ت»). A free pack has no welcome months.
 */
export function packOfferLines(
  locale: Locale,
  pack: { is_free?: boolean; welcome_free_months?: number; branches_included?: number; branch_monthly_price?: number | null; max_photos?: number; max_catalogs?: number },
  money: (n: number) => string = (n) => `${formatNumber(n, Number.isInteger(n) ? 0 : 3)} ${currencyLabel(locale)}`
): string[] {
  const o = packOfferText(locale)
  const welcome = pack.is_free ? 0 : (pack.welcome_free_months ?? 0)
  const price = pack.branch_monthly_price ?? 0
  const branches = o.branches(pack.branches_included ?? 0, price > 0 ? money(price) : null)
  return [
    ...(welcome > 0 ? [o.welcome(welcome)] : []),
    ...(branches ? [branches] : []),
    ...(pack.max_photos !== undefined && !Number.isFinite(pack.max_photos) ? [o.photosUnlimited] : []),
    ...(pack.max_catalogs !== undefined && !Number.isFinite(pack.max_catalogs) ? [o.catalogsUnlimited] : []),
  ]
}
