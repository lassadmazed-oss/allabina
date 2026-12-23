import type { NavItem } from '@/components/NavLinks'

/**
 * V4 admin menu. Pure functions, no database, safe in the browser (the rail and the bottom bar read them).
 *
 * Order F (owner 07/12/2026, "10 or 100 times easier"): the menu is 3 doors, «توّا» · «الملفّات» · «المزيد» (end of this
 * file). The six groups below (first 07/12 version: "super simple and compact") are now the tiles of «المزيد».
 *
 * Every admin section belongs to one group by the first word of its path, so a tile stays lit on its deep pages and after
 * a redirect. What is rare (settings, account) goes to `more`: the settings tile.
 * The door map follows PLAN.md («الفضاءات كيما استوديو التصميم», A-series) and agent 4's proposal
 * (docs/v4/4-admin-areas.md): partners + showcase one door, catalogue one door with tabs, packs and ads under money.
 */

export const ADMIN_DOORS = ['today', 'clients', 'sites', 'partners', 'catalog', 'money'] as const
export type AdminDoor = (typeof ADMIN_DOORS)[number]
export type DoorKey = AdminDoor | 'more'

/** 3D icon of each door (public/ds/icons/ai/<name>-*.webp) */
export const DOOR_AI: Record<AdminDoor, string> = {
  today: 'house',
  clients: 'addressbook',
  sites: 'hardhat',
  partners: 'handshake',
  catalog: 'bricks',
  money: 'coins',
}

/** the page a door opens (after `/{locale}/admin`), when the account may open it; otherwise the door's first page */
export const DOOR_HOME: Record<AdminDoor, string> = {
  today: '',
  clients: '/projets',
  sites: '/chantiers',
  partners: '/fournisseurs',
  catalog: '/materiaux',
  money: '/finances',
}

/**
 * First path word → door, in the order the pages show inside the door (the order of the job, not of the old menu).
 * A section missing here goes to `more`.
 */
const SEGMENTS: readonly (readonly [string, DoorKey])[] = [
  ['', 'today'],
  ['notifications', 'today'],
  // clients: from the first request to the signed offer and the project file
  ['suivi', 'clients'],
  ['demandes', 'clients'],
  ['clients', 'clients'],
  ['consultations', 'clients'],
  // «بطاقة اللّبنة» (11/12/2026): طلبات البطاقة، جنب الاستشارات
  ['cartes', 'clients'],
  ['devis', 'clients'],
  ['metres', 'clients'],
  ['reponses', 'clients'],
  ['offres', 'clients'],
  ['projets', 'clients'],
  // worksites
  ['chantiers', 'sites'],
  ['missions', 'sites'],
  // partners and showcase
  ['fournisseurs', 'partners'],
  ['candidatures', 'partners'],
  ['prospection', 'partners'],
  ['abonnements', 'partners'],
  ['prestataires', 'partners'],
  ['choix', 'partners'],
  // منتوجات اللَّبنة، للّي يهبّطهم (22/12/2026)
  ['produits', 'partners'],
  ['modeles', 'partners'],
  ['publications', 'partners'],
  ['montage', 'partners'],
  // catalogue and prices
  ['materiaux', 'catalog'],
  ['categories', 'catalog'],
  ['unites', 'catalog'],
  ['prix', 'catalog'],
  ['prix-marche', 'catalog'],
  ['postes', 'catalog'],
  ['tarifs', 'catalog'],
  ['lots', 'catalog'],
  ['simulateur', 'catalog'],
  ['hasiba', 'catalog'],
  ['lbina', 'catalog'],
  // money (packs, ads and the team's pay live here)
  ['finances', 'money'],
  ['factures', 'money'],
  ['depenses', 'money'],
  ['achats', 'money'],
  ['commandes', 'money'],
  ['kashf', 'money'],
  ['packs', 'money'],
  ['publicite', 'money'],
  // the account sheet
  ['outils', 'more'],
  ['statistiques', 'more'],
  ['utilisateurs', 'more'],
  ['emails', 'more'],
  ['sms', 'more'],
  ['journal', 'more'],
  ['corbeille', 'more'],
  ['compte', 'more'],
]
const DOOR_OF = new Map<string, DoorKey>(SEGMENTS)
const ORDER = new Map<string, number>(SEGMENTS.map(([s], i) => [s, i]))

