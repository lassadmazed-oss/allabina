import type { IconName } from '@/components/Icon'

/**
 * الإدارة بخمسة أبواب بالضبط كيما «استوديو التصميم» (صاحب المشروع، 07/12/2026: «اعملها بالضبط … التنظيم والوظائف»،
 * A1–A7 في public/pitch/design-proposal.html): اليوم · الحرفاء والديفي · الورشات · الشركاء والعرض · المالية والباقات.
 * قبل (V3، 02/12/2026) كانو: اليوم · الملفات · الحضائر · المالية · الأدوات — «الأدوات» تفرّقت على الأبواب، والشركاء ولّاو
 * باب وحدو، والباكات والإشهار والفريق والإعدادات تحت المالية. الروابط نفسها ما تبدّلتش (الإشعارات والإيميلات تبقى تخدم):
 * كلّ صفحة تتبع باب حسب أوّل كلمة في مسارها، والباب يبان كان فيه صفحة يحقّلك تحلّها.
 *
 * دوال صافية، بلا قاعدة.
 */

// «الفريق» (Saif، 12/12/2026: «add another box for the company team»): الباب السادس — النشاط، النقاط، الأخبار، الملفّات والبريم
export const DOORS = ['today', 'files', 'sites', 'partners', 'finance', 'team'] as const
export type Door = (typeof DOORS)[number]

export const DOOR_ICON: Record<Door, IconName> = {
  today: 'home',
  files: 'file',
  sites: 'helmet',
  partners: 'users',
  finance: 'coins',
  team: 'star',
}

/** الصفحة اللي يحلّها الباب (بعد `/{locale}/admin`) — كان موش من حقّك، الباب يحلّ أوّل صفحة فيه تحقّلك */
export const DOOR_HOME: Record<Door, string> = {
  today: '',
  files: '/projets',
  sites: '/chantiers',
  // «الشركاء» يحلّ لوحة الشركاء (V4) كيما قبل: /prospection ولّات لوحة «Prospection» كيما مزاد (10/12/2026)
  partners: '/fournisseurs',
  finance: '/finances',
  team: '/equipe/activite',
}

/** أوّل كلمة في المسار ← الباب */
const SEGMENT_DOOR: Record<string, Door> = {
  // اليوم: قائمة الخدمة، الإشعارات، حسابي، وكلّ الصفحات
  '': 'today',
  notifications: 'today',
  compte: 'today',
  outils: 'today',
  // الحرفاء والديفي (A3): من المطلب للمتري والديفي والعرض — ومكتبة الديفي والأسعار
  projets: 'files',
  suivi: 'files',
  demandes: 'files',
  reponses: 'files',
  clients: 'files',
  devis: 'files',
  metres: 'files',
  offres: 'files',
  modeles: 'files',
  corbeille: 'files',
  postes: 'files',
  tarifs: 'files',
  lots: 'files',
  simulateur: 'files',
  hasiba: 'files',
  lbina: 'files',
  materiaux: 'files',
  categories: 'files',
  unites: 'files',
  prix: 'files',
  'prix-marche': 'files',
  // الورشات (A4–A6): الحضيرة، الخلاص والعهدة، القصّة والمونتاج والمنشورات
  chantiers: 'sites',
  missions: 'sites',
  prestataires: 'sites',
  montage: 'sites',
  publications: 'sites',
  // الشركاء والعرض (A2): المتابعة التجارية، العرض، الشركاء ومحتواهم
  prospection: 'partners',
  fournisseurs: 'partners',
  candidatures: 'partners',
  choix: 'partners',
  produits: 'partners',
  // المالية والباقات (A7): الفلوس، الباكات والفواتير، الإشهار، الفريق والإعدادات
  finances: 'finance',
  depenses: 'finance',
  achats: 'finance',
  commandes: 'finance',
  kashf: 'finance',
  factures: 'finance',
  abonnements: 'finance',
  packs: 'finance',
  publicite: 'finance',
  emails: 'finance',
  sms: 'finance',
  // الفريق (12/12/2026): ملفّات الفريق والبريم والنشاط والنقاط والأخبار، الحسابات والأدوار، وسجلّ التدقيق (شكون عمل شنوّة)
  equipe: 'team',
  utilisateurs: 'team',
  journal: 'team',
  // «الإحصائيات» (23/12/2026): الزوّار والناس الكلّ
  statistiques: 'team',
}

/**
 * صفحات الباب اللي ما تتحلّش كلّ يوم (المكتبة، الإعدادات): في سطر صفحات الباب تتطوى تحت «أدوات أخرى» باش السطر يقعد
 * قصير — نفس الصفحات ونفس الروابط.
 */
export const DOOR_MORE: Record<Door, readonly string[]> = {
  today: [],
  files: ['corbeille', 'postes', 'tarifs', 'lots', 'simulateur', 'materiaux', 'categories', 'unites', 'prix', 'hasiba', 'lbina', 'prix-marche'],
  sites: ['prestataires'],
  partners: [],
  finance: ['emails', 'sms'],
  team: ['journal'],
}

/** أوّل كلمة بعد `/{locale}/admin` — '' للوحة نفسها، null كان المسار موش في الإدارة */
export function adminSegment(pathname: string): string | null {
  const m = /^\/(?:ar|fr)\/admin(?:\/([^/?#]*))?/.exec(pathname)
  if (!m) return null
  return m[1] ?? ''
}

/** الباب متاع أيّ صفحة في الإدارة: اللي موش معروف يمشي للمالية والإعدادات */
export function doorOf(pathname: string): Door | null {
  const seg = adminSegment(pathname)
  if (seg === null) return null
  return SEGMENT_DOOR[seg] ?? 'finance'
}

/** صفحة من «أدوات أخرى» في بابها؟ */
export function isMorePage(pathname: string): boolean {
  const seg = adminSegment(pathname)
  const door = doorOf(pathname)
  return seg !== null && door !== null && DOOR_MORE[door].includes(seg)
}

/** للبحث في «كلّ الصفحات»: بلا شكل ولا همزات، والحروف الصغار */
export function normalizeSearch(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase()
    .trim()
}

/** أطول رابط يطابق المسار — «/admin» ما يبلعش «/admin/materiaux» */
export function longestMatch<T extends { href: string }>(pathname: string, items: readonly T[]): T | null {
  let best: T | null = null
  for (const item of items) {
    const href = item.href.split('?')[0]
    if (pathname === href || pathname.startsWith(`${href}/`)) {
      if (!best || href.length > best.href.split('?')[0].length) best = item
    }
  }
  return best
}
