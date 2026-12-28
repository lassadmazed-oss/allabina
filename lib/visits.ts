/**
 * «الإحصائيات» (سيف، 23/12/2026) — شنوّة يتسجّل من كلّ زيارة. دوال صافية، بلا قاعدة وبلا متصفّح: الخادم
 * (app/api/visite/route.ts) يخدم بيها، والصفحة (/admin/statistiques) تقرا بيها.
 *
 * القاعدة: صفحة تتسجّل بنوعها («/client/demandes/[id]»)، موش برابطها. الرموز السرّية (رابط ملفّ المشروع، بطاقة) والبحث
 * (?q=…) ما يتسجّلوش. اسم الدار ولّا الشريك يتسجّل كان للصفحات العمومية (item).
 */

export type SeenPage = { page: string; item: string | null }

/** الصفحات العمومية اللي فيها حاجة باسمها: المسار ← «/[…]» والحاجة */
const WITH_ITEM: readonly (readonly [RegExp, string])[] = [
  [/^\/modeles\/(?!s\/)([^/]+)$/, '/modeles/[slug]'],
  [/^\/partenaires\/(?!f\/|filtre$)([^/]+)$/, '/partenaires/[ref]'],
  [/^\/choix\/(?!f\/|filtre$)([^/]+)$/, '/choix/[ref]'],
  [/^\/choix\/([^/]+)\/devis(?:\/suite)?$/, '/choix/[ref]/devis'],
  [/^\/methodes\/([^/]+)$/, '/methodes/[code]'],
  [/^\/realisations\/([^/]+)$/, '/realisations/[slug]'],
]

/** نسخ مخبّية لنفس الصفحة (middleware.ts) — الزائر يشوف العنوان بلاها، لكن رابط مباشر ينجّم يحلّها */
const TWINS: readonly (readonly [RegExp, string])[] = [
  [/^\/modeles\/s\/.*$/, '/modeles'],
  [/^\/partenaires\/(?:f\/.*|filtre)$/, '/partenaires'],
  [/^\/architectes\/(?:f\/.*|filtre)$/, '/architectes'],
  [/^\/choix\/(?:f\/.*|filtre)$/, '/choix'],
  [/^\/packs\/m\/.*$/, '/packs'],
  [/^\/commencer\/(?:f\/.*|filtre|suite)$/, '/commencer'],
  [/^\/simulateur\/(?:r|k)\/.*$/, '/simulateur'],
  [/^\/connexion\/porte$/, '/connexion'],
]

