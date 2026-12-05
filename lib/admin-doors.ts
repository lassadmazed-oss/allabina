import type { IconName } from '@/components/Icon'

/**
 * الإدارة بخمسة أبواب (النموذج V3، صاحب المشروع، 02/12/2026: «التجربة متاع الإدارة تكون هكا وإلا أسهل»): اليوم ·
 * الملفات · الحضائر · المالية · الأدوات — بلاصة قرابة أربعين رابط في القائمة. الروابط نفسها ما تبدّلتش (الإشعارات
 * والإيميلات تبقى تخدم): كلّ صفحة تتبع باب حسب أوّل كلمة في مسارها، والباب يبان كان فيه صفحة يحقّلك تحلّها.
 *
 * دوال صافية، بلا قاعدة.
 */

export const DOORS = ['today', 'files', 'sites', 'finance', 'tools'] as const
export type Door = (typeof DOORS)[number]

export const DOOR_ICON: Record<Door, IconName> = {
  today: 'home',
  files: 'file',
  sites: 'helmet',
  finance: 'coins',
  tools: 'grid',
}

/** الصفحة اللي يحلّها الباب (بعد `/{locale}/admin`) — «الملفات» تبدّلها layout كان المشاريع موش من حقّك */
export const DOOR_HOME: Record<Door, string> = {
  today: '',
  files: '/projets',
  sites: '/chantiers',
  finance: '/finances',
  tools: '/outils',
}

/** أوّل كلمة في المسار ← الباب */
const SEGMENT_DOOR: Record<string, Door> = {
  '': 'today',
  notifications: 'today',
  // الملفات: من المطلب للعرض والعقد
  projets: 'files',
  suivi: 'files',
  demandes: 'files',
  reponses: 'files',
  citoyens: 'files',
  devis: 'files',
  metres: 'files',
  offres: 'files',
  // الحضائر
  chantiers: 'sites',
  missions: 'sites',
  prestataires: 'sites',
  // المالية
  finances: 'finance',
  depenses: 'finance',
  achats: 'finance',
  commandes: 'finance',
  kashf: 'finance',
  factures: 'finance',
  // الأدوات: الباقي الكلّ
  outils: 'tools',
}

/** الأدوات: أربع مجموعات كيما النموذج */
export const TOOL_GROUPS = [
  { key: 'partners', icon: 'users', segments: ['fournisseurs', 'prospection', 'abonnements', 'packs', 'candidatures'] },
  { key: 'catalog', icon: 'grid', segments: ['materiaux', 'categories', 'unites', 'prix', 'choix', 'postes', 'tarifs', 'lots', 'simulateur', 'hasiba', 'lbina', 'prix-marche'] },
  { key: 'site', icon: 'megaphone', segments: ['publications', 'modeles', 'montage', 'publicite'] },
  { key: 'settings', icon: 'settings', segments: ['utilisateurs', 'emails', 'sms', 'journal', 'corbeille', 'compte'] },
] as const satisfies readonly { key: string; icon: IconName; segments: readonly string[] }[]
export type ToolGroup = (typeof TOOL_GROUPS)[number]['key']

/** أوّل كلمة بعد `/{locale}/admin` — '' للوحة نفسها، null كان المسار موش في الإدارة */
export function adminSegment(pathname: string): string | null {
  const m = /^\/(?:ar|fr)\/admin(?:\/([^/?#]*))?/.exec(pathname)
  if (!m) return null
  return m[1] ?? ''
}

/** الباب متاع أيّ صفحة في الإدارة: اللي موش معروف يمشي للأدوات */
export function doorOf(pathname: string): Door | null {
  const seg = adminSegment(pathname)
  if (seg === null) return null
  return SEGMENT_DOOR[seg] ?? 'tools'
}

/** المجموعة متاع صفحة في الأدوات */
export function toolGroupOf(pathname: string): ToolGroup | null {
  const seg = adminSegment(pathname)
  if (seg === null) return null
  return TOOL_GROUPS.find((g) => (g.segments as readonly string[]).includes(seg))?.key ?? null
}

/** للبحث في الأدوات: بلا شكل ولا همزات، والحروف الصغار */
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
