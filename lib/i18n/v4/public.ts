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

  // «نزّل تطبيق اللَّبنة» (/application)
  app: {
    titleA: 'نزّل تطبيق',
    titleB: 'اللَّبنة',
    free: 'مجّاني · بلا متجر · يتحدّث وحدو',
    iosCta: 'كيفاش نزيدها للآيفون',
    mine: 'تليفونك',
    whatTitle: 'شنوّة تلقى فيه',
    cards: [
      { title: 'احسب دارك', sub: 'المحاكي بالثمن في دقيقتين' },
      { title: 'تابع حضيرتك', sub: 'مطلبك وتقدّم الخدمة' },
      { title: 'اختار قطعك', sub: 'الكاتالوج بثمن كلّ قطعة' },
      { title: 'بلا متجر', sub: 'ما ياخذش بلاصة في تليفونك' },
    ],
    stepsTitle: 'ثبّتها في دقيقة',
    stepsSub: 'تليفونك هو الأوّل: تبّع الخطوات بالترتيب.',
    help: 'عندك مشكل في التثبيت؟ عيّطلنا، نعاونوك خطوة بخطوة.',
  },

  // «مهني وتحبّ تخدم مع اللَّبنة؟» (/professionnels)
  pros: {
    chip: 'للمهنيين',
    titleA: 'مهني وتحبّ تخدم مع',
    titleB: 'اللَّبنة؟',
    stepsLabel: 'كيفاش يمشي',
    steps: ['ابعث حرفتك', 'الإدارة تدرسها', 'نكلّموك'],
    formTitle: 'عرّفنا بروحك',
    more: 'زيد على روحك',
    moreSub: 'الخبرة، الولاية، صورة من خدمتك ولّا السي في، الإيميل',
    company: 'عندك شركة تبيع ولّا تخدم؟',
    companyLink: 'افتح فترينتها في اللَّبنة',
  },

  // «مشروعك» (/projet) ورابط المشاركة (/projet/[token])
  projet: {
    chip: 'اختياراتك من الكاتالوج',
    totalAria: 'المجموع',
    picksSub: 'كلّ قطعة بثمنها على قدّ دارك.',
    toChoose: 'مازال ما اخترتش',
    toChooseSub: 'كلّ صنف يحلّ الكاتالوج على قطعو.',
    detail: 'كيفاش تتحسب',
    sharedChip: 'رابط مشاركة',
    readOnly: 'للقراءة',
    sharedCta: 'ابدأ مشروعك إنت زادة',
    send: 'ابعثلنا',
  },
  // الصفحة الأولى، القسم الثاني «شركاؤنا» (#shuraka في التصميم، أمر صاحب المشروع 07/12)
  home: {
    kicker: 'اللي يبنيو معانا',
    title: 'شركاؤنا',
    lead: 'معماريين، مزوّدين وصنايعية نخدمو معاهم من البلان للمفتاح. شوف خدمتهم وأسوامهم، واطلب منهم مباشرة.',
    all: 'كلّ الشركاء',
    featured: 'شريك مميّز',
    join: 'عندك شركة؟ اعرضها معانا',
    joinSub: 'معماري، مزوّد ولّا صنايعي: شركتك تبان هوني.',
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

  app: {
    titleA: 'Installez l’application',
    titleB: 'AL LABINA',
    free: 'Gratuite · sans store · toujours à jour',
    iosCta: 'L’ajouter sur iPhone',
    mine: 'Votre téléphone',
    whatTitle: 'Ce que vous y trouvez',
    cards: [
      { title: 'Chiffrer sa maison', sub: 'Le simulateur, prix en 2 minutes' },
      { title: 'Suivre son chantier', sub: 'Votre demande et l’avancement' },
      { title: 'Choisir ses pièces', sub: 'Le catalogue, prix par pièce' },
      { title: 'Sans store', sub: 'Presque aucune place sur le téléphone' },
    ],
    stepsTitle: 'Installez-la en une minute',
    stepsSub: 'Votre téléphone en premier : suivez les étapes dans l’ordre.',
    help: 'Un souci pour installer ? Appelez-nous, on vous guide pas à pas.',
  },

  pros: {
    chip: 'Professionnels',
    titleA: 'Professionnel du bâtiment :',
    titleB: 'travaillez avec nous',
    stepsLabel: 'Comment ça marche',
    steps: ['Envoyez votre métier', 'La direction l’étudie', 'On vous appelle'],
    formTitle: 'Présentez-vous',
    more: 'En dire plus',
    moreSub: 'Expérience, gouvernorat, photo ou CV, e-mail',
    company: 'Vous avez une entreprise qui vend ou réalise ?',
    companyLink: 'Ouvrez sa vitrine sur Al Labina',
  },

  projet: {
    chip: 'Vos choix du catalogue',
    totalAria: 'Le total',
    picksSub: 'Chaque pièce à son prix, à la taille de votre maison.',
    toChoose: 'Encore à choisir',
    toChooseSub: 'Chaque famille ouvre le catalogue sur ses pièces.',
    detail: 'Le détail du total',
    sharedChip: 'Lien partagé',
    readOnly: 'En lecture',
    sharedCta: 'Démarrer mon projet aussi',
    send: 'Envoyer',
  },
  home: {
    kicker: 'Ils construisent avec nous',
    title: 'Nos partenaires',
    lead: 'Architectes, fournisseurs et artisans avec qui nous travaillons, du plan à la remise des clés. Voyez leurs réalisations et leurs prix, et contactez-les directement.',
    all: 'Tous les partenaires',
    featured: 'Partenaire vedette',
    join: 'Vous avez une entreprise ? Présentez-la avec nous',
    joinSub: 'Architecte, fournisseur ou artisan : votre entreprise apparaît ici.',
  },
}
