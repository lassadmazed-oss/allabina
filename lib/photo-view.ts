import { sizedFile } from '@/lib/file-image'

/**
 * What the shared photo viewer (components/PhotoViewer.tsx) reads off a photo link (owner 10/12/2026: «a clean popup,
 * and I can slide and see all images», no full page any more).
 *
 * The link still goes to the file: without scripts, or with a middle/ctrl click, it opens as before. With them, a tap
 * opens the viewer over the page, on the photos of the nearest `[data-pv-group]` (a report, a day), else of `<main>`.
 * The viewer shows the stored sizes only (640–1280, thumbnails 160): never the original.
 */
export type PhotoLinkInfo = {
  /** the photo's own caption */
  caption?: string | null
  /** who, when, and the report it belongs to — one line under the caption */
  meta?: string | null
  /** which stored files: the worksite's (default), a material's, a house model's (manager 10/12/2026) */
  kind?: PhotoFileKind
}

export type PhotoFileKind = 'site' | 'photo' | 'model'

export const PHOTO_VIEW_WIDTHS = [640, 960, 1280] as const

export function photoLink(id: string | number, info: PhotoLinkInfo = {}) {
  const url = `/api/files/${info.kind ?? 'site'}/${id}`
  return {
    href: url,
    'data-pv': sizedFile(url, 1280),
    'data-pv-set': PHOTO_VIEW_WIDTHS.map((w) => `${sizedFile(url, w)} ${w}w`).join(', '),
    'data-pv-thumb': sizedFile(url, 160),
    'data-pv-caption': info.caption?.trim() || undefined,
    'data-pv-meta': info.meta?.trim() || undefined,
  }
}

/**
 * A photo on a PUBLIC page (manager 10/12/2026): the public viewer (components/ds/gallery, the design's gv- one) opens
 * it, through components/PublicPhotos.tsx; the href stays the file. 1280 for the photo, 320 for its thumbnail.
 */
export function galleryLink(id: string | number, kind: PhotoFileKind, cap?: string | null) {
  const url = `/api/files/${kind}/${id}`
  return {
    href: url,
    'data-pg': sizedFile(url, 1280),
    'data-pg-thumb': sizedFile(url, 320),
    'data-pg-cap': cap?.trim() || undefined,
  }
}

/** «who · when · which report», the parts we have, in that order */
export const photoMeta = (...parts: (string | null | undefined | false)[]): string =>
  parts.filter((p): p is string => typeof p === 'string' && p.trim() !== '').join(' · ')
