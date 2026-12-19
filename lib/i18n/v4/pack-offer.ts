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
  /** the same on the yearly plan (Saif 10/12/2026: «the context should change in the yearly plan»): the year paid, the months on top */
  welcomeYear: (n: number) => string
  /** a short tag after a pack's name in a choice: «+3 أشهر بلاش» */
  welcomeTag: (n: number) => string
  /** the invoice and pro-forma line, at 0 */
  invoiceFree: (n: number) => string
  /** its note: on the first subscription only */
  invoiceFreeNote: string
  /** the perk line of a pack's branches; null = the main place only (nothing to say) */
  branches: (included: number, price: string | null) => string | null
  /** the same on the yearly plan: the price of one more branch for the year */
  branchesYear: (included: number, price: string | null) => string | null
  /** the partner's places page: his pack takes no more branches */
  branchesClosed: (packs: string) => string
  /** the partner's places page: one more is billed */
  branchesPaid: (price: string) => string
  /** sign-up: the pack chosen takes no branch */
  signupClosed: (pack: string, packs: string) => string
  /** sign-up with no pack yet: the branches come with a pack, from the space */
  signupLater: (packs: string) => string
  /** sign-up: the branches written beyond the pack's, and their price */
  branchesBilled: (n: number, price: string) => string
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
  /** «بطاقات اللّبنة» offered with the pack (owner 12/12/2026: 1 / 2 / 4): the line, the short label, the admin field */
  freeCards: (n: number) => string
  freeCardsShort: string
  freeCardsLabel: string
  freeCardsHint: string
  /** «التجربة 3 شهور ببلاش» (Saif 14/12/2026): تعوّض شهور الترحيب */
  trialTitle: (months: number) => string
  trialLine: (months: number, photos: number, articles: number) => string
  /** «والمعماريين زادة» (Saif 19/12/2026): المعماري يقرا مشاريعو، وكي توفى يرجع للمستوى المجّاني (صفحتو ما تتخبّاش) */
  trialLineOffice: (months: number, photos: number, projects: number) => string
  trialEndedOffice: string
  /** the sign-up's pack step (19/12/2026): the trial card, first and chosen */
  trialCardName: (months: number) => string
  trialCardTag: string
  trialSignupLine: (months: number) => string
  trialShort: string
  trialLimits: (photos: number, articles: number) => string
  trialAsk: string
  trialAskHint: string
  trialAsked: string
  trialStart: string
  trialActivateStart: string
  trialTeamHint: (months: number) => string
  trialTag: string
  trialDaysLeft: (days: number, date: string) => string
  trialEnded: string
  trialMonthsLabel: string
  trialMonthsHint: string
  trialChoose: string
}

const freeAr = (n: number): string => (n === 1 ? 'شهر مجّاني' : n === 2 ? 'شهرين مجّانيين' : n <= 10 ? `${n} أشهر مجّانية` : `${n} شهر مجّاني`)
const blashAr = (n: number): string => (n === 1 ? 'شهر بلاش' : n === 2 ? 'شهرين بلاش' : n <= 10 ? `${n} أشهر بلاش` : `${n} شهر بلاش`)
/** «الباك الأساسي» (the Arabic names carry their article), «باك برو» */
/** «3 شهور»، «شهرين»، «شهر» */
const monthsAr = (n: number): string => (n === 1 ? 'شهر' : n === 2 ? 'شهرين' : n <= 10 ? `${n} شهور` : `${n} شهر`)
/** «يوم»، «يومين»، «5 أيّام»، «15 يوم» */
const daysAr = (n: number): string => (n === 1 ? 'يوم' : n === 2 ? 'يومين' : n <= 10 ? `${n} أيّام` : `${n} يوم`)
const photosAr = (n: number): string => (n === 1 ? 'تصويرة وحدة' : n === 2 ? 'زوز تصاور' : n <= 10 ? `${n} تصاور` : `${n} تصويرة`)
const projectsAr = (n: number): string => (n === 1 ? 'مشروع واحد' : n === 2 ? 'زوز مشاريع' : n <= 10 ? `${n} مشاريع` : `${n} مشروع`)
const articlesAr = (n: number): string => (n === 1 ? 'منتوج واحد' : n === 2 ? 'زوز منتوجات' : n <= 10 ? `${n} منتوجات` : `${n} منتوج`)
const packAr = (name: string): string => (name.startsWith('ال') ? `الباك ${name}` : `باك ${name}`)
const branchesAr = (n: number): string => (n === 1 ? 'فرع' : n === 2 ? 'زوز فروع' : n <= 10 ? `${n} فروع` : `${n} فرع`)