/** أسامي الصفحات العمومية وفضاء الحريف — كلّ صفحة برّا الإدارة لازم تكون هنا (tests/ihsaiyat-2312.test.ts يعدّهم) */
export const PAGE_NAMES: Record<string, { ar: string; fr: string }> = {
  '/': { ar: 'الصفحة الأولى', fr: 'Accueil' },
  '/annuaire': { ar: 'الدليل', fr: 'Annuaire' },
  '/application': { ar: 'التطبيق', fr: 'Application' },
  '/architectes': { ar: 'المعماريين', fr: 'Architectes' },
  '/brique-par-brique': { ar: 'لبنة بلبنة', fr: 'Brique par brique' },
  '/carte-labina': { ar: 'بطاقة اللَّبنة', fr: 'Carte Al Labina' },
  '/carte-labina/demande': { ar: 'طلب بطاقة اللَّبنة', fr: 'Demande de carte' },
  '/carte-labina/v/[token]': { ar: 'بطاقة اللَّبنة: تثبّت', fr: 'Carte Al Labina : vérification' },
  '/choix': { ar: 'الكاتالوج', fr: 'Catalogue' },
  '/choix/[ref]': { ar: 'منتوج', fr: 'Produit' },
  '/choix/[ref]/devis': { ar: 'طلب ديفي على منتوج', fr: 'Demande de devis produit' },
  '/client': { ar: 'فضاء الحريف: مشروعي', fr: 'Espace client : mon projet' },
  '/client/avis': { ar: 'فضاء الحريف: رأيي', fr: 'Espace client : mon avis' },
  '/client/carte': { ar: 'فضاء الحريف: بطاقتي', fr: 'Espace client : ma carte' },
  '/client/chantier': { ar: 'فضاء الحريف: أشغالي', fr: 'Espace client : mes travaux' },
  '/client/demandes/[id]': { ar: 'فضاء الحريف: مطلبي', fr: 'Espace client : ma demande' },
  '/client/demandes/[id]/chantier': { ar: 'فضاء الحريف: أشغال المطلب', fr: 'Espace client : travaux de la demande' },
  '/client/demandes/[id]/complement': { ar: 'فضاء الحريف: يكمّل المطلب', fr: 'Espace client : compléter la demande' },
  '/client/demandes/[id]/offre/[id]': { ar: 'فضاء الحريف: العرض', fr: 'Espace client : l’offre' },
  '/client/demandes/nouvelle': { ar: 'فضاء الحريف: مطلب جديد', fr: 'Espace client : nouvelle demande' },
  '/client/devis': { ar: 'فضاء الحريف: الديفي', fr: 'Espace client : devis' },
  '/client/documents': { ar: 'فضاء الحريف: وثائقي', fr: 'Espace client : mes documents' },
  '/client/profil': { ar: 'فضاء الحريف: حسابي', fr: 'Espace client : mon compte' },
  '/client/projet': { ar: 'فضاء الحريف: ملفّ المشروع', fr: 'Espace client : dossier du projet' },
  '/client/au-revoir': { ar: 'خرج من حسابو', fr: 'Déconnexion' },
  '/client/entrer': { ar: 'دخول الحريف', fr: 'Connexion client' },
  '/client/entrer/code': { ar: 'دخول الحريف: الرمز', fr: 'Connexion client : code' },
  '/client/entrer/email': { ar: 'دخول الحريف: الإيميل', fr: 'Connexion client : e-mail' },
  '/client/inscription': { ar: 'حلّ حساب حريف', fr: 'Création de compte client' },
  '/client/mot-de-passe': { ar: 'كلمة سرّ جديدة', fr: 'Nouveau mot de passe' },
  '/commencer': { ar: 'ابدأ مشروعك', fr: 'Démarrer mon projet' },
  '/commencer/maison': { ar: 'ابدأ مشروعك: الدار', fr: 'Démarrer mon projet : la maison' },
  '/comment-ca-marche': { ar: 'كيفاش نخدمو', fr: 'Comment ça marche' },
  '/conditions': { ar: 'شروط الاستعمال', fr: 'Conditions d’utilisation' },
  '/confidentialite': { ar: 'الخصوصية', fr: 'Confidentialité' },
  '/connexion': { ar: 'الدخول', fr: 'Connexion' },
  '/connexion/espaces': { ar: 'اختيار الفضاء', fr: 'Choix de l’espace' },
  '/contact': { ar: 'اتّصل بينا', fr: 'Contact' },
  '/etapes': { ar: 'مراحل البناء', fr: 'Étapes de construction' },
  '/financement': { ar: 'التمويل', fr: 'Financement' },
  '/fournisseur': { ar: 'فضاء الشركة', fr: 'Espace entreprise' },
  '/fournisseur/apercu': { ar: 'فضاء الشركة: صفحتي كيما تبان', fr: 'Espace entreprise : aperçu' },
  '/fournisseur/apercu/f': { ar: 'فضاء الشركة: صفحتي كيما تبان', fr: 'Espace entreprise : aperçu' },
  '/fournisseur/abonnement': { ar: 'فضاء الشركة: الباك', fr: 'Espace entreprise : pack' },
  '/fournisseur/abonnement/facture/[id]': { ar: 'فضاء الشركة: فاتورة', fr: 'Espace entreprise : facture' },
  '/fournisseur/abonnement/kashf': { ar: 'فضاء الشركة: كشف الحساب', fr: 'Espace entreprise : relevé' },
  '/fournisseur/abonnement/packs': { ar: 'فضاء الشركة: اختيار الباك', fr: 'Espace entreprise : choix du pack' },
  '/fournisseur/abonnement/proforma': { ar: 'فضاء الشركة: بروفورما', fr: 'Espace entreprise : proforma' },
  '/fournisseur/articles': { ar: 'فضاء الشركة: منتوجاتي', fr: 'Espace entreprise : mes articles' },
  '/fournisseur/articles/[id]': { ar: 'فضاء الشركة: منتوج', fr: 'Espace entreprise : article' },
  '/fournisseur/articles/nouvelle': { ar: 'فضاء الشركة: زيد منتوج', fr: 'Espace entreprise : nouvel article' },
  '/fournisseur/carte': { ar: 'فضاء الشركة: بطاقة اللَّبنة', fr: 'Espace entreprise : carte Al Labina' },
  '/fournisseur/clients': { ar: 'فضاء الشركة: حرفائي', fr: 'Espace entreprise : mes clients' },
  '/fournisseur/commandes': { ar: 'فضاء الشركة: الطلبيات', fr: 'Espace entreprise : commandes' },
  '/fournisseur/commandes/[id]': { ar: 'فضاء الشركة: طلبية', fr: 'Espace entreprise : commande' },
  '/fournisseur/compte': { ar: 'فضاء الشركة: حسابي', fr: 'Espace entreprise : mon compte' },
  '/fournisseur/contacts': { ar: 'فضاء الشركة: الرسائل', fr: 'Espace entreprise : contacts' },
  '/fournisseur/contacts/[id]': { ar: 'فضاء الشركة: رسالة', fr: 'Espace entreprise : contact' },
  '/fournisseur/demandes': { ar: 'فضاء الشركة: طلبات الأسعار', fr: 'Espace entreprise : demandes de prix' },
  '/fournisseur/demandes/[id]': { ar: 'فضاء الشركة: طلب سعر', fr: 'Espace entreprise : demande de prix' },
  '/fournisseur/entreprise': { ar: 'فضاء الشركة: معلوماتي', fr: 'Espace entreprise : ma société' },
  '/fournisseur/missions': { ar: 'فضاء الشركة: المهامّ', fr: 'Espace entreprise : missions' },
  '/fournisseur/missions/[id]': { ar: 'فضاء الشركة: مهمّة', fr: 'Espace entreprise : mission' },
  '/fournisseur/modeles': { ar: 'فضاء الشركة: نماذجي', fr: 'Espace entreprise : mes modèles' },
  '/fournisseur/modeles/[id]': { ar: 'فضاء الشركة: نموذج', fr: 'Espace entreprise : modèle' },
  '/fournisseur/parrainage': { ar: 'فضاء الشركة: الإحالة', fr: 'Espace entreprise : parrainage' },
  '/fournisseur/portfolio': { ar: 'فضاء الشركة: أعمالي', fr: 'Espace entreprise : portfolio' },
  '/fournisseur/produits': { ar: 'فضاء الشركة: الموادّ', fr: 'Espace entreprise : produits' },
  '/fournisseur/projets': { ar: 'فضاء الشركة: المشاريع', fr: 'Espace entreprise : projets' },
  '/fournisseur/vitrine': { ar: 'فضاء الشركة: صفحتي للعموم', fr: 'Espace entreprise : ma page' },
  '/fournisseur/vitrine/lieu': { ar: 'فضاء الشركة: بلاصتي', fr: 'Espace entreprise : mon adresse' },
  '/fournisseur/vitrine/photos': { ar: 'فضاء الشركة: تصاوري', fr: 'Espace entreprise : mes photos' },
  '/fournisseur/confirmer': { ar: 'حساب شركة: تأكيد الإيميل', fr: 'Compte entreprise : confirmation' },
  '/fournisseur/inscription': { ar: 'حلّ حساب شركة', fr: 'Création de compte entreprise' },
  '/fournisseur/inscription/verifier': { ar: 'حساب شركة: تثبّت', fr: 'Compte entreprise : vérification' },
  '/interdit': { ar: 'صفحة موش مسموحة', fr: 'Page non autorisée' },
  '/maison-eco': { ar: 'دار صحيحة', fr: 'Maison Solide' },
  '/methodes': { ar: 'طرق البناء', fr: 'Méthodes de construction' },
  '/methodes/[code]': { ar: 'طريقة بناء', fr: 'Une méthode' },
  '/modeles': { ar: 'نماذج الديار', fr: 'Modèles de maisons' },
  '/modeles/[slug]': { ar: 'نموذج دار', fr: 'Un modèle de maison' },
  '/offres': { ar: 'العروض', fr: 'Offres' },
  '/packs': { ar: 'الباكات', fr: 'Packs' },
  '/partenaires': { ar: 'الشركاء', fr: 'Partenaires' },
  '/partenaires/[ref]': { ar: 'صفحة شريك', fr: 'Page d’un partenaire' },
  '/presentation': { ar: 'العرض التجاري', fr: 'Présentation' },
  '/prix': { ar: 'مرصد الأسوام', fr: 'Observatoire des prix' },
  '/pro': { ar: 'افتح شركتك', fr: 'Ouvrir son entreprise' },
  '/professionnels': { ar: 'تخدم بيديك؟', fr: 'Artisans' },
  '/projet': { ar: 'سلّة المشروع', fr: 'Panier du projet' },
  '/projet/[token]': { ar: 'مشروع برابط', fr: 'Projet partagé' },
  '/projets': { ar: 'المشاريع', fr: 'Projets' },
  '/publicite': { ar: 'الإشهار', fr: 'Publicité' },
  '/questions': { ar: 'أسئلة', fr: 'Questions' },
  '/realisations': { ar: 'قصص النجاح', fr: 'Réalisations' },
  '/realisations/[slug]': { ar: 'قصّة نجاح', fr: 'Une réalisation' },
  '/simulateur': { ar: 'المحاكي', fr: 'Simulateur' },
  '/simulateur/consultation': { ar: 'طلب استشارة', fr: 'Demande de consultation' },
  '/simulateur/imprimer': { ar: 'طباعة التقدير', fr: 'Impression de l’estimation' },
  '/tache': { ar: 'مهامّ الفريق', fr: 'Tâches de l’équipe' },
  '/tache/achats': { ar: 'مهامّ: الشراءات', fr: 'Tâches : achats' },
  '/tache/besoins': { ar: 'مهامّ: السلعة', fr: 'Tâches : besoins' },
  '/tache/commercial': { ar: 'مهامّ: التجاري', fr: 'Tâches : commercial' },
  '/tache/devis': { ar: 'مهامّ: الديفي', fr: 'Tâches : devis' },
  '/tache/histoires': { ar: 'مهامّ: القصص', fr: 'Tâches : récits' },
  '/tache/khlas': { ar: 'مهامّ: الخلاص', fr: 'Tâches : paie' },
  '/tache/photo': { ar: 'مهامّ: التصاور', fr: 'Tâches : photos' },
  '/tache/rapport': { ar: 'مهامّ: التقرير', fr: 'Tâches : rapport' },
  '/taqsit': { ar: 'ابني دارك بالتقسيط', fr: 'Construire par échéances' },
  '/autre': { ar: 'صفحة أخرى', fr: 'Autre page' },
}

