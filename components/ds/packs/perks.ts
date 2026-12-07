import type { Locale } from '@/lib/i18n'
import { isUnlimited, type Pack, type PackAudience } from '@/lib/partners'

/**
 * ما يعطيه الباك، بكلام التصميم (packs-data.js: «حتّى 6 تصاور من خدمتك»…) والأيقونة اللي قدّامو — والقواعد هي نفسها
 * متاع components/PackBenefits.tsx (الصفحة القديمة وفضاء الشريك): الأرقام من الباك نفسه (الإدارة)، وكلّ مهنة تقرا
 * اللي يخصّها. ولا سطر يوعد بحاجة ما فمّاش: الهاتف كي الباك يظهّرو، «الواجهة» كي فيه البانيير، «الأوّل» كي مميّز.
 * Packs v2 (main `afcd229`، يتدمج من بعد): الحدود الجديدة (الكاتالوجات، القطع، تصاور كلّ قطعة، المشاريع المرجعية) تتزاد هنا كسطور.
 */

export type PerkRow = { ic: string; t: string; href?: string; top?: boolean }
export type PerkPack = Pick<Pack, 'max_photos' | 'max_articles' | 'shows_phone' | 'has_banner' | 'featured'>

/** العدّ بالتونسي: 1 تصويرة، 2 تصويرتين، 3–10 تصاور، 11 وفوق تصويرة */
const count = (n: number, one: string, two: string, few: string, many: string): string => (n === 1 ? `${n} ${one}` : n === 2 ? two : n <= 10 ? `${n} ${few}` : `${n} ${many}`)
export const photosAr = (n: number): string => count(n, 'تصويرة', 'زوز تصاور', 'تصاور', 'تصويرة')
export const piecesAr = (n: number): string => count(n, 'قطعة', 'زوز قطع', 'قطع', 'قطعة')
/** كلمة «تصاور» وحدها (الرقم في <b> قبلها، فوق الصورة) */
export const photosWord = (n: number, locale: Locale): string => (locale === 'fr' ? (n === 1 ? 'photo sur votre page' : 'photos sur votre page') : `${n >= 3 && n <= 10 ? 'تصاور' : 'تصويرة'} في صفحتك`)

export function perkRows(pack: PerkPack, audience: PackAudience, locale: Locale): PerkRow[] {
  const L = (ar: string, fr: string) => (locale === 'fr' ? fr : ar)
  const rows: PerkRow[] = []
  const photos = pack.max_photos
  // صفحة المهنة
  if (audience === 'architect') rows.push({ ic: 'addressbook', t: L('بلاصتك في «اختار معماريك» باختصاصاتك', 'Votre place dans « Choisissez votre architecte », avec vos spécialités'), href: '/architectes' })
  if (audience === 'interior') rows.push({ ic: 'addressbook', t: L('بلاصتك في «اختار معماريك» مع المعماريين الداخليين', 'Votre place dans « Choisissez votre architecte », parmi les architectes d’intérieur'), href: '/architectes' })
  if (audience === 'bank') rows.push({ ic: 'addressbook', t: L('بلاصتك في صفحة «موّل دارك»', 'Votre place dans la page « Financez votre maison »'), href: '/financement' })
  // الصور
  if (photos > 0) {
    const fr = `Jusqu’à ${photos} photo${photos > 1 ? 's' : ''}`
    if (audience === 'catalogue') rows.push({ ic: 'palette', t: L(`حتّى ${photosAr(photos)} من خدمتك`, `${fr} de votre travail`) })
    else if (audience === 'bank') rows.push({ ic: 'palette', t: L(`حتّى ${photosAr(photos)} لمؤسّستك`, `${fr} de votre établissement`) })
    else rows.push({ ic: 'palette', t: L(`حتّى ${photosAr(photos)} من مشاريعك`, `${fr} de vos projets`) })
  }
  // الكاتالوج (المزوّد برك)
  if (audience === 'catalogue' && pack.max_articles > 0) {
    const n = pack.max_articles
    rows.push({
      ic: 'toolbox',
      t: isUnlimited(n) ? L('قطعك بلا حدّ في كتالوج الاختيارات', 'Vos articles sans limite dans le catalogue des choix') : L(`حتّى ${piecesAr(n)} في كتالوج الاختيارات`, `Jusqu’à ${n} article${n > 1 ? 's' : ''} dans le catalogue des choix`),
      href: '/choix',
    })
    rows.push({ ic: 'house', t: L('الحريف يزيد قطعك لـ«مشروعي» وتدخل في الديفي متاعو', 'Le client ajoute vos articles à « Mon projet » et ils entrent dans son devis') })
  }
  if (audience === 'architect') rows.push({ ic: 'blueprint', t: L('تصاميمك في معرض النماذج، بإسمك وشعارك', 'Vos conceptions dans la galerie des modèles, à votre nom et avec votre logo'), href: '/modeles' })
  // الطلبات
  if (audience === 'bank') rows.push({ ic: 'wallet', t: L('طلبات التمويل توصل لفضاءك، بالمبلغ والمدّة', 'Les demandes de financement arrivent dans votre espace, avec le montant et la durée') })
  else if (audience === 'catalogue') rows.push({ ic: 'mail', t: L('طلبات الحرفاء توصل لفضاءك', 'Les demandes des clients arrivent dans votre espace') })
  else rows.push({ ic: 'mail', t: L('طلبات الاستشارة توصل لفضاءك', 'Les demandes de consultation arrivent dans votre espace') })
  // الهاتف: ظاهر، ولّا الحريف يخلّي نمرتو
  rows.push(pack.shows_phone ? { ic: 'phone', t: L('نمرة تليفونك ظاهرة في صفحتك', 'Votre numéro visible sur votre page') } : { ic: 'phone', t: L('الحريف يخلّي نمرتو وإنت تكلّمو', 'Le client laisse son numéro et vous le rappelez') })
  // البانيير: قطع المزوّد تدور في «واجهة الشركاء»؛ للباقين الشعار مع «شركاء اللّبنة» برك (الواجهة فيها قطع الكاتالوج وحدها)
  if (pack.has_banner)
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
