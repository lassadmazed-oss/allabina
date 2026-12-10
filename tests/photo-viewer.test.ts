import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { galleryLink, photoLink, photoMeta } from '@/lib/photo-view'

const read = (file: string) => readFileSync(file, 'utf8')
const VIEWER = read('components/PhotoViewer.tsx')
const CSS = read('styles/v4/photo-viewer.css')

describe('the shared photo viewer (owner 10/12/2026: «a clean popup, and I can slide and see all images»)', () => {
  it('a photo link keeps the file as its href, and hands the viewer the stored sizes only', () => {
    const l = photoLink('abc', { caption: '  الحيط  ', meta: 'X · 09/12/2026' })
    expect(l.href).toBe('/api/files/site/abc')
    expect(l['data-pv']).toBe('/api/files/site/abc?w=1280')
    expect(l['data-pv-set']).toBe('/api/files/site/abc?w=640 640w, /api/files/site/abc?w=960 960w, /api/files/site/abc?w=1280 1280w')
    expect(l['data-pv-thumb']).toBe('/api/files/site/abc?w=160')
    expect(l['data-pv-caption']).toBe('الحيط')
    expect(photoLink('abc')['data-pv-caption']).toBeUndefined()
    expect(photoMeta('علي', null, '', false, 'RAP-00007')).toBe('علي · RAP-00007')
    // other stored photos (manager 10/12): a material's, a house model's
    expect(photoLink(7, { kind: 'photo' })['data-pv-thumb']).toBe('/api/files/photo/7?w=160')
    expect(photoLink('m1', { kind: 'model' }).href).toBe('/api/files/model/m1')
  })

  it('over the page: a modal, the page locked behind it, one viewer however many are mounted', () => {
    expect(VIEWER).toContain("'use client'")
    expect(VIEWER).toContain('d.showModal()')
    // in <body>: mounted inside a closed fold it opened without being drawn (the material page, 10/12)
    expect(VIEWER).toContain('return createPortal(')
    expect(VIEWER).toContain('    </dialog>,\n    document.body,\n  )')
    expect(VIEWER).toContain("html.style.overflow = 'hidden'")
    expect(VIEWER).toContain('if (owner) return')
    expect(VIEWER).toContain("const scope = a.closest('[data-pv-group]') ?? a.closest('main') ?? document.body")
    // a ctrl/middle click still opens the file as before
    expect(VIEWER).toContain('if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return')
  })

  it('its own class prefix: the partner page is <main class="pv"> with .pv-side, which «.pv:not([open]) { display: none }» would hide', () => {
    expect(read('components/ds/partenaire/PartnerDs.tsx')).toContain('<main id="main" className="pv">')
    const selectors = CSS.replace(/\/\*[\s\S]*?\*\//g, '')
    expect(selectors).not.toMatch(/\.pv(?![\w-])|\.pv-/)
    expect(VIEWER).toContain('<dialog')
    expect(VIEWER).not.toMatch(/className="pv[" -]/)
  })

  it('slides: keys and swipes the right way in RTL, a counter, thumbnails, the neighbours preloaded', () => {
    expect(VIEWER).toContain("const forward = (e.key === 'ArrowRight') !== rtl")
    expect(VIEWER).toContain('go((dx < 0) !== rtl ? 1 : -1)')
    expect(VIEWER).toContain('{index + 1} / {photos.length}')
    expect(VIEWER).toContain('<ol ref={strip} className="pvw-strip" aria-label={words.thumbs}>')
    expect(VIEWER).toContain('preload(photos[(index + 1) % photos.length])')
    expect(VIEWER).toContain('preload(photos[(index - 1 + photos.length) % photos.length])')
    expect(CSS).toContain('.pvw-prev { inset-inline-start: 12px; }')
    // a big photo fits the space on a computer too (10/12: a 1600x900 photo spilled out at 1366)
    expect(CSS).toContain('grid-template: minmax(0, 1fr) / minmax(0, 1fr); place-items: center;')
    expect(CSS).toContain('.pvw-img { max-width: 100%; max-height: 100%; min-width: 0; min-height: 0;')
    expect(CSS).toContain('.pvw[dir="rtl"] .pvw-next .pvw-ch { transform: scaleX(-1); }')
  })

  it('closes with ×, Esc (the native dialog), the backdrop, a swipe down; focus back on the tapped photo', () => {
    expect(VIEWER).toContain('} else if (dy > CLOSE_DOWN && dy > Math.abs(dx)) {')
    expect(VIEWER).toContain('if (e.target === e.currentTarget) close()')
    expect(VIEWER).toContain('back?.focus({ preventScroll: true })')
    expect(VIEWER).toContain('<button type="button" className="pvw-btn pvw-close" onClick={close} aria-label={words.close} autoFocus>')
    // AR + FR words
    expect(VIEWER).toContain("label: 'الصور', close: 'سكّر'")
    expect(VIEWER).toContain("label: 'Photos', close: 'Fermer'")
  })

  it('wired where report photos show', () => {
    // the shared tile: the admin report and file pages, the story and montage pages, the client's days
    const site = read('components/site.tsx')
    expect(site).toContain('<a {...photoLink(media.id, { caption: media.caption, meta: meta ?? photoMeta(media.uploader, media.taken_on && formatDate(media.taken_on)) })} target="_blank" rel="noopener" className="block">')
    expect(site).toContain("{media.kind === 'photo' && <PhotoViewer />}")
    for (const page of ['app/[locale]/admin/chantiers/[id]/dossier/page.tsx', 'app/[locale]/admin/montage/[id]/page.tsx', 'app/[locale]/admin/chantiers/[id]/histoire/page.tsx']) {
      expect(read(page), page).toContain('<MediaTile ')
    }
    const client = read('components/client/ClientReports.tsx')
    expect(client).toContain('data-client-report data-pv-group>')
    expect(client).toContain('meta={photoMeta(dayLabel(r.date, locale), phase && nameOf(locale, phase))}')
    // their own photo grids, and the viewer mounted with them
    for (const file of [
      'app/[locale]/admin/chantiers/[id]/rapport/[date]/page.tsx',
      'components/tache/WeeklyClient.tsx',
      'app/[locale]/tache/photo/page.tsx',
      'app/[locale]/tache/rapport/page.tsx',
      'app/[locale]/tache/histoires/page.tsx',
    ]) {
      const src = read(file)
      expect(src, file).toContain('{...photoLink(')
      expect(src, file).toContain('<PhotoViewer />')
    }
    expect(read('app/[locale]/admin/chantiers/[id]/histoire/page.tsx')).toContain('<a key={m.id} {...photoLink(m.id,')
    // (a) the material photos (admin/materiaux/[id])
    const materials = read('components/MaterialSections.tsx')
    expect(materials).toContain("<a {...photoLink(p.id, { kind: 'photo', meta: p.is_primary ? t.materials.primaryPhoto : null })}")
    expect(materials).toContain('{photos.length > 0 && <PhotoViewer />}')
    // (b) the house model pages, staff and supplier
    for (const page of ['app/[locale]/admin/modeles/[id]/page.tsx', 'app/[locale]/fournisseur/(portal)/modeles/[id]/page.tsx']) {
      const src = read(page)
      expect(src, page).toContain("<a {...photoLink(image.id, { kind: 'model', caption: kinds[image.kind] ?? image.kind, meta: model.ref })}")
      expect(src, page).toContain('{model.images.length > 0 && <PhotoViewer />}')
    }
  })

  it('(c) the PUBLIC house model page uses the public viewer, loaded only when a photo is touched (manager 10/12/2026)', () => {
    expect(galleryLink('h1', 'model', ' الواجهة ')).toEqual({ href: '/api/files/model/h1', 'data-pg': '/api/files/model/h1?w=1280', 'data-pg-thumb': '/api/files/model/h1?w=320', 'data-pg-cap': 'الواجهة' })
    const page = read('app/[locale]/modeles/[slug]/page.tsx')
    expect(page.match(/<a \{\.\.\.galleryLink\((hero|image)\.id, 'model', kinds\[(hero|image)\.kind\] \?\? (hero|image)\.kind\)\} target="_blank" rel="noopener">/g)).toHaveLength(3)
    expect(page).toContain('{(hero || plans.length > 0 || views.length > 0) && <PublicPhotos title={title} />}')
    const runtime = read('components/PublicPhotos.tsx')
    // the public viewer's code and CSS come with the first hover / focus / tap, never in the page's own bundle
    expect(runtime).toContain("const load = (): Promise<Gallery> => (loading ??= import('@/components/ds/gallery/gallery'))")
    expect(runtime).not.toMatch(/^import .*ds\/gallery/m)
    expect(runtime).toContain('void loading?.then((g) => g.closeGallery())')
    // without days the photo keeps the flexible row (it overflowed on a computer, 10/12)
    const css = read('styles/ds/gallery.css')
    expect(css).toContain(':where(.ds-c-gallery) .gv-stage { grid-row: 3; }')
    expect(css).toContain(':where(.ds-c-gallery) .gv-strip { grid-row: 4; }')
  })
})