const AR: PackOfferText = {
  unlimited: 'بلا حدود',
  freeMonths: freeAr,
  welcome: (n) => `أوّل اشتراك: تخلّص شهر وتاخذ معاه ${blashAr(n)}`,
  welcomeYear: (n) => `أوّل اشتراك: تخلّص العام وتاخذ معاه ${blashAr(n)}، يعني ${12 + n} شهر`,
  welcomeTag: (n) => `+${blashAr(n)}`,
  invoiceFree: (n) => `${freeAr(n)} — هدية أوّل اشتراك`,
  invoiceFreeNote: 'على أوّل اشتراك برك، من بعد الأشهر المدفوعة.',
  branches: (included, price) =>
    included > 0
      ? `مقرّك و${branchesAr(included)} آخر في الباك${price ? `، وكلّ فرع زايد بـ${price} في الشهر` : ''}`
      : price
        ? `تزيد فروع أخرى، كلّ فرع بـ${price} في الشهر`
        : null,
  branchesYear: (included, price) =>
    included > 0
      ? `مقرّك و${branchesAr(included)} آخر في الباك${price ? `، وكلّ فرع زايد بـ${price} في العام` : ''}`
      : price
        ? `تزيد فروع أخرى، كلّ فرع بـ${price} في العام`
        : null,
  branchesClosed: (packs) => `باكك فيه مقرّك برك. باش تزيد فرع، بدّل لـ${packs}.`,
  branchesPaid: (price) => `الفرع الزايد بـ${price} في الشهر، يتحسب في الفاتورة الجاية.`,
  signupClosed: (pack, packs) => `${packAr(pack)} فيه مقرّك برك. باش تزيد فروعك الأخرى، اختار ${packAr(packs)}.`,
  signupLater: (packs) => `فروعك الأخرى تزيدهم من فضاءك، مع ${packAr(packs)}.`,
  branchesBilled: (n, price) => (n === 1 ? `فرع زايد على الباك: ${price} في الشهر` : `${branchesAr(n)} زايدين على الباك: ${price} في الشهر على كلّ فرع`),
  photosUnlimited: 'تصاورك بلا حدود',
  catalogsUnlimited: 'كاتالوجاتك بلا حدود',
  articlePhotosUnlimited: 'تصاور بلا حدود لكلّ قطعة',
  blankUnlimited: 'فارغ = بلا حدود',
  welcomeLabel: 'أشهر الترحيب (بلاش)',
  welcomeHint: 'يزيدو بعد الأشهر المدفوعة، في أوّل اشتراك للشريك برك. 0 = بلاش.',
  branchesIncluded: 'فروع في الباك (غير المقرّ)',
  branchPrice: 'سوم الفرع الزايد في الشهر',
  branchPriceHint: 'فارغ = الباك ما ياخذش فروع زايدة.',
  freeCards: (n) => (n === 1 ? 'بطاقة اللّبنة وحدة مجّانية' : n === 2 ? 'زوز بطاقات اللّبنة مجّانية' : n <= 10 ? `${n} بطاقات اللّبنة مجّانية` : `${n} بطاقة اللّبنة مجّانية`),
  freeCardsShort: 'بطاقات اللّبنة مجّانية',
  freeCardsLabel: 'بطاقات اللّبنة المجّانية',
  freeCardsHint: 'قدّاش من «بطاقة اللّبنة» ياخذ الشريك مجّانية مع الباك. 0 = حتّى وحدة.',
  trialTitle: (m) => `جرّب ${monthsAr(m)} ببلاش`,
  trialLine: (m, photos, articles) => `ابدا بتجربة ${monthsAr(m)} ببلاش: ${photosAr(photos)} في الصفحة و${articlesAr(articles)} في الكاتالوج. بلا بطاقة بنكية وبلا تجديد أوتوماتيكي: كي توفى تختار باك، ولّا صفحتك تتخبّى ومعطياتك تقعد محفوظة.`,
  trialLineOffice: (m, photos, projects) => `ابدا بتجربة ${monthsAr(m)} ببلاش: ${photosAr(photos)} و${projectsAr(projects)} في صفحتك. بلا بطاقة بنكية وبلا تجديد أوتوماتيكي: كي توفى تختار باك، ولّا ترجع للصفحة المجّانية ومعطياتك تقعد محفوظة.`,
  trialEndedOffice: 'التجربة وفات: صفحتك رجعت للمستوى المجّاني ومعطياتك محفوظة. اختار باك باش ترجع تبان بالكلّ.',
  trialCardName: (m) => `${monthsAr(m)} ببلاش`,
  trialCardTag: 'بلا فاتورة',
  trialSignupLine: (m) => `تسجيلك هذا يطلب تجربة ${monthsAr(m)} ببلاش، بلا فاتورة. الفريق يثبّت صفحتك ويوافق.`,
  trialShort: 'بلا بطاقة بنكية · بلا تجديد أوتوماتيكي',
  trialLimits: (photos, articles) => `${photosAr(photos)} · ${articlesAr(articles)}`,
  trialAsk: 'انشر صفحتي بالتجربة',
  trialAskHint: 'فريق اللَّبنة يراجع صفحتك وينشرها، والتجربة تبدا من نهار النشر.',
  trialAsked: 'طلب التجربة',
  trialStart: 'ابدا التجربة',
  // «وافق» (Saif 19/12/2026): the one button the team presses
  trialActivateStart: 'وافق وابدا التجربة',
  trialTeamHint: (m) => `الصفحة تتنشر توّا والتجربة تبدا اليوم، ${monthsAr(m)}، بلا فاتورة. توفى وحدها، والمعطيات تقعد.`,
  trialTag: 'تجربة',
  trialDaysLeft: (d, date) => `التجربة: باقيلك ${daysAr(d)}، حتّى ${date}`,
  trialEnded: 'التجربة وفات: صفحتك متخبّية على العموم ومعطياتك محفوظة. اختار باك باش ترجع تبان.',
  trialMonthsLabel: 'مدّة التجربة (بالشهر)',
  trialMonthsHint: '0 = ما فمّاش تجربة. التصاور والمنتوجات تتبدّل في الباك «تجربة 3 شهور».',
  trialChoose: 'اختار باك',
}

