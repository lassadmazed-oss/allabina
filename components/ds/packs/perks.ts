import type { Locale } from '@/lib/i18n'
import { packOfferText } from '@/lib/i18n/v4/pack-offer'
import { currencyLabel, formatNumber } from '@/lib/format'
import { isUnlimited, type Pack, type PackAudience } from '@/lib/partners'

/**
 * ما يعطيه الباك، بكلام التصميم (packs-data.js: «حتّى 6 تصاور من خدمتك»…) والأيقونة اللي قدّامو — والقواعد هي نفسها
 * متاع components/PackBenefits.tsx (الصفحة القديمة وفضاء الشريك): الأرقام من الباك نفسه (الإدارة)، وكلّ مهنة تقرا
 * اللي يخصّها. ولا سطر يوعد بحاجة ما فمّاش: الهاتف كي الباك يظهّرو، «الواجهة» كي فيه البانيير، «الأوّل» كي مميّز.
 * Packs v2 (main `afcd229`): المزوّد يقرا الكاتالوجات والقطع وتصاور كلّ قطعة والمشاريع المرجعية وطلبات التسعيرة؛ المعماري
 * والمعماري الداخلي يقراو المشاريع وتصاور كلّ مشروع والمجموعات عوض «حتّى … تصويرة» (كيما PackBenefits)؛ والخدمة المضافة
 * بلغة القارئ (service_ar / service_fr).
 */

/** `lead`: كلمة بالغامق قبل السطر («الخدمة المضافة:») */
export type PerkRow = { ic: string; t: string; href?: string; top?: boolean; lead?: string }
export type PerkPack = Pick<Pack, 'max_photos' | 'max_articles' | 'shows_phone' | 'has_banner' | 'featured'> &
  Partial<Pick<Pack, 'max_catalogs' | 'max_article_photos' | 'max_ref_projects' | 'max_collections' | 'max_projects' | 'max_project_photos' | 'service_ar' | 'service_fr' | 'welcome_free_months' | 'branches_included' | 'branch_monthly_price' | 'free_cards'>>

