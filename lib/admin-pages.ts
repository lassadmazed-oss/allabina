import { normalizeSearch } from '@/lib/catalogue'

/**
 * Admin PAGE search (owner 10/12/2026: «add in the search a search for pages, not only items; the admin is so big … the
 * whole admin, something smart and clean»). Pure: the index, who sees what, the matching. No database, no network: the
 * box matches pages on the phone itself, at every key (the owner works on a slow hotspot).
 *
 * - One list: a page of the sidebar takes the sidebar's own label, tile and 3D icon (lib/admin-nav.ts → doors.ts); this
 *   index only adds what the sidebar does not hold: the everyday words people type, the pages outside the sidebar and the
 *   main actions inside pages (a sheet to open, a section to reach).
 * - Rights: an entry shows only when its sidebar page shows for this account (the sidebar's rule) AND the account holds
 *   the right the page itself asks for (`right`, pinned to each page.tsx's requireStaff by tests/admin-pages.test.ts).
 * - Words: Arabic, Tunisian (in Arabic letters and in Latin, «flous», «5las»…) and French, all in one string. The folding
 *   (أ إ آ → ا, ة → ه, ى → ي, tashkeel, tatweel, accents, «ال») is the catalogue's normalizeSearch plus a little more here.
 */

export type PageEntry = {
  /** the admin path ('' = the admin home); an action adds its ?query and/or #anchor */
  path: string
  /** the right the page asks for (its requireStaff); none when the page lets any staff in or checks in its own way */
  right?: string
  /** pages outside the sidebar and actions: a dictionary path ('team.addTitle') or the two texts; a sidebar page: its label */
  title?: string | { ar: string; fr: string }
  /** pages outside the sidebar and actions: the sidebar page they live under (they show only when it does) */
  under?: string
  /** a page every staff member may open that the sidebar does not list */
  free?: true
  /** the page's sheet this action opens */
  sheet?: string
  /** an action whose button asks for more than the page: that right too (the page shows it only then) */
  also?: string
  /** the everyday words, every language, spaces between */
  keys: string
}

const A = (ar: string, fr: string) => ({ ar, fr })