const FR: PackOfferText = {
  unlimited: 'Illimité',
  freeMonths: (n) => `${n} mois offert${n > 1 ? 's' : ''}`,
  welcome: (n) => `1er abonnement : 1 mois payé, ${n} mois offert${n > 1 ? 's' : ''} en plus`,
  welcomeYear: (n) => `1er abonnement : l’année payée, ${n} mois offert${n > 1 ? 's' : ''} en plus, soit ${12 + n} mois`,
  welcomeTag: (n) => `+${n} mois offert${n > 1 ? 's' : ''}`,
  invoiceFree: (n) => `${n} mois offert${n > 1 ? 's' : ''} — cadeau du 1er abonnement`,
  invoiceFreeNote: 'Au premier abonnement seulement, après les mois payés.',
  branches: (included, price) =>
    included > 0
      ? `Votre siège et ${included} agence${included > 1 ? 's' : ''} de plus dans le pack${price ? `, puis ${price} par mois par agence` : ''}`
      : price
        ? `Ajoutez des agences, ${price} par mois chacune`
        : null,
  branchesYear: (included, price) =>
    included > 0
      ? `Votre siège et ${included} agence${included > 1 ? 's' : ''} de plus dans le pack${price ? `, puis ${price} par an par agence` : ''}`
      : price
        ? `Ajoutez des agences, ${price} par an chacune`
        : null,
  branchesClosed: (packs) => `Votre pack comprend votre siège seulement. Pour ajouter une agence, passez à ${packs}.`,
  branchesPaid: (price) => `Une agence en plus : ${price} par mois, sur la prochaine facture.`,
  signupClosed: (pack, packs) => `Le pack ${pack} comprend votre siège seulement. Pour vos autres agences, choisissez ${packs}.`,
  signupLater: (packs) => `Vos autres agences s’ajoutent depuis votre espace, avec le pack ${packs}.`,
  branchesBilled: (n, price) => (n === 1 ? `1 agence en plus du pack : ${price} par mois` : `${n} agences en plus du pack : ${price} par mois chacune`),
  photosUnlimited: 'Vos photos sans limite',
  catalogsUnlimited: 'Vos catalogues sans limite',
  articlePhotosUnlimited: 'Photos sans limite par article',
  blankUnlimited: 'Vide = illimité',
  welcomeLabel: 'Mois de bienvenue (offerts)',
  welcomeHint: 'Ajoutés après les mois payés, au premier abonnement du partenaire seulement. 0 = aucun.',
  branchesIncluded: 'Agences dans le pack (hors siège)',
  branchPrice: 'Prix mensuel d’une agence en plus',
  branchPriceHint: 'Vide = le pack ne prend pas d’agence en plus.',
  freeCards: (n) => `${n} carte${n > 1 ? 's' : ''} Al Labina offerte${n > 1 ? 's' : ''}`,
  freeCardsShort: 'Cartes Al Labina offertes',
  freeCardsLabel: 'Cartes Al Labina offertes',
  freeCardsHint: 'Nombre de cartes Al Labina offertes au partenaire avec le pack. 0 = aucune.',
  trialTitle: (m) => `Essayez ${m} mois gratuitement`,
  trialLine: (m, photos, articles) => `Commencez par ${m} mois d’essai gratuit : ${photos} photos sur la page et ${articles} produits au catalogue. Sans carte bancaire et sans renouvellement automatique : à la fin, vous choisissez un pack, ou votre page est masquée et vos données restent enregistrées.`,
  trialLineOffice: (m, photos, projects) => `Commencez par ${m} mois d’essai gratuit : ${photos} photos et ${projects} projets sur votre page. Sans carte bancaire et sans renouvellement automatique : à la fin, vous choisissez un pack, ou vous revenez à la page gratuite et vos données restent enregistrées.`,
  trialEndedOffice: 'L’essai est terminé : votre page est revenue au niveau gratuit et vos données sont gardées. Choisissez un pack pour tout réafficher.',
  trialCardName: (m) => `${m} mois gratuits`,
  trialCardTag: 'Sans facture',
  trialSignupLine: (m) => `Cette inscription demande ${m} mois d’essai gratuit, sans facture. L’équipe vérifie votre page et valide.`,
  trialShort: 'Sans carte bancaire · sans renouvellement automatique',
  trialLimits: (photos, articles) => `${photos} photo${photos > 1 ? 's' : ''} · ${articles} produit${articles > 1 ? 's' : ''}`,
  trialAsk: 'Publier ma page en essai',
  trialAskHint: 'L’équipe AL LABINA relit votre page et la publie ; l’essai commence le jour de la publication.',
  trialAsked: 'Essai demandé',
  trialStart: 'Lancer l’essai',
  trialActivateStart: 'Valider et lancer l’essai',
  trialTeamHint: (m) => `La page est publiée maintenant et l’essai commence aujourd’hui, ${m} mois, sans facture. Il s’arrête seul, et les données restent.`,
  trialTag: 'Essai',
  trialDaysLeft: (d, date) => `Essai : ${d} jour${d > 1 ? 's' : ''} restant${d > 1 ? 's' : ''}, jusqu’au ${date}`,
  trialEnded: 'L’essai est terminé : votre page est masquée au public et vos données sont gardées. Choisissez un pack pour réapparaître.',
  trialMonthsLabel: 'Durée de l’essai (mois)',
  trialMonthsHint: '0 = pas d’essai. Photos et produits se règlent dans le pack « Essai 3 mois ».',
  trialChoose: 'Choisir un pack',
}

export const packOfferText = (locale: Locale): PackOfferText => (locale === 'fr' ? FR : AR)

/** a price inside a sentence, as /packs writes it («30 د.ت») */
export const packMoney =
  (locale: Locale) =>
  (n: number): string =>
    `${formatNumber(n, Number.isInteger(n) ? 0 : 3)} ${currencyLabel(locale)}`

/**
 * The lines a pack's card adds under its price: the welcome months, its branches, its unlimited photos and catalogues.
 * A price is written as /packs writes it inside a sentence («30 د.ت»). A free pack has no welcome months.
 */
export function packOfferLines(
  locale: Locale,
  pack: { is_free?: boolean; welcome_free_months?: number; branches_included?: number; branch_monthly_price?: number | null; max_photos?: number; max_catalogs?: number; free_cards?: number },
  money: (n: number) => string = packMoney(locale),
  /** a bank takes no free card (owner 12/12/2026) */
  opts: { bank?: boolean } = {}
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
    ...(!pack.is_free && !opts.bank && (pack.free_cards ?? 0) > 0 ? [o.freeCards(pack.free_cards ?? 0)] : []),
  ]
}
