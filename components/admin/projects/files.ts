import type { PhotoName } from '@/components/ds/v4/photos'

/**
 * «الملفّات» (order F, owner 07/12/2026; rule F6.7): one list of files. A request that has no project yet is a file at the
 * first stage («المطلب»), next to the projects. Pure helpers (tests call them).
 */

/** a project with no worksite photo yet shows the photo of its kind of building (public/ds/images) */
export const TYPE_PHOTO: Record<string, PhotoName> = {
  maison: 'proj-house',
  villa: 'proj-villa',
  duplex: 'proj-villa',
  immeuble: 'proj-immeuble',
  lotissement: 'proj-building',
  extension: 'proj-extension',
  renovation: 'proj-renovation',
  amenagement: 'tile-interior',
  installation: 'phase-equip',
  cloture: 'tile-garden',
}

/** the photo of a request: its work kind first (wall, fit-out, building, factory, extension, existing), else its house type */
export function requestPhoto(r: { housing_type: string; work_kind: string | null; space_kind: string | null }): PhotoName {
  switch (r.work_kind) {
    case 'cloture':
      return 'tile-garden'
    case 'amenagement':
      return r.space_kind === 'cafe' || r.space_kind === 'restaurant' ? 'proj-cafe' : r.space_kind === 'commerce' || r.space_kind === 'showroom' ? 'proj-shop' : 'tile-interior'
    case 'immeuble':
      return 'proj-immeuble'
    case 'usine':
      return 'proj-building'
    case 'extension':
      return 'proj-extension'
    case 'existant':
      return 'proj-renovation'
  }
  return r.housing_type === 'villa' || r.housing_type === 'duplex' ? 'proj-villa' : r.housing_type === 'appartement' ? 'proj-immeuble' : r.housing_type === 'maison' ? 'proj-house' : 'chantier-3'
}

/** the 4 chips: open files (projects + requests), mine, handed over, archived */
export const FILE_CHIPS = ['all', 'mine', 'done', 'archived'] as const
export type FileChip = (typeof FILE_CHIPS)[number]

/** the link of a chip; the search words stay */
export function chipHref(base: string, chip: FileChip, q: string): string {
  const s = new URLSearchParams()
  if (q) s.set('q', q)
  if (chip === 'mine') s.set('moi', '1')
  if (chip === 'done' || chip === 'archived') s.set('status', chip)
  const str = s.toString()
  return str ? `${base}?${str}` : base
}

/** projects and requests in one list, the newest first (a new request shows on top) */
export function newestFirst<T extends { at: string }>(...lists: readonly (readonly T[])[]): T[] {
  return lists
    .flat()
    .map((x, i) => ({ x, i }))
    .sort((a, b) => b.x.at.localeCompare(a.x.at) || a.i - b.i)
    .map(({ x }) => x)
}

/** a request matches the search by its ref or the client's name (the projects are searched by the database) */
export function requestMatches(r: { ref: string; citizens: { full_name: string } | null }, q: string): boolean {
  const s = q.trim().toLocaleLowerCase()
  if (!s) return true
  return r.ref.toLocaleLowerCase().includes(s) || (r.citizens?.full_name ?? '').toLocaleLowerCase().includes(s)
}
