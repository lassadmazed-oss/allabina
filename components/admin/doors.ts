import type { NavItem } from '@/components/NavLinks'

/**
 * V4 admin menu: six doors instead of ~46 links (owner, 07/12/2026: "the admin… should look super simple and compact").
 * Pure functions, no database, safe in the browser (the rail and the bottom bar read them).
 *
 * Every admin section belongs to one door by the first word of its path, so a door stays lit on its deep pages and after
 * a redirect. What is rare (settings, account) goes to `more`: the account sheet, not a door.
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
  ['citoyens', 'clients'],
  ['consultations', 'clients'],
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

export type MenuDoor = {
  key: AdminDoor
  href: string
  label: string
  short: string
  ai: string
  /** sum of the counters of the door's pages */
  badge?: number
  /** the door's pages this account may open, in job order */
  pages: NavItem[]
}
export type AdminMenu = { doors: MenuDoor[]; more: NavItem[] }

const sumBadges = (pages: readonly NavItem[]): number => pages.reduce((n, p) => n + (typeof p.badge === 'number' ? p.badge : 0), 0)
const orderOf = (href: string): number => ORDER.get(adminSegment(href) ?? '') ?? 999

/**
 * The menu from the pages this account may open (`adminNavItems`): a door shows when it has at least one page; "Today" shows
 * for everyone except an account that must first change its temporary password (it only gets "my account").
 */
export function buildAdminMenu(
  items: readonly NavItem[],
  base: string,
  labels: { doors: Record<AdminDoor, string>; doorsShort: Record<AdminDoor, string> },
  mustChangePassword: boolean,
): AdminMenu {
  const doors: MenuDoor[] = []
  const more: NavItem[] = []
  const seen = new Set<string>()
  const inDoor = new Map<DoorKey, NavItem[]>()
  for (const item of items) {
    if (seen.has(item.href)) continue // the trash can be pushed twice by the old menu
    seen.add(item.href)
    const key = adminDoorOf(item.href) ?? 'more'
    const list = inDoor.get(key) ?? []
    list.push(item)
    inDoor.set(key, list)
  }
  for (const key of ADMIN_DOORS) {
    const pages = (inDoor.get(key) ?? []).slice().sort((a, b) => orderOf(a.href) - orderOf(b.href))
    if (key === 'today') {
      if (mustChangePassword) continue
    } else if (pages.length === 0) continue
    const home = `${base}${DOOR_HOME[key]}`
    const href = key === 'today' || pages.some((p) => p.href === home) ? home : pages[0].href
    const badge = key === 'today' ? 0 : sumBadges(pages)
    doors.push({ key, href, label: labels.doors[key], short: labels.doorsShort[key], ai: DOOR_AI[key], badge: badge || undefined, pages })
  }
  for (const item of (inDoor.get('more') ?? []).sort((a, b) => orderOf(a.href) - orderOf(b.href))) more.push(item)
  return { doors, more }
}
