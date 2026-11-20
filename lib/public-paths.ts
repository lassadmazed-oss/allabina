/**
 * الصفحات العمومية — التي تحمل رأس الموقع (PublicHeader) وأسفله (SiteFooter).
 * الفضاءات (الإدارة، المواطن، المزوّد) والدخول والتسجيل لها هيكلها: لا أسفل صفحة فيها.
 *
 * أوّل جزء من المسار بعد اللغة. '' = الصفحة الأولى. الاختبار يحرس أنّ كلّ مجلّد صفحة عمومية هنا.
 */
export const PUBLIC_SECTIONS = [
  '',
  'architectes',
  'choix',
  'comment-ca-marche',
  // «ابدأ مشروعك» (مسار الحريف، 20/11/2026)
  'commencer',
  'confidentialite',
  'contact',
  'financement',
  'methodes',
  'modeles',
  'offres',
  'packs',
  'partenaires',
  'presentation',
  'professionnels',
  'projet',
  'publicite',
  'realisations',
  'simulateur',
] as const

/** «/ar/modeles/maison-70» ← عمومية؛ «/ar/admin» ← لا */
export function isPublicPath(pathname: string): boolean {
  const parts = pathname.split('/').filter(Boolean)
  if (parts.length === 0 || (parts[0] !== 'ar' && parts[0] !== 'fr')) return false
  return (PUBLIC_SECTIONS as readonly string[]).includes(parts[1] ?? '')
}
