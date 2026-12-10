import type { Locale } from '@/lib/i18n'

/**
 * كلام لوحة «Prospection» كيما مزاد (10/12/2026). `{n}` يتبدّل بعدد.
 * الأرقام في الكلام تتكتب بالدوال متاع الأرقام، موش هنا (الفاصل U+00A0، ما يتقلبش).
 */
const ar = {
  title: 'الشركاء المحتملون',
  eyebrow: 'الشركات',
  sub: 'الشركات اللي نمشيولها: العون التجاري يزورها، يورّيها الديمو والباكات، وهي تحلّ حسابها وحدها من رابط الدعوة.',
  newCompany: 'شركة جديدة لقيتها',
  demo: 'ديمونستراسيون',
  partners: 'الشركاء',
  partnersHint: 'القائمة الكاملة، التوزيع على الفريق، والباكات',
  report: 'تقرير الجمعة',
  reportHint: 'أرقام الجمعة والأهداف',
  more: 'زيد',
  close: 'سكّر',
  tiles: {
    visits: 'زيارات اليوم',
    left: 'باقي {n} اليوم',
    reached: 'كمّلت هدف اليوم',
    team: 'الفريق الكلّ',
    yes: 'قالو إيه اليوم',
    accounts: 'حلّو حسابهم اليوم',
    due: 'عاود ارجعلها',
    dueHint: 'نهارها جا',
  },
  who: { all: 'الكلّ', mine: 'متاعي' },
  groups: { all: 'الكلّ', suppliers: 'مزوّدين وشركات', architects: 'معماريين' },
  columns: { visit: 'نزوروها', visited: 'زرناها', yes: 'قالت إيه', account: 'حلّت حسابها' },
  empty: {
    visit: 'ما فمّا حتّى شركة تستنّى زيارة.',
    visited: 'حتّى شركة ما تستنّى ردّ.',
    yes: 'حتّى شركة ما قالت إيه مازال.',
    account: 'حتّى شركة ما حلّت حسابها مازال.',
  },
  moreHidden: 'و{n} أخرى',
  fiveOnly: 'تبانلك 5 برك. كي تزور وحدة، تطلع اللي بعدها.',
  tags: {
    due: 'عاود ارجعلها',
    noPhone: 'بلا تليفون',
    review: 'قيد المراجعة',
    active: 'ظاهرة',
    postponed: 'مأجّلة',
    refused: 'رفضت',
  },
  unassigned: 'بلا عون',
  closed: 'مأجّلة ولّا رفضت ({n})',
  noTask: 'باش تسجّل زيارة، اطلب من المدير مهمّة «عرض الشركات» على بطاقتك.',
  team: {
    title: 'حصيلة الفريق',
    mine: 'حصيلتي',
    ranges: { day: 'اليوم', week: 'الجمعة هذي', month: 'الشهر هذا' },
    member: 'العون',
    visits: 'زيارات',
    yes: 'قالو إيه',
    accounts: 'حلّو حساب',
    refused: 'رفضو',
    empty: 'ما فمّا حتّى خدمة في المدّة هذي.',
  },
}

export type ProspectionBoardDict = typeof ar

const fr: ProspectionBoardDict = {
  title: 'Prospection',
  eyebrow: 'Entreprises',
  sub: 'Les entreprises à visiter : le commercial leur montre la démo et les packs, puis elles ouvrent leur compte elles-mêmes avec le lien d’invitation.',
  newCompany: 'Nouvelle entreprise trouvée',
  demo: 'Démonstration',
  partners: 'Les partenaires',
  partnersHint: 'La liste complète, la répartition dans l’équipe et les packs',
  report: 'Rapport du vendredi',
  reportHint: 'Les chiffres de la semaine et les objectifs',
  more: 'Plus',
  close: 'Fermer',
  tiles: {
    visits: 'Visites aujourd’hui',
    left: 'Encore {n} aujourd’hui',
    reached: 'Objectif du jour atteint',
    team: 'Toute l’équipe',
    yes: 'Oui aujourd’hui',
    accounts: 'Comptes ouverts aujourd’hui',
    due: 'À relancer',
    dueHint: 'Leur jour est venu',
  },
  who: { all: 'Toutes', mine: 'Les miennes' },
  groups: { all: 'Tous', suppliers: 'Fournisseurs et entreprises', architects: 'Architectes' },
  columns: { visit: 'À visiter', visited: 'Visitée', yes: 'A dit oui', account: 'Compte ouvert' },
  empty: {
    visit: 'Aucune entreprise à visiter.',
    visited: 'Personne en attente de réponse.',
    yes: 'Aucun oui pour l’instant.',
    account: 'Aucun compte ouvert pour l’instant.',
  },
  moreHidden: 'et {n} de plus',
  fiveOnly: 'Vous en voyez 5. Chaque visite fait monter la suivante.',
  tags: {
    due: 'À relancer',
    noPhone: 'Sans téléphone',
    review: 'En vérification',
    active: 'En ligne',
    postponed: 'Reportée',
    refused: 'A refusé',
  },
  unassigned: 'Sans commercial',
  closed: 'Reportées ou refus ({n})',
  noTask: 'Pour noter une visite, demandez au directeur la mission « Présentation aux entreprises » sur votre fiche.',
  team: {
    title: 'Bilan de l’équipe',
    mine: 'Mon bilan',
    ranges: { day: 'Aujourd’hui', week: 'Cette semaine', month: 'Ce mois-ci' },
    member: 'Commercial',
    visits: 'Visites',
    yes: 'Oui',
    accounts: 'Comptes ouverts',
    refused: 'Refus',
    empty: 'Rien sur cette période.',
  },
}

export const prospectionBoardDict = (locale: Locale): ProspectionBoardDict => (locale === 'fr' ? fr : ar)
export const PROSPECTION_BOARD = { ar, fr } as const