/** every static admin page (the test walks app/[locale]/admin and fails on a page missing here), then the actions */
export const PAGE_INDEX: readonly PageEntry[] = [
  // ── today and the files
  { path: '', title: 'nav.dashboard', keys: 'لوحة القيادة اليوم توّا الرئيسية البداية twa lyoum accueil tableau de bord aujourd hui dashboard' },
  { path: '/publications', right: 'media.publish', keys: 'المنشورات منشور بوست نشر فيسبوك انستغرام reseaux sociaux publications post facebook instagram' },
  { path: '/projets', right: 'projects.read', title: 'nav.projects', keys: 'المشاريع مشروع ملفات ملف ديار دار mechrou machrou3 projets projet dossiers dossier' },
  { path: '/notifications', free: true, title: 'notify.title', keys: 'الإشعارات إشعار تنبيهات الجرس notifications alertes cloche' },
  // ── clients and files
  { path: '/suivi', right: 'citizens.read', keys: 'متابعة الحرفاء مراحل كانبان تبع الحريف suivi clients pipeline kanban etapes' },
  { path: '/demandes', right: 'citizens.read', keys: 'المطالب طلبات طلب حريف جديد talab demandes demande nouvelles' },
  { path: '/consultations', right: 'citizens.requests', under: '/demandes', title: 'consultAdmin.title', keys: 'الاستشارات استشارة موعد لقاء consultations consultation rendez vous' },
  // «بطاقة اللّبنة» (11/12/2026)
  { path: '/cartes', right: 'citizens.requests', under: '/demandes', title: { ar: 'بطاقة اللَّبنة', fr: 'Carte Al Labina' }, keys: 'بطاقة البطاقة كارت تخفيض عضوية اشتراك طلبات أرقام شراءات تنتهي carte cartes remise adhésion membre demandes chiffres achats expirent' },
  { path: '/reponses', right: 'citizens.read', keys: 'العروض وأجوبتها جواب قبول ملاحظات رد offres reponses acceptee remarques' },
  { path: '/offres', right: 'citizens.read', under: '/reponses', title: 'offers.adminTitle', keys: 'العروض عرض للحريف offres offre client' },
  { path: '/clients', right: 'citizens.read', keys: 'الحرفاء حريف عملاء كليان klient kliyen clients client citoyens' },
  { path: '/modeles', right: 'citizens.read', keys: 'نماذج المساكن نموذج دار فيلا مخطط modeles modele maisons villa plans' },
  { path: '/corbeille', keys: 'المحذوفات محذوف فسخ حذف سلة corbeille supprimes effaces poubelle' },
  // ── study
  { path: '/devis', right: 'estimates.read', keys: 'الديفيات ديفي تقدير كلفة سومة devi devis estimation chiffrage cout' },
  { path: '/postes', right: 'estimates.read', keys: 'مكتبة البنود بند بنود أشغال postes poste bibliotheque ouvrages' },
  { path: '/postes/nisab', right: 'rates.workitems', under: '/postes', title: 'metres.estimative.ratiosTitle', keys: 'النسب نصاب نسبة ratios metres estimatif' },
  { path: '/tarifs', right: 'estimates.read', keys: 'اليد العاملة والمعدات خدامة أجرة شهرية معدات تعريفة main d oeuvre equipements tarifs salaires' },
  { path: '/lots', right: 'projects.read', keys: 'لوطات الأشغال لوط أشغال lots lot travaux' },
  { path: '/simulateur', right: 'estimates.read', keys: 'المحاكي محاكاة simulateur simulation' },
  { path: '/hasiba', right: 'estimates.read', keys: 'الحاسبة الذكية حاسبة حساب hasiba calculateur calcul' },
  { path: '/lbina', right: 'estimates.read', keys: 'لبنة بلبنة لبنات مراحل البناء lbina brique par brique etapes' },
  // ── sites
  { path: '/chantiers', right: 'sites.work', keys: 'الحضائر حضيرة ورشة شانطي تقارير wercha chantie chantiers chantier rapports' },
  { path: '/montage', right: 'media.publish', keys: 'المونتاج والنشر فيديو تصاور مونتاج montage video photos publication' },
  { path: '/achats', right: 'purchases.read', keys: 'الشراءات شراء مشتريات كوموند chra achats achat commandes bons' },
  { path: '/finances', keys: 'نظرة على الفلوس المالية فلوس مال ميزانية flous finances argent budget vue d ensemble' },
  { path: '/depenses', right: 'budgets.read', keys: 'المصاريف مصروف مصاريف خرجت فلوس masrouf masarif depenses depense frais' },
  { path: '/depenses/analyse', right: 'expenses.analytics', keys: 'تحليل المصاريف تحليل إحصائيات analyse des depenses statistiques' },
  { path: '/kashf', right: 'budgets.read', keys: 'كشف الحساب كشف خلاص الخدامة دفعات سجل خلاص 5las khlas kachf releve de compte paiements ouvriers' },
  { path: '/prestataires', right: 'projects.read', keys: 'مخابر ومكاتب مراقبة مخبر مكتب مراقبة laboratoires laboratoire bureau de controle prestataires' },
  { path: '/missions', right: 'projects.read', keys: 'مهام المعماريين مهمة معماري missions mission architectes architecte' },
  // ── partners and the shop window
  { path: '/fournisseurs', right: 'suppliers.read', keys: 'المزودون مزود الشركاء شريك شركة شركات fournisseurs fournisseur partenaires partenaire societes' },
  { path: '/abonnements', right: 'suppliers.read', keys: 'طلبات الباكات اشتراك اشتراكات abonnements abonnement demandes de pack' },
  { path: '/factures', right: 'suppliers.read', keys: 'الفواتير فاتورة فواتير فلوس خلاص دفع fatoura fatura factura flous factures facture paiement' },
  { path: '/packs', right: 'suppliers.read', keys: 'الباكات والأثمان باك باكات أثمان أسعار عروض packs pack prix tarifs offres' },
  { path: '/choix', right: 'suppliers.read', keys: 'كاتالوج الاختيارات اختيارات قطع منتوجات catalogue des choix articles produits' },
  // منتوجات اللَّبنة (22/12/2026): الصفحة تتثبّت بروحها (requireHouseTeam)، وتبان في البحث كي تبان في القائمة
  { path: '/produits', keys: 'منتوجات اللبنة منتوج زيد هبط سلعة سوم produits al labina ajouter produit article' },
  { path: '/choix/comptes', right: 'users.manage', under: '/choix', title: { ar: 'كونتوات المنتوجات', fr: 'Comptes produits' }, keys: 'كونت كونتوات حسابات منتوجات الإدارة comptes compte produits catalogue' },
  { path: '/publicite', right: 'suppliers.read', keys: 'الإشهار إشهار بانيير إعلان ichhar publicite pub banniere annonce' },
  { path: '/candidatures', right: 'suppliers.read', keys: 'طلبات المهنيين مهني حرفي صنايعي candidatures candidature professionnels artisans' },
  { path: '/prospection', right: 'suppliers.read', keys: 'الشركاء المحتملون شركاء محتملين من نتصل بهم اتصال تليفون عيط prospection prospects appels telephone' },
  // مهمّة من الإدارة للعون (11/12/2026)
  { path: '/prospection/histoires', right: 'suppliers.read', under: '/prospection', title: { ar: 'قصص نجاح الفريق', fr: 'Récits de réussite de l’équipe' }, keys: 'قصة قصّة قصص نجاح النجاح عون تصاور فيديو موافقة histoire histoires récit réussite succès commercial photos vidéo validation' },
  { path: '/prospection/histoires/ecrire', right: 'suppliers.read', under: '/prospection', title: { ar: 'وثّق قصّة النجاح', fr: 'Raconter une réussite' }, keys: 'وثق وثّق اكتب قصة قصّة نجاح écrire raconter récit réussite' },
  { path: '/prospection/mission', right: 'suppliers.followup', under: '/prospection', title: { ar: 'ابعث عون لشركة', fr: 'Envoyer un commercial chez une entreprise' }, keys: 'مهمة مهمّة ابعث عون رونديفو موعد برنامج بلانينغ mission rendez-vous rdv planning commercial envoyer' },
  { path: '/prospection/import', right: 'suppliers.followup', under: '/prospection', title: 'prospects.import.title', keys: 'إدخال قائمة اكسال استيراد import importer excel liste' },
  { path: '/prospection/ouverture', right: 'suppliers.read', under: '/prospection', title: 'opening.title', keys: 'جاهزية الفتح للعموم فتح المنصة الشروط الأهداف ouverture lancement public conditions objectifs' },
  { path: '/prospection/presentation', right: 'suppliers.read', under: '/prospection', title: 'admin3.commercial.title', keys: 'العرض التجاري بريزنتاسيون عرض للشركاء presentation commerciale pitch diapositives' },
  { path: '/prospection/rapport', right: 'suppliers.read', under: '/prospection', title: 'prospects.report.title', keys: 'تقرير الاتصالات تقرير rapport compte rendu prospection' },
  // ── catalogue and prices
  { path: '/materiaux', right: 'catalog.read', keys: 'المواد مادة سيمان حديد ياجور materiaux materiau ciment fer brique' },
  { path: '/materiaux/nouveau', right: 'catalog.materials', under: '/materiaux', title: 'materials.newTitle', keys: 'زيد مادة جديدة ajouter materiau nouveau' },
  { path: '/categories', right: 'catalog.read', keys: 'الأصناف صنف categories categorie' },
  { path: '/unites', right: 'catalog.read', keys: 'الوحدات والتحويلات وحدة تحويل unites unite conversions' },
  { path: '/prix', right: 'prices.read', keys: 'الأسعار سعر سوم أسوام souma prix tarifs' },
  { path: '/prix-marche', right: 'prices.manage', keys: 'مرصد الأسوام السوق observatoire des prix marche' },
  { path: '/prix-marche/nouveau', right: 'prices.manage', under: '/prix-marche', title: 'priceWatch.add', keys: 'زيد سوم السوق ajouter prix marche' },
  // ── settings
  { path: '/utilisateurs', right: 'users.manage', keys: 'الحسابات والأدوار حساب دور صلاحيات الفريق comptes roles utilisateurs equipe droits' },
  { path: '/emails', right: 'users.manage', keys: 'الإيميلات إيميل بريد مايل e-mails email courriel mail' },
  { path: '/sms', right: 'users.manage', keys: 'الرسائل القصيرة رسالة ميساج مساجات sms texto messages' },
  { path: '/statistiques', right: 'stats.read', keys: 'الإحصائيات احصائيات زوار الموقع زائر شكون دخل منين جاو صفحات أرقام statistiques statistique visiteurs visites analytics audience trafic' },
  { path: '/statistiques/parcours', right: 'stats.read', under: '/statistiques', title: A('الطريق للمطلب', 'Parcours vers la demande'), keys: 'الطريق للمطلب وين يوقفو المحاكي مطلب parcours entonnoir conversion simulateur abandon' },
  { path: '/statistiques/gens', right: 'stats.read', under: '/statistiques', title: A('الناس الكلّ', 'Toutes les personnes'), keys: 'الناس الكل أسامي أرقام هواتف تليفونات مستعملين شنوة شاف شنوة عمل آخر دخول utilisateurs personnes noms telephones activite derniere connexion' },
  { path: '/journal', right: 'audit.read', keys: 'سجل التدقيق سجل شكون عمل شنوة تبدل journal des actions audit historique' },
  { path: '/compte', keys: 'حسابي كلمة السر مودباس اسمي تليفوني mot de passe mon compte profil modpass' },
  // the other PC's «فريق اللّبنة» phase 1 and the partners' bin (10/12/2026, merged by the manager)
  { path: '/compte/dossier', free: true, title: A('ملفّي', 'Mon dossier'), keys: 'ملفي ملفّي ملف الموظف عقدي وثائقي mon dossier dossier employe contrat documents' },
  { path: '/compte/prime', free: true, title: A('بريمي', 'Ma prime'), keys: 'بريمي البريم متاعي بريم الثلاثي قدّاش ربحت الشريحة ma prime mes primes trimestre palier' },
  { path: '/equipe', right: 'staff.read', keys: 'الفريق فريق اللبنة ملفات الفريق موظفين موظف عمّال equipe dossiers de l equipe employes personnel' },
  // «الفريق» (12/12/2026): مفتوحين للفريق الكلّ (كلّ واحد يشوف روحو في «نشاطي»)؛ التبديل بـstaff.manage في الصفحة
  { path: '/equipe/activite', title: A('نشاط الفريق', 'Activité de l’équipe'), keys: 'نشاط الفريق نشاطي شكون عمل شنوة شنوّة عمل خدمة الفريق النقاط activite de l equipe mon activite qui a fait quoi' },
  { path: '/equipe/points', title: A('النقاط والترتيب', 'Points et classement'), keys: 'النقاط نقاط الترتيب ترتيب الأوّل تحفيز قواعد النقاط points classement motivation regles des points' },
  { path: '/equipe/akhbar', title: A('أخبار الفريق', 'Nouvelles de l’équipe'), keys: 'أخبار الفريق خبر أخبار إنجازات تهنئة تذكير nouvelles de l equipe annonce reussites' },
  { path: '/equipe/fonctions', right: 'staff.read', under: '/equipe', title: A('المناصب والأقسام', 'Postes et services'), keys: 'المناصب منصب الأقسام قسم postes poste services service fonctions' },
  { path: '/equipe/organigramme', right: 'staff.read', under: '/equipe', title: A('الهيكل', 'Organigramme'), keys: 'الهيكل هيكل التنظيم organigramme organisation hierarchie' },
  { path: '/equipe/primes', right: 'staff.read', under: '/equipe', title: A('قواعد البريم', 'Règles des primes'), keys: 'قواعد البريم بريم المردودية بريمة حوافز تحفيز نسبة شرائح صندوق الفريق primes prime de rendement bonus commissions paliers cagnotte' },
  { path: '/equipe/primes/simulateur', right: 'staff.read', under: '/equipe', title: A('محاكي البريم', 'Simulateur des primes'), keys: 'محاكي البريم محاكاة شنو يربح كلفة الفريق simulateur primes simulation cout equipe' },
  { path: '/equipe/primes/trimestre', right: 'staff.read', under: '/equipe', title: A('البريم في الثلاثي', 'Les primes du trimestre'), keys: 'البريم في الثلاثي الثلاثي بريم الفريق شكون قدّاش العدّاد primes trimestre equipe compteur' },
  { path: '/equipe/primes/kashf', under: '/equipe', title: A('كشف البريم', 'Relevé des primes'), keys: 'كشف البريم كشف الثلاثي سكّر الثلاثي اقبل الكشف خلاص البريم زيادة خصم releve des primes cloture validation paiement prime retenue' },
  { path: '/equipe/primes/kashf/imprimer', under: '/equipe', title: A('اطبع كشف البريم', 'Imprimer le relevé des primes'), keys: 'اطبع الكشف طباعة كشف البريم امضاء المالية imprimer releve primes signature finance' },
  { path: '/equipe/primes/kashf/waraqa', under: '/equipe', title: A('ورقة البريم', 'Fiche de prime'), keys: 'ورقة البريم اطبع ورقتي استلمت امضاء الموظف fiche de prime imprimer recu signature employe' },
  { path: '/corbeille/partenaires', right: 'suppliers.delete', under: '/corbeille', title: 'trash.partners.purgeTitle', keys: 'امسح الشركاء نهائيا حذف نهائي شركاء محذوفين purger partenaires suppression definitive corbeille' },
  { path: '/fournisseurs/supprimer', right: 'suppliers.delete', under: '/fournisseurs', title: 'trash.partners.pickTitle', keys: 'احذف شركاء حذف شريك فسخ شركة supprimer partenaires supprimer entreprise' },
  { path: '/outils', keys: 'كل الإعدادات إعدادات أدوات parametres tous les reglages outils' },
  { path: '/projets/nouveau', right: 'projects.file', under: '/projets', title: 'projects.new', keys: 'مشروع جديد زيد مشروع افتح ملف nouveau projet ajouter creer dossier' },

  // ── actions inside pages (a sheet to open or a section to reach)
  { path: '/clients', right: 'citizens.read', under: '/clients', sheet: 'citizen-new', title: 'citizens.new', keys: 'زيد حريف جديد سجل حريف ajouter client nouveau creer' },
  { path: '/depenses', right: 'budgets.read', under: '/depenses', sheet: 'expense-new', title: 'expenses.new', keys: 'زيد مصروف سجل مصروف دفعت ajouter depense nouvelle saisir' },
  { path: '/devis', right: 'estimates.read', under: '/devis', sheet: 'estimate-settings-sheet', title: 'estimates.settingsTitle', keys: 'إعدادات الديفي هامش أداء reglages devis marge tva' },
  { path: '/categories', right: 'catalog.read', under: '/categories', sheet: 'category-form', title: A('صنف جديد', 'Nouvelle catégorie'), keys: 'زيد صنف ajouter categorie' },
  { path: '/lots', right: 'projects.read', under: '/lots', sheet: 'lot-form', title: A('لوط جديد', 'Nouveau lot'), keys: 'زيد لوط ajouter lot' },
  { path: '/missions', right: 'projects.read', under: '/missions', sheet: 'mission-new', title: 'missions.createTitle', keys: 'زيد مهمة معماري جديدة ajouter mission nouvelle' },
  { path: '/offres', right: 'citizens.read', under: '/reponses', sheet: 'offer-new', title: 'offers.new', keys: 'زيد عرض جديد ajouter offre nouvelle' },
  { path: '/publicite', right: 'suppliers.read', under: '/publicite', sheet: 'ad-new', title: 'ads.newAd', keys: 'زيد إشهار بانيير جديد ajouter publicite nouvelle banniere' },
  { path: '/fournisseurs', right: 'suppliers.read', also: 'suppliers.followup', under: '/fournisseurs', sheet: 'new-company', title: 'v4adminAreas.board.addTitle', keys: 'زيد شريك زيد شركة شريك جديد مزود جديد ajouter partenaire ajouter entreprise nouveau fournisseur nouvelle entreprise' },
  { path: '/sms', right: 'users.manage', under: '/sms', sheet: 'sms-settings', title: A('إعدادات SMS', 'Réglages SMS'), keys: 'إعدادات الرسائل اسم المرسل sender parametres reglages sms expediteur' },
  { path: '/sms#sms-log', right: 'users.manage', under: '/sms', title: A('سجل الرسائل المبعوثة', 'Journal des SMS envoyés'), keys: 'سجل الرسائل وصلت ما وصلتش envoyes journal historique sms log' },
  { path: '/tarifs', right: 'estimates.read', under: '/tarifs', sheet: 'rate-new', title: A('أجرة جديدة', 'Nouveau tarif'), keys: 'زيد أجرة خدام اختصاص ajouter tarif specialite' },
  { path: '/unites', right: 'catalog.read', under: '/unites', sheet: 'unit-new', title: A('وحدة جديدة', 'Nouvelle unité'), keys: 'زيد وحدة ajouter unite' },
  { path: '/unites', right: 'catalog.read', under: '/unites', sheet: 'conversion-new', title: A('تحويل جديد', 'Nouvelle conversion'), keys: 'زيد تحويل ajouter conversion' },
  { path: '/utilisateurs', right: 'users.manage', under: '/utilisateurs', sheet: 'team-open', title: 'team.addTitle', keys: 'زيد عضو للفريق حساب جديد موظف ajouter membre equipe nouveau compte employe' },
  { path: '/utilisateurs#roles-matrix', right: 'users.manage', under: '/utilisateurs', title: A('الأدوار والصلاحيات', 'Rôles et droits'), keys: 'الأدوار الصلاحيات شكون يشوف شنوة roles droits permissions acces' },
  { path: '/factures#invoice-export', right: 'suppliers.read', under: '/factures', title: A('تصدير الفواتير', 'Exporter les factures'), keys: 'تصدير الفواتير اكسال للمحاسب exporter export excel comptable' },
  { path: '/achats#purchase-orders', right: 'purchases.read', under: '/achats', title: A('الطلبيات', 'Bons de commande'), keys: 'الطلبيات كوموند طلبية bons de commande commandes' },
  { path: '/packs?p=settings#pack-panel', right: 'suppliers.read', under: '/packs', title: A('إعدادات الباكات والفاتورة', 'Réglages des packs et factures'), keys: 'الأداء تخفيض سنوي عرض الانطلاق الخصم من المورد tva remise annuelle offre de lancement retenue' },
  { path: '/packs?p=new#pack-panel', right: 'suppliers.read', under: '/packs', title: A('باك جديد', 'Nouveau pack'), keys: 'زيد باك ajouter pack nouveau' },
  { path: '/emails#test', right: 'users.manage', under: '/emails', title: A('إيميل تجربة', 'E-mail de test'), keys: 'جرب إيميل تجربة test essai email' },
]