/** الصفحة من عنوان المتصفّح («/ar/modeles/duplex-70»). null: موش صفحة من الموقع. */
export function seenPage(pathname: string): SeenPage | null {
  const m = /^\/(?:ar|fr)(\/[^?#]*)?$/.exec(pathname)
  if (!m || pathname.length > 300) return null
  const path = (m[1] ?? '').replace(/\/+$/, '') || '/'
  // روابط فيها رمز سرّي: الرمز ما يتسجّلش أبداً
  if (/^\/projet\/./.test(path)) return { page: '/projet/[token]', item: null }
  if (/^\/carte-labina\/v\/./.test(path)) return { page: '/carte-labina/v/[token]', item: null }
  for (const [re, page] of TWINS) if (re.test(path)) return { page, item: null }
  for (const [re, page] of WITH_ITEM) {
    const hit = re.exec(path)
    if (hit) return { page, item: cleanItem(hit[1]) }
  }
  // الفضاءات والإدارة: كلّ كلمة فيها أرقام ولّا حروف كبار (معرّف، مرجع، تاريخ) تولّي [id]
  const page = path
    .split('/')
    .map((s) => (s === '' || /^[a-z]+(?:-[a-z]+)*$/.test(s) ? s : '[id]'))
    .join('/')
  if (page === '/admin' || page.startsWith('/admin/')) return { page: page.slice(0, 120), item: null }
  return { page: page in PAGE_NAMES ? page : '/autre', item: null }
}

function cleanItem(raw: string): string | null {
  let s = raw
  try {
    s = decodeURIComponent(raw)
  } catch {
    return null
  }
  s = s.replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim().slice(0, 100)
  return s || null
}

/* ───────────────────────── منين جا ───────────────────────── */

/** المصادر المعروفة؛ أيّ موقع آخر يتسجّل باسمو: «site:exemple.tn» */
export const SOURCES = ['direct', 'app', 'facebook', 'instagram', 'google', 'search', 'whatsapp', 'tiktok', 'youtube', 'linkedin', 'ai', 'email', 'sms', 'ads'] as const
export type Source = (typeof SOURCES)[number]

const HOSTS: readonly (readonly [RegExp, Source])[] = [
  [/(^|\.)(gemini\.google\.com|chatgpt\.com|openai\.com|perplexity\.ai|claude\.ai|copilot\.microsoft\.com)$/, 'ai'],
  [/(^|\.)(mail\.google\.com|outlook\.(live|office)\.com|mail\.yahoo\.com)$/, 'email'],
  [/(^|\.)google\.[a-z.]{2,6}$/, 'google'],
  // تطبيق Google في الأندرويد (28/12/2026)
  [/^com\.google\.android\.googlequicksearchbox$/, 'google'],
  [/(^|\.)(bing\.com|duckduckgo\.com|yahoo\.com|ecosia\.org|yandex\.[a-z]+|qwant\.com)$/, 'search'],
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com|m\.me)$/, 'facebook'],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, 'whatsapp'],
  [/(^|\.)tiktok\.com$/, 'tiktok'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, 'linkedin'],
]
const UTM: readonly (readonly [RegExp, Source])[] = [
  [/^(ig|insta|instagram)/, 'instagram'],
  [/^(fb|face|meta|messenger)/, 'facebook'],
  [/^(google|gads|adwords)/, 'google'],
  [/^(wa|whats)/, 'whatsapp'],
  [/^tik/, 'tiktok'],
  [/^(yt|you)/, 'youtube'],
  [/^(mail|e-?mail|newsletter)/, 'email'],
  [/^sms/, 'sms'],
]

