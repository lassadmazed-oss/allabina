/**
 * الصفحات العمومية — التي تحمل رأس الموقع (PublicHeader) وأسفله (SiteFooter).
 * الفضاءات (الإدارة، المواطن، المزوّد) والدخول والتسجيل لها هيكلها: لا أسفل صفحة فيها.
 *
 * أوّل جزء من المسار بعد اللغة. '' = الصفحة الأولى. الاختبار يحرس أنّ كلّ مجلّد صفحة عمومية هنا.
 */
export const PUBLIC_SECTIONS = [
  '',
  // «نزّل تطبيق اللَّبنة» (25/11/2026)
  'application',
  // «دليل الشركات»، «مراحل البناء» و«مرصد الأسعار» (05/12/2026)
  'annuaire',
  'architectes',
  // برنامج «لبنة بلبنة» (05/12/2026)
  'brique-par-brique',
  // «بطاقة اللّبنة» (11/12/2026)
  'carte-labina',
  'choix',
  'comment-ca-marche',
  // «ابدأ مشروعك» (مسار الحريف، 20/11/2026)
  'commencer',
  'conditions',
  'confidentialite',
  'contact',
  'etapes',
  'financement',
  // «المنزل الاقتصادي السريع» (Saif 15/12/2026: «match our website»): the site's header and footer
  'maison-eco',
  'methodes',
  'modeles',
  // «شركتك عندها فترينة في اللَّبنة» — صفحة الشركاء على طريقة مزاد (03/12/2026)
  'pro',
  'offres',
  'packs',
  'partenaires',
  'presentation',
  'prix',
  'professionnels',
  'projet',
  // «كلّ أنواع المشاريع» (08/12/2026): عوض قسم «مشاريعكم» في الصفحة الأولى
  'projets',
  'publicite',
  // «الأسئلة المتكرّرة» (Saif 17/12/2026)
  'questions',
  'realisations',
  'simulateur',
  // «ابني دارك بالتقسيط» (سيف 22/12/2026)
  'taqsit',
] as const

/**
 * «العروض السكنية» (ديار للبيع من الكرّاس القديم) مخبّاة بكلمة صاحب المشروع (21/11/2026: «العروض السكنية
 * نخبيوها»): لا تُمحى ولا يُمحى شيء منها، أمّا صفحتها العمومية «غير موجودة» ولا رابط يؤدّي لها.
 */
export const HOUSING_OFFERS_VISIBLE = false

/** «/ar/modeles/maison-70» ← عمومية؛ «/ar/admin» ← لا */
export function isPublicPath(pathname: string): boolean {
  const parts = pathname.split('/').filter(Boolean)
  if (parts.length === 0 || (parts[0] !== 'ar' && parts[0] !== 'fr')) return false
  return (PUBLIC_SECTIONS as readonly string[]).includes(parts[1] ?? '')
}