/** first word after `/{locale}/admin` — '' for the admin home, null outside the admin */
export function adminSegment(pathname: string): string | null {
  const m = /^\/(?:ar|fr)\/admin(?:\/([^/?#]*))?/.exec(pathname)
  if (!m) return null
  return m[1] ?? ''
}

/** the door of any admin path; an unknown section goes to `more` */
export function adminDoorOf(pathname: string): DoorKey | null {
  const seg = adminSegment(pathname)
  if (seg === null) return null
  return DOOR_OF.get(seg) ?? 'more'
}

/** the longest link matching the path: `/admin` does not swallow `/admin/projets` */
export function pageOf<T extends { href: string }>(pathname: string, pages: readonly T[]): T | null {
  let best: T | null = null
  for (const p of pages) {
    const href = p.href.split('?')[0]
    if (pathname === href || pathname.startsWith(`${href}/`)) {
      if (!best || href.length > best.href.split('?')[0].length) best = p
    }
  }
  return best
}

/* ── order F (owner 07/12, "10 or 100 times easier"): 3 doors, the rest as tiles in «المزيد» ── */

/** the menu: «توّا» (what waits for me), «الملفّات» (one file per person), «المزيد» (a sheet of tiles) */
export const NAV_DOORS = ['today', 'files', 'more'] as const
export type NavDoor = (typeof NAV_DOORS)[number]
export const NAV_AI: Record<NavDoor, string> = { today: 'house', files: 'addressbook', more: 'toolbox' }

/** the tiles of «المزيد»: the old doors (minus Today) and the settings. Nothing is deleted: every page lives in one tile. */
export const MORE_GROUPS = ['clients', 'sites', 'partners', 'catalog', 'money', 'settings'] as const
export type MoreGroup = (typeof MORE_GROUPS)[number]
export const GROUP_AI: Record<MoreGroup, string> = { clients: 'team', sites: 'hardhat', partners: 'handshake', catalog: 'bricks', money: 'coins', settings: 'key' }

/** the «المزيد» sheet (the door and the avatar open it; it also holds the account) */
export const MORE_SHEET = 'ak-more'

/** sections whose detail page is part of a file (you reach them from a project or a request) */
const FILE_DEEP = new Set(['projets', 'demandes', 'clients', 'devis', 'metres', 'chantiers', 'missions', 'consultations', 'cartes'])
/** the list «الملفّات» opens, the first one the account may open */
const FILES_HOME = ['/projets', '/demandes', '/clients'] as const

/** the lit door of any admin path: Today, a file (the list or a detail page of a file section), or «المزيد» */
export function navDoorOf(pathname: string): NavDoor | null {
  const seg = adminSegment(pathname)
  if (seg === null) return null
  if (seg === '' || seg === 'notifications') return 'today'
  if (seg === 'projets') return 'files'
  if (FILE_DEEP.has(seg) && new RegExp(`^/(?:ar|fr)/admin/${seg}/[^/?#]+`).test(pathname)) return 'files'
  return 'more'
}

/** the tile a path belongs to (Today has none; the old `more` door is the settings tile) */
export function groupOf(pathname: string): MoreGroup | null {
  const door = adminDoorOf(pathname)
  if (door === null || door === 'today') return null
  return door === 'more' ? 'settings' : door
}

export type MenuDoor = { key: NavDoor; href: string; label: string; ai: string }
export type MenuGroup = {
  key: MoreGroup
  href: string
  label: string
  ai: string
  /** sum of the counters of the tile's pages */
  badge?: number
  /** the tile's pages this account may open, in job order */
  pages: NavItem[]
}
export type AdminMenu = { doors: MenuDoor[]; groups: MenuGroup[] }

const sumBadges = (pages: readonly NavItem[]): number => pages.reduce((n, p) => n + (typeof p.badge === 'number' ? p.badge : 0), 0)
const orderOf = (href: string): number => ORDER.get(adminSegment(href) ?? '') ?? 999

/**
 * The menu from the pages this account may open (`adminNavItems`).
 * - «توّا» for everyone except an account that must first change its temporary password (it only gets «المزيد» → my account).
 * - «الملفّات» when the account may open projects, requests or clients; it opens the first of them.
 * - «المزيد» always (it is also the account sheet). No counters on the doors: what waits is a line in «توّا»; the tiles keep
 *   the counters of their pages.
 */
export function buildAdminMenu(
  items: readonly NavItem[],
  base: string,
  labels: { nav: Record<NavDoor, string>; groups: Record<MoreGroup, string> },
  mustChangePassword: boolean,
): AdminMenu {
  const seen = new Set<string>()
  const inGroup = new Map<MoreGroup, NavItem[]>()
  for (const item of items) {
    if (seen.has(item.href)) continue // the trash can be pushed twice by the old menu
    seen.add(item.href)
    if (item.href === `${base}/projets`) continue // a door of its own
    const key = groupOf(item.href)
    if (key === null) continue // Today
    const list = inGroup.get(key) ?? []
    list.push(item)
    inGroup.set(key, list)
  }
  // the sales agent (Saif 11/12/2026: «الفينانس … مشوفهمش»): a «المالية» tile holding the packs alone is not his — the packs
  // show with the partners, where he works
  const money = inGroup.get('money')
  if (money && inGroup.has('partners') && money.every((p) => adminSegment(p.href) === 'packs')) {
    inGroup.set('partners', [...(inGroup.get('partners') ?? []), ...money])
    inGroup.delete('money')
  }
  const groups: MenuGroup[] = []
  for (const key of MORE_GROUPS) {
    const pages = (inGroup.get(key) ?? []).slice().sort((a, b) => orderOf(a.href) - orderOf(b.href))
    if (pages.length === 0) continue
    const home = key === 'settings' ? null : `${base}${DOOR_HOME[key]}`
    const href = pages.find((p) => p.href === home)?.href ?? pages[0].href
    const badge = sumBadges(pages)
    groups.push({ key, href, label: labels.groups[key], ai: GROUP_AI[key], badge: badge || undefined, pages })
  }
  const doors: MenuDoor[] = []
  if (!mustChangePassword) doors.push({ key: 'today', href: base, label: labels.nav.today, ai: NAV_AI.today })
  const files = FILES_HOME.map((h) => `${base}${h}`).find((h) => seen.has(h))
  if (files) doors.push({ key: 'files', href: files, label: labels.nav.files, ai: NAV_AI.files })
  doors.push({ key: 'more', href: '', label: labels.nav.more, ai: NAV_AI.more })
  return { doors, groups }
}