/** what the box receives for one page or action (built on the server, see lib/admin-pages-server.ts) */
export type SearchPage = {
  href: string
  title: string
  /** the tile, or the page an action lives in */
  sub: string
  /** the 3D icon of its tile (public/ds/icons/ai) */
  ai: string
  sheet?: string
  /** the title plus the words of every language, as written in PAGE_INDEX */
  keys: string
}

/** a dictionary path ('team.addTitle') → its text; '' when it leads nowhere (the test checks every one leads somewhere) */
export function dictText(dict: unknown, path: string): string {
  let at: unknown = dict
  for (const k of path.split('.')) at = at && typeof at === 'object' ? (at as Record<string, unknown>)[k] : undefined
  return typeof at === 'string' ? at : ''
}

/** the admin path an entry opens, without its ?query or #anchor */
export const pathOf = (entry: Pick<PageEntry, 'path'>): string => entry.path.split(/[?#]/)[0]

/** the sidebar page an entry lives under */
export const homeOf = (entry: PageEntry): string => entry.under ?? pathOf(entry)

type Side = { title: string; sub: string; ai: string }

/** the 3D icon of a page no tile holds (the notifications) */
const FREE_AI = 'megaphone'

/**
 * Who sees what, without the request: the sidebar's pages as the sidebar shows them for this account (admin path → label,
 * tile, icon), the rights the account holds, and how to read a dictionary path. Same rule as the sidebar, and the page's own.
 */
export function visiblePages(
  index: readonly PageEntry[],
  base: string,
  side: ReadonlyMap<string, Side>,
  has: (right: string) => boolean,
  staffPast: boolean,
  text: (title: NonNullable<PageEntry['title']>) => string,
): SearchPage[] {
  const out: SearchPage[] = []
  for (const e of index) {
    const home = side.get(base + homeOf(e))
    if (!home && !(e.free && staffPast)) continue
    if ((e.right && !has(e.right)) || (e.also && !has(e.also))) continue
    const title = (e.title ? text(e.title) : '') || home?.title || ''
    if (!title) continue
    // a sidebar page: its tile under the name; a page outside the sidebar or an action: the page it lives in
    const inside = Boolean(e.under || e.sheet || e.path !== pathOf(e))
    const sub = (inside ? home?.title : home?.sub) ?? ''
    out.push({ href: base + e.path, title, sub, ai: home?.ai ?? FREE_AI, sheet: e.sheet, keys: `${title} ${e.keys}` })
  }
  return out
}

/* ───────────────────────── matching ───────────────────────── */

const ARABIC_DIGITS = /[٠-٩]/g

/** one text → its folded words: normalizeSearch, Arabic digits, œ, punctuation off, a leading «ال» off long words */
export function foldWords(text: string): string[] {
  const folded = normalizeSearch(text.replace(ARABIC_DIGITS, (d) => String(d.charCodeAt(0) - 0x660)))
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[ؤ]/g, 'و')
    .replace(/[ئ]/g, 'ي')
  return folded
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((w) => (w.length >= 4 && w.startsWith('ال') ? w.slice(2) : w))
}

/** at most one letter added, dropped, changed or two side by side swapped (Damerau, optimal alignment) */
export function oneEditAway(a: string, b: string): boolean {
  if (a === b) return true
  const la = a.length
  const lb = b.length
  if (Math.abs(la - lb) > 1) return false
  let i = 0
  while (i < la && i < lb && a[i] === b[i]) i += 1
  if (la === lb) {
    if (a.slice(i + 1) === b.slice(i + 1)) return true // one changed
    return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2) // two swapped
  }
  return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1) // one dropped / added
}

