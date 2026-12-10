'use client'

import { useEffect } from 'react'

/**
 * Photos on a PUBLIC page open in the public viewer (components/ds/gallery/gallery.ts: the design's gv- viewer, the one
 * the story pages use), so the public site stays on one viewer (manager 10/12/2026). The links carry `galleryLink()`
 * (lib/photo-view.ts); without scripts, or with a ctrl/middle click, they still open the file.
 *
 * The viewer's code and CSS load on the first hover / focus / tap of a photo, never on other pages.
 */
type Gallery = typeof import('@/components/ds/gallery/gallery')
let loading: Promise<Gallery> | null = null
const load = (): Promise<Gallery> => (loading ??= import('@/components/ds/gallery/gallery'))

const photoOf = (target: EventTarget | null): HTMLAnchorElement | null =>
  target instanceof Element ? target.closest<HTMLAnchorElement>('a[data-pg]') : null

export default function PublicPhotos({ title }: { title: string }) {
  useEffect(() => {
    const warm = (e: Event) => {
      if (photoOf(e.target)) void load()
    }
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = photoOf(e.target)
      if (!a) return
      e.preventDefault()
      // every photo of the page, in page order
      const all = [...document.querySelectorAll<HTMLAnchorElement>('a[data-pg]')]
      const items = all.map((x) => ({ src: x.dataset.pg ?? x.href, thumb: x.dataset.pgThumb, cap: x.dataset.pgCap, alt: x.querySelector('img')?.alt }))
      void load().then(({ openGallery }) => openGallery({ items, index: Math.max(0, all.indexOf(a)), title, opener: a, tile: (i) => all[i] ?? null }))
    }
    document.addEventListener('pointerover', warm, { passive: true })
    document.addEventListener('focusin', warm)
    document.addEventListener('click', onClick)
    return () => {
      document.removeEventListener('pointerover', warm)
      document.removeEventListener('focusin', warm)
      document.removeEventListener('click', onClick)
      // leaving the page with the viewer open (the back button): close it, or the next page stays locked
      void loading?.then((g) => g.closeGallery())
    }
  }, [title])
  return null
}