/**
 * منين جا الزائر: التطبيق، علامة الرابط (utm)، المتصفّح اللي داخل فيسبوك وإنستغرام (ما يبعثش منين جا)، ثمّ الموقع اللي
 * جا منّو. `own`: موقعنا هو نفسو (عاود حلّ الصفحة) = مباشر.
 */
export function sourceOf(x: { ref?: string | null; utm?: string | null; click?: string | null; app?: boolean; ua?: string; own?: string }): string {
  if (x.app) return 'app'
  const utm = (x.utm ?? '').trim().toLowerCase()
  if (utm) {
    for (const [re, s] of UTM) if (re.test(utm)) return s
    return 'ads'
  }
  const ua = x.ua ?? ''
  if (/Instagram/i.test(ua)) return 'instagram'
  if (/FBAN|FBAV|FB_IAB/.test(ua)) return 'facebook'
  if (/musical_ly|TikTok|BytedanceWebview/i.test(ua)) return 'tiktok'
  const host = (x.ref ?? '').trim().toLowerCase()
  if (host && host !== (x.own ?? '').toLowerCase()) {
    for (const [re, s] of HOSTS) if (re.test(host)) return s
    if (/^[a-z0-9.-]{3,70}$/.test(host) && host.includes('.')) return `site:${host.replace(/^www\./, '')}`.slice(0, 80)
  }
  if (x.click === 'fb') return 'facebook'
  if (x.click === 'g') return 'google'
  return 'direct'
}