/** how well one typed word meets one word of the page: 3 the same, 2 its beginning, 1 one slip away (4+ letters) */
function meet(q: string, w: string): number {
  if (q === w) return 3
  if (q.length >= 2 && w.startsWith(q)) return 2
  if (q.length >= 4 && (oneEditAway(q, w) || (w.length > q.length && oneEditAway(q, w.slice(0, q.length))))) return 1
  return 0
}

export type Folded = { page: SearchPage; title: string[]; words: string[] }

/** fold once, when the pages arrive */
export const foldPages = (pages: readonly SearchPage[]): Folded[] => pages.map((page) => ({ page, title: foldWords(page.title), words: foldWords(page.keys) }))

/**
 * The pages for what was typed: every typed word must meet a word of the page (any order); the title counts more, an
 * exact word more than a beginning, a beginning more than a slip. A page before its actions when they score the same.
 */
export function matchPages(folded: readonly Folded[], q: string, limit = 5): SearchPage[] {
  const typed = foldWords(q).filter((w) => w.length >= 2 || /\d/.test(w))
  if (typed.length === 0) return []
  const scored: { page: SearchPage; score: number; i: number }[] = []
  folded.forEach((f, i) => {
    let score = 0
    for (const q of typed) {
      let best = 0
      for (const w of f.title) best = Math.max(best, meet(q, w) * 1.5)
      if (best < 4.5) for (const w of f.words) best = Math.max(best, meet(q, w))
      if (best === 0) return
      score += best
    }
    if (f.page.sheet || f.page.href.includes('#') || f.page.href.includes('?')) score -= 0.25
    scored.push({ page: f.page, score, i })
  })
  // a page before its own actions when both are found («sms»: the SMS page, then its settings)
  const pageScore = new Map(scored.filter((s) => !s.page.sheet && !/[?#]/.test(s.page.href)).map((s) => [s.page.href, s.score]))
  for (const s of scored) {
    const own = s.page.sheet || /[?#]/.test(s.page.href) ? pageScore.get(s.page.href.split(/[?#]/)[0]) : undefined
    if (own !== undefined && s.score >= own) s.score = own - 0.01
  }
  return scored
    .sort((a, b) => b.score - a.score || a.page.title.length - b.page.title.length || a.i - b.i)
    .slice(0, limit)
    .map((s) => s.page)
}

/* ───────────────────────── the last pages visited ───────────────────────── */

export const RECENT_PAGES = 5

/** the page a pathname belongs to: the index page whose path is the pathname or its longest beginning (a file → its list) */
export function pageOfPath(pages: readonly SearchPage[], pathname: string): SearchPage | null {
  let best: SearchPage | null = null
  for (const p of pages) {
    if (p.sheet || p.href.includes('#') || p.href.includes('?')) continue
    if ((pathname === p.href || pathname.startsWith(`${p.href}/`)) && (!best || p.href.length > best.href.length)) best = p
  }
  return best
}

/** the stored list of the pages visited (hrefs, newest first); anything else stored there reads as none */
export function readVisits(stored: string | null): string[] {
  let list: unknown = []
  try {
    list = JSON.parse(stored ?? '[]')
  } catch {
    list = []
  }
  return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string' && x.length > 0).slice(0, RECENT_PAGES) : []
}

/** an admin address without its language («/ar/admin/sms» → «/sms»): a page visited in either language is one visit */
export const inAdmin = (href: string): string => href.replace(/^\/[a-z]{2}\/admin(?=\/|$)/, '')

/** the stored list with this visit on top (the same page in the other language leaves its place) */
export const pushVisit = (stored: string | null, href: string): string[] => [href, ...readVisits(stored).filter((h) => inAdmin(h) !== inAdmin(href))].slice(0, RECENT_PAGES)

/**
 * The device's memory of the pages visited, per staff account (browser only). Admin page addresses only («/ar/admin/sms»):
 * no name, no number, no code; kept across tabs like lib/ds/wizard-memory.ts, so the empty box offers them the next morning.
 * The items opened (clients' names) stay per tab, in the box's sessionStorage.
 */
const visitKey = (who: string) => `ak-pages-recent:${who}`
export function loadVisits(who: string): string[] {
  try {
    return readVisits(localStorage.getItem(visitKey(who)))
  } catch {
    return []
  }
}
export function saveVisit(who: string, href: string): void {
  try {
    localStorage.setItem(visitKey(who), JSON.stringify(pushVisit(localStorage.getItem(visitKey(who)), href)))
  } catch {
    /* private mode or full: no list, nothing breaks */
  }
}
