import type { SearchKind } from '@/lib/admin-search'
import type { Locale } from '@/lib/i18n'

/**
 * The admin search (owner 10/12/2026). Its texts live here, not in ar.ts / fr.ts (several builders work on those at the
 * same time). The states keep their names from the main dictionary.
 */

const AR = {
  label: 'البحث في الإدارة',
  placeholder: 'ابحث: صفحة، مشروع، حريف، رمز، تليفون…',
  open: 'ابحث',
  close: 'سكّر',
  clear: 'امسح',
  recent: 'فتحتهم مؤخّراً',
  // the admin pages and their actions (lib/admin-pages.ts): found at every key, first
  pages: 'صفحات',
  recentPages: 'صفحات حلّيتها مؤخّراً',
  clearRecent: 'امسح القائمة',
  emptyRecent: 'اكتب صفحة («فواتير»، «sms»)، اسم، رمز (PRJ-0001، DEM-13…)، تليفون، ولاية…',
  short: 'زيد حرف باش نبداو نلوّجو',
  searching: 'قاعد نلوّج…',
  // «{q}»: what was typed
  none: 'ما لقينا شيء لـ «{q}»',
  noneHint: 'جرّب الرمز وحدو، ولّا جزء من الاسم، ولّا آخر أرقام التليفون.',
  failed: 'البحث ما خدمش. عاود بعد لحظة.',
  seeAll: 'شوف الكلّ',
  more: 'زيد',
  // a list searched from the box: «بحث: تجربه» as a chip; × takes it off
  chip: 'بحث:',
  chipClear: 'امسح البحث',
  keys: '↑ ↓ تختار · Enter تحلّ · Esc تسكّر',
  // «{n}»: the number of results shown
  count: '{n} {n|نتيجة|نتائج}',
  groups: {
    project: 'المشاريع',
    client: 'الحرفاء',
    request: 'المطالب',
    quote: 'الديفيات',
    offer: 'العروض للحرفاء',
    worker: 'الخدّامة',
    staff: 'الفريق',
    supplier: 'الشركاء والمزوّدون',
    prospect: 'الشركاء المحتملون',
    purchase: 'طلبات الشراء',
    order: 'الطلبيات',
    invoice: 'فواتير الباكات',
    expense: 'المصاريف',
    material: 'الموادّ',
    mission: 'مهام المعماريين',
  } satisfies Record<SearchKind, string>,
  general: 'مصاريف عامّة',
  inactive: 'موش خدّام',
  suspended: 'موقوف',
  salesAgent: 'عون تجاري · شنو عمل',
  cancelled: 'ملغى',
  perDay: 'في النهار',
  version: 'نسخة {n}',
}

type Texts = { [K in keyof typeof AR]: (typeof AR)[K] extends string ? string : { [G in keyof (typeof AR)[K]]: string } }

const FR: Texts = {
  label: 'Recherche dans l’administration',
  placeholder: 'Chercher : page, projet, client, code, téléphone…',
  open: 'Chercher',
  close: 'Fermer',
  clear: 'Effacer',
  recent: 'Ouverts récemment',
  pages: 'Pages',
  recentPages: 'Pages visitées récemment',
  clearRecent: 'Vider la liste',
  emptyRecent: 'Une page (« factures », « sms »), un nom, un code (PRJ-0001, DEM-13…), un téléphone, un gouvernorat…',
  short: 'Encore une lettre pour lancer la recherche',
  searching: 'Recherche…',
  none: 'Rien trouvé pour « {q} »',
  noneHint: 'Essayez le code seul, une partie du nom ou les derniers chiffres du téléphone.',
  failed: 'La recherche a échoué. Réessayez dans un instant.',
  seeAll: 'Tout voir',
  more: 'Plus',
  chip: 'Recherche :',
  chipClear: 'Effacer la recherche',
  keys: '↑ ↓ choisir · Entrée ouvrir · Échap fermer',
  count: '{n} {n|résultat|résultats}',
  groups: {
    project: 'Projets',
    client: 'Clients',
    request: 'Demandes',
    quote: 'Devis',
    offer: 'Offres aux clients',
    worker: 'Ouvriers',
    staff: 'Équipe',
    supplier: 'Partenaires et fournisseurs',
    prospect: 'À contacter',
    purchase: 'Demandes d’achat',
    order: 'Commandes',
    invoice: 'Factures des packs',
    expense: 'Dépenses',
    material: 'Matériaux',
    mission: 'Missions d’architectes',
  },
  general: 'Dépenses générales',
  inactive: 'Inactif',
  suspended: 'Suspendu',
  salesAgent: 'Commercial · son activité',
  cancelled: 'Annulée',
  perDay: 'par jour',
  version: 'version {n}',
}

export type AdminSearchText = Texts
export const adminSearchText = (locale: Locale): AdminSearchText => (locale === 'fr' ? FR : AR)