/* ───────────────────────── الجهاز ───────────────────────── */

export type Device = 'phone' | 'tablet' | 'computer'

export function deviceOf(ua: string): { device: Device; os: string | null; browser: string | null } {
  const tablet = /iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))
  const phone = !tablet && /iPhone|iPod|Android|Mobile|Windows Phone/i.test(ua)
  const os = /iPhone|iPad|iPod/.test(ua) ? 'ios' : /Android/i.test(ua) ? 'android' : /Windows/i.test(ua) ? 'windows' : /Mac OS X|Macintosh/i.test(ua) ? 'mac' : /Linux|CrOS/i.test(ua) ? 'linux' : null
  const browser = /Instagram/i.test(ua)
    ? 'instagram'
    : /FBAN|FBAV|FB_IAB/.test(ua)
      ? 'facebook'
      : /SamsungBrowser/i.test(ua)
        ? 'samsung'
        : /Edg/i.test(ua)
          ? 'edge'
          : /OPR|Opera/i.test(ua)
            ? 'opera'
            : /Firefox|FxiOS/i.test(ua)
              ? 'firefox'
              : /Chrome|CriOS/i.test(ua)
                ? 'chrome'
                : /Safari/i.test(ua)
                  ? 'safari'
                  : null
  return { device: tablet ? 'tablet' : phone ? 'phone' : 'computer', os, browser }
}