/** العدّ بالتونسي: 1 تصويرة، 2 تصويرتين، 3–10 تصاور، 11 وفوق تصويرة */
const count = (n: number, one: string, two: string, few: string, many: string): string => (n === 1 ? `${n} ${one}` : n === 2 ? two : n <= 10 ? `${n} ${few}` : `${n} ${many}`)
export const photosAr = (n: number): string => count(n, 'تصويرة', 'زوز تصاور', 'تصاور', 'تصويرة')
export const piecesAr = (n: number): string => count(n, 'قطعة', 'زوز قطع', 'قطع', 'قطعة')
export const projectsAr = (n: number): string => count(n, 'مشروع', 'زوز مشاريع', 'مشاريع', 'مشروع')
/** الصفة تتبع المعدود (11/12/2026): «25 مشروع مرجعي»، «3 مشاريع مرجعية» — موش «25 مشروع مرجعية» */
const refProjectsAr = (n: number): string => count(n, 'مشروع مرجعي', 'زوز مشاريع مرجعية', 'مشاريع مرجعية', 'مشروع مرجعي')
const collectionsAr = (n: number): string => count(n, 'مجموعة', 'زوز مجموعات', 'مجموعات', 'مجموعة')
const catalogsAr = (n: number): string => count(n, 'كاتالوج', 'زوز كاتالوجات', 'كاتالوجات', 'كاتالوج')
const frN = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`
/** كلمة «تصاور» وحدها (الرقم في <b> قبلها، فوق الصورة) */
export const photosWord = (n: number, locale: Locale): string => (locale === 'fr' ? (n === 1 ? 'photo sur votre page' : 'photos sur votre page') : `${n >= 3 && n <= 10 ? 'تصاور' : 'تصويرة'} في صفحتك`)
/** نفسها للمعماري: المشاريع في ملفّ أعمالو (Packs v2) */
export const projectsWord = (n: number, locale: Locale): string => (locale === 'fr' ? (n === 1 ? 'projet dans votre portfolio' : 'projets dans votre portfolio') : `${n >= 3 && n <= 10 ? 'مشاريع' : 'مشروع'} في ملفّ أعمالك`)

/** `year`: the card shows the yearly price (Saif 10/12/2026: «in the pack details the context should change in the yearly plan») */
export function perkRows(pack: PerkPack, audience: PackAudience, locale: Locale, year = false, simple = false): PerkRow[] {
  const L = (ar: string, fr: string) => (locale === 'fr' ? fr : ar)
  const rows: PerkRow[] = []
  const o = packOfferText(locale)
  const photos = pack.max_photos
  // owner 10/12/2026: the welcome months first — «they pay one month and they get the 2 or 3 or 4 free»
  const welcome = pack.welcome_free_months ?? 0
  if (welcome > 0 && !simple) rows.push({ ic: 'medal', t: year ? o.welcomeYear(welcome) : o.welcome(welcome), top: true })
  const arch = audience === 'architect' || audience === 'interior'
  // صفحة المهنة
  if (audience === 'architect') rows.push({ ic: 'addressbook', t: L('بلاصتك في «اختار معماريك» باختصاصاتك', 'Votre place dans « Choisissez votre architecte », avec vos spécialités'), href: '/architectes' })
  if (audience === 'interior') rows.push({ ic: 'addressbook', t: L('بلاصتك في «اختار معماريك» مع المعماريين الداخليين', 'Votre place dans « Choisissez votre architecte », parmi les architectes d’intérieur'), href: '/architectes' })
  if (audience === 'bank') rows.push({ ic: 'addressbook', t: L('بلاصتك في صفحة «موّل دارك»', 'Votre place dans la page « Financez votre maison »'), href: '/financement' })
  // ملفّ الأعمال (Packs v2): المعماري يقرا المشاريع وتصاور كلّ مشروع والمجموعات، موش «حتّى … تصويرة»
  const projects = pack.max_projects ?? 0
  if (arch && projects > 0 && !simple) {
    rows.push({ ic: 'house', t: L(`حتّى ${projectsAr(projects)} في ملفّ أعمالك`, `Jusqu’à ${frN(projects, 'projet', 'projets')} dans votre portfolio`) })
    const per = pack.max_project_photos ?? 0
    if (per > 0) rows.push({ ic: 'palette', t: L(`حتّى ${photosAr(per)} لكلّ مشروع`, `Jusqu’à ${frN(per, 'photo', 'photos')} par projet`) })
    const cols = pack.max_collections ?? 0
    if (cols > 0) rows.push({ ic: 'compass', t: L(`حتّى ${collectionsAr(cols)} تجمع فيها أعمالك`, `Jusqu’à ${frN(cols, 'collection', 'collections')} pour classer vos projets`) })
  }
  // الصور
  // «PACK 299: catalog and post images UNLIMITED» (Infinity: lib/pack-limits.ts)
  if (simple) {
    // the figures are in the card's table (specRows)
  } else if (!Number.isFinite(photos) && !(arch && projects > 0)) rows.push({ ic: 'palette', t: o.photosUnlimited })
  else if (photos > 0 && !(arch && projects > 0)) {
    const fr = `Jusqu’à ${photos} photo${photos > 1 ? 's' : ''}`
    if (audience === 'catalogue') rows.push({ ic: 'palette', t: L(`حتّى ${photosAr(photos)} من خدمتك`, `${fr} de votre travail`) })
    else if (audience === 'bank') rows.push({ ic: 'palette', t: L(`حتّى ${photosAr(photos)} لمؤسّستك`, `${fr} de votre établissement`) })
    else rows.push({ ic: 'palette', t: L(`حتّى ${photosAr(photos)} من مشاريعك`, `${fr} de vos projets`) })
  }
  // الكاتالوج (المزوّد برك)
  const catalogs = pack.max_catalogs ?? 0
  if (simple) {
    // in the table
  } else if (audience === 'catalogue' && !Number.isFinite(catalogs)) rows.push({ ic: 'addressbook', t: o.catalogsUnlimited })
  else if (audience === 'catalogue' && catalogs > 0) rows.push({ ic: 'addressbook', t: L(`حتّى ${catalogsAr(catalogs)} تقسم فيهم قطعك`, `Jusqu’à ${frN(catalogs, 'catalogue', 'catalogues')} pour ranger vos articles`) })
  if (audience === 'catalogue' && pack.max_articles > 0 && simple) rows.push({ ic: 'house', t: L('قطعك تدخل في ديفي الحريف', 'Vos articles entrent dans le devis du client') })
  else if (audience === 'catalogue' && pack.max_articles > 0) {
    const n = pack.max_articles
    rows.push({
      ic: 'toolbox',
      t: isUnlimited(n) ? L('قطعك بلا حدّ في كتالوج الاختيارات', 'Vos articles sans limite dans le catalogue des choix') : L(`حتّى ${piecesAr(n)} في كتالوج الاختيارات`, `Jusqu’à ${n} article${n > 1 ? 's' : ''} dans le catalogue des choix`),
      href: '/choix',
    })
    const per = pack.max_article_photos ?? 0
    if (!Number.isFinite(per)) rows.push({ ic: 'upload', t: o.articlePhotosUnlimited })
    else if (per > 0) rows.push({ ic: 'upload', t: L(`حتّى ${photosAr(per)} لكلّ قطعة`, `Jusqu’à ${frN(per, 'photo', 'photos')} par article`) })
    rows.push({ ic: 'house', t: L('الحريف يزيد قطعك لـ«مشروعي» وتدخل في الديفي متاعو', 'Le client ajoute vos articles à « Mon projet » et ils entrent dans son devis') })
  }
  const refs = pack.max_ref_projects ?? 0
  if (audience === 'catalogue' && refs > 0 && !simple) rows.push({ ic: 'crane', t: L(`حتّى ${refProjectsAr(refs)} في صفحتك (توريد ولّا توريد وتركيب)`, `Jusqu’à ${frN(refs, 'projet de référence', 'projets de référence')} sur votre page (fourniture ou pose)`) })
  // الفروع (owner 10/12/2026): per pack — the main place, the ones included, each one more per month
  if (audience === 'catalogue' || audience === 'bank') {
    const price = pack.branch_monthly_price ?? null
    // on the yearly plan a branch more is billed for the 12 months, without the year's discount (quoteSubscription)
    const shown = price !== null && price > 0 ? (year ? Math.round(price * 12 * 1000) / 1000 : price) : null
    const words = shown !== null ? `${formatNumber(shown, Number.isInteger(shown) ? 0 : 3)} ${currencyLabel(locale)}` : null
    const line = year ? o.branchesYear(pack.branches_included ?? 0, words) : o.branches(pack.branches_included ?? 0, words)
    if (line) rows.push({ ic: 'shop', t: line })
  }
  // طلبات التسعيرة: في الباكات الكلّ
  if (audience === 'catalogue' && !simple) rows.push({ ic: 'pricetag', t: L('طلبات التسعيرة توصلك وتجاوب عليها: عرض، تفاصيل، بديل ولّا اعتذار', 'Les demandes de prix vous arrivent et vous y répondez : offre, détails, alternative ou refus') })
  if (audience === 'architect') rows.push({ ic: 'blueprint', t: L('تصاميمك في معرض النماذج، بإسمك وشعارك', 'Vos conceptions dans la galerie des modèles, à votre nom et avec votre logo'), href: '/modeles' })
  // الطلبات
  if (audience === 'bank') rows.push({ ic: 'wallet', t: L('طلبات التمويل توصل لفضاءك، بالمبلغ والمدّة', 'Les demandes de financement arrivent dans votre espace, avec le montant et la durée') })
  else if (audience === 'catalogue' && simple) rows.push({ ic: 'mail', t: L('طلبات الحرفاء والتسعيرة توصل لفضاءك', 'Les demandes des clients et de prix arrivent dans votre espace') })
  else if (audience === 'catalogue') rows.push({ ic: 'mail', t: L('طلبات الحرفاء توصل لفضاءك', 'Les demandes des clients arrivent dans votre espace') })
  else rows.push({ ic: 'mail', t: L('طلبات الاستشارة توصل لفضاءك', 'Les demandes de consultation arrivent dans votre espace') })
  // الهاتف: ظاهر، ولّا الحريف يخلّي نمرتو
  rows.push(pack.shows_phone ? { ic: 'phone', t: L('نمرة تليفونك ظاهرة في صفحتك', 'Votre numéro visible sur votre page') } : { ic: 'phone', t: L('الحريف يخلّي نمرتو وإنت تكلّمو', 'Le client laisse son numéro et vous le rappelez') })
  // الخدمة المضافة (Packs v2): بلغة القارئ، وكي ما فمّاش ترجمة باللغة الأخرى
  const service = locale === 'fr' ? pack.service_fr || pack.service_ar : pack.service_ar || pack.service_fr
  if (service) rows.push({ ic: 'handshake', lead: L('الخدمة المضافة:', 'Service inclus :'), t: service })
  // البانيير: قطع المزوّد تدور في «واجهة الشركاء»؛ للباقين الشعار مع «شركاء اللّبنة» برك (الواجهة فيها قطع الكاتالوج وحدها)
  if (pack.has_banner && simple)
    rows.push({ ic: 'megaphone', t: audience === 'catalogue' ? L('قطعك وشعارك في الصفحة الأولى', 'Vos articles et votre logo en page d’accueil') : L('شعارك في الصفحة الأولى', 'Votre logo en page d’accueil'), href: '' })
  else if (pack.has_banner)
    rows.push(
      audience === 'catalogue'
        ? { ic: 'megaphone', t: L('قطعك تدور بتصاورها في واجهة الشركاء في الصفحة الأولى، وشعارك مع شركاء اللّبنة', 'Vos articles défilent avec leurs photos dans la vitrine de la page d’accueil, et votre logo parmi les partenaires d’Al Labina'), href: '' }
        : { ic: 'megaphone', t: L('شعارك مع شركاء اللّبنة في الصفحة الأولى', 'Votre logo parmi les partenaires d’Al Labina, sur la page d’accueil'), href: '' },
    )
  // المميّز: الأوّل في قائمتو
  if (pack.featured) {
    const top = {
      catalogue: L('أوّل واحد في الدليل وفي الكتالوج', 'En tête de l’annuaire et du catalogue'),
      architect: L('أوّل واحد في قائمة المعماريين', 'En tête de la liste des architectes'),
      interior: L('أوّل واحد في قائمة المعماريين الداخليين', 'En tête de la liste des architectes d’intérieur'),
      bank: L('أوّل واحد في قائمة البنوك', 'En tête de la liste des banques'),
    }[audience]
    rows.push({ ic: 'trophy', t: top, top: true })
  }
  return rows
}

/** a figure of the card's table: Infinity = no limit, 0 = not in this pack («—») */
export type SpecRow = { k: string; label: string; v: number }

/**
 * «صفحة الباكات أبسط» (صاحب المشروع 12/12/2026، «كروت أبسط»): أرقام الباك في جدول قصير، نفس السطور بنفس الترتيب في
 * الكروت الكلّ متاع المهنة، باش الباكات يتقراو جنب بعضهم. الباقي سطور قصار (perkRows بـ`simple`).
 */
export function specRows(pack: PerkPack, audience: PackAudience, locale: Locale): SpecRow[] {
  const L = (ar: string, fr: string) => (locale === 'fr' ? fr : ar)
  const rows: SpecRow[] = []
  if (audience === 'architect' || audience === 'interior') {
    rows.push({ k: 'projects', label: L('مشاريع في ملفّ أعمالك', 'Projets dans votre portfolio'), v: pack.max_projects ?? 0 })
    rows.push({ k: 'projectPhotos', label: L('تصاور لكلّ مشروع', 'Photos par projet'), v: pack.max_project_photos ?? 0 })
    rows.push({ k: 'collections', label: L('مجموعات لأعمالك', 'Collections de projets'), v: pack.max_collections ?? 0 })
  } else {
    rows.push({ k: 'photos', label: audience === 'bank' ? L('تصاور لمؤسّستك', 'Photos de votre établissement') : L('تصاور في صفحتك', 'Photos sur votre page'), v: pack.max_photos })
    if (audience === 'catalogue') {
      rows.push({ k: 'catalogs', label: L('كاتالوجات', 'Catalogues'), v: pack.max_catalogs ?? 0 })
      rows.push({ k: 'articles', label: L('قطع في كتالوج الاختيارات', 'Articles au catalogue des choix'), v: pack.max_articles })
      rows.push({ k: 'articlePhotos', label: L('تصاور لكلّ قطعة', 'Photos par article'), v: pack.max_article_photos ?? 0 })
      rows.push({ k: 'refProjects', label: L('مشاريع مرجعية', 'Projets de référence'), v: pack.max_ref_projects ?? 0 })
    }
  }
  // the banks take no free card (owner 12/12/2026: «البنوك لا ما نعطيهمش»), even with the same packs
  if (audience !== 'bank') rows.push({ k: 'cards', label: packOfferText(locale).freeCardsShort, v: pack.free_cards ?? 0 })
  return rows
}
