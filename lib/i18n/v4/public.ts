/**
 * V4 (agent 1, public pages): put every new text of this track here, Arabic (derja) and French,
 * never in ar.ts / fr.ts. Read it as dict.v4public.<key>. The French object must have the same keys.
 */
export const v4publicAr = {
  // الدخول (connexion): «خلّيني داخل»
  rememberDevice: 'خلّيني داخل في الجهاز هذا',

  // الأبواب الأربعة (ما لقيناهاش، ممنوع، السلّة الفارغة)
  doors: {
    title: 'ولّا ابدأ من هنا',
    start: 'ابدأ مشروعك',
    startSub: 'احسب دارك في دقيقتين',
    models: 'نماذج الديار',
    modelsSub: 'مخطّطات جاهزة بثمنها',
    catalogue: 'الكاتالوج',
    catalogueSub: 'اختار كلّ قطعة في دارك',
    partners: 'الشركاء',
    partnersSub: 'مزوّدين ومعماريين ثقة',
  },

  // ما لقيناهاش (404)
  notFound: {
    chip: 'رابط مكسور',
  },

  // ممنوع
  forbidden: {
    chip: 'باب مسكّر',
  },
}

export const v4publicFr: typeof v4publicAr = {
  rememberDevice: 'Rester connecté sur cet appareil',

  doors: {
    title: 'Ou repartez d’ici',
    start: 'Démarrer mon projet',
    startSub: 'Chiffrez votre maison en 2 minutes',
    models: 'Modèles de maisons',
    modelsSub: 'Des plans prêts, avec leur prix',
    catalogue: 'Catalogue',
    catalogueSub: 'Choisissez chaque pièce',
    partners: 'Partenaires',
    partnersSub: 'Fournisseurs et architectes de confiance',
  },

  notFound: {
    chip: 'Lien introuvable',
  },

  forbidden: {
    chip: 'Accès réservé',
  },
}