/** روبو ولّا برنامج، موش إنسان («CUBOT» ماركة تليفونات، موش روبو) */
export const isBot = (ua: string): boolean =>
  !ua || /(?<!cu)bot\b|(?<!cu)bot[/;_-]|crawl|spider|slurp|facebookexternalhit|lighthouse|headless|pingdom|uptime|monitor|python|curl|wget|axios|node|java\/|okhttp|go-http|vercel|preview|scan/i.test(ua)

/* ───────────────────────── الرسالة اللي يبعثها المتصفّح ───────────────────────── */

/** الأفعال اللي تتسجّل، وبرك */
export const VISIT_EVENTS = ['sim_step', 'sim_done', 'calc_home', 'call', 'whatsapp', 'email'] as const
export type VisitEvent = (typeof VISIT_EVENTS)[number]
export type BeaconEvent = { n: VisitEvent; s?: string }

/** أسئلة المحاكي بالترتيب (components/ds/wizard/SimWizard.tsx): «3:method» */
export const SIM_STEPS: Record<string, { ar: string; fr: string }> = {
  project: { ar: 'المشروع والولاية', fr: 'Projet et gouvernorat' },
  size: { ar: 'المساحة والطوابق', fr: 'Surface et étages' },
  method: { ar: 'طريقة البناء', fr: 'Méthode de construction' },
  build: { ar: 'الأساس والهيكل', fr: 'Fondations et structure' },
  equip: { ar: 'التجهيزات', fr: 'Équipements' },
  pool: { ar: 'المسبح', fr: 'Piscine' },
  finish: { ar: 'التشطيبات', fr: 'Finitions' },
  end: { ar: 'وين يوصل البناء', fr: 'Jusqu’où construire' },
  pay: { ar: 'كيفاش يخلّص', fr: 'Mode de paiement' },
  options: { ar: 'الاختيارات', fr: 'Options' },
  len: { ar: 'السور: الطول', fr: 'Clôture : longueur' },
  shop: { ar: 'المحلّ: النشاط والمساحة', fr: 'Local : activité et surface' },
}

export type Beacon = {
  /** الصفحة الجديدة: رقمها ومسارها */
  view: { id: string; path: string } | null
  /** آخر صفحة تسجّلت في نفس النافذة، وقدّاش قعد فيها */
  prev: string | null
  seconds: number
  events: BeaconEvent[]
  /** منين جا (أوّل صفحة برك) */
  ref: string | null
  utm: string | null
  click: string | null
  app: boolean
  /** قدّ الشاشة واللغة: يدخلو في بصمة اليوم، ما يتخزّنوش */
  trait: string
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const str = (v: unknown, max: number): string | null => (typeof v === 'string' && v.length > 0 && v.length <= max ? v : null)

/** يقرا الرسالة ويرمي أيّ حاجة غالطة. null: ما فيها شيء يتسجّل. */
export function parseBeacon(raw: string): Beacon | null {
  if (raw.length === 0 || raw.length > 4000) return null
  let o: Record<string, unknown>
  try {
    const v: unknown = JSON.parse(raw)
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null
    o = v as Record<string, unknown>
  } catch {
    return null
  }
  const id = str(o.i, 36)
  const path = str(o.p, 300)
  const prev = str(o.c, 36)
  const view = id && UUID.test(id) && path ? { id, path } : null
  const events: BeaconEvent[] = []
  for (const e of Array.isArray(o.e) ? o.e.slice(0, 20) : []) {
    if (!e || typeof e !== 'object') continue
    const { n, s } = e as { n?: unknown; s?: unknown }
    if (typeof n !== 'string' || !(VISIT_EVENTS as readonly string[]).includes(n)) continue
    const step = str(s, 60)
    if (n === 'sim_step' && !(step && /^\d{1,2}:[a-z]{2,20}$/.test(step) && step.split(':')[1] in SIM_STEPS)) continue
    events.push(step ? { n: n as VisitEvent, s: step } : { n: n as VisitEvent })
  }
  const known = prev && UUID.test(prev) ? prev : null
  const seconds = typeof o.t === 'number' && Number.isFinite(o.t) ? Math.max(0, Math.min(1800, Math.round(o.t))) : 0
  if (!view && !(known && (seconds > 0 || events.length > 0))) return null
  return { view, prev: known, seconds, events, ref: str(o.r, 120), utm: str(o.u, 60), click: o.k === 'fb' || o.k === 'g' ? o.k : null, app: o.a === 1, trait: str(o.d, 60) ?? '' }
}
