import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { activeNav } from '@/lib/nav-match'

/**
 * The client space, owner's new design (08/12/2026): «the client espace router should be something like profile that
 * holds all the stuff cleanly … a completely different design for the espace client».
 */
const read = (file: string) => readFileSync(file, 'utf8')
const FRAME = read('components/espaces/client/ClientFrame.tsx')
const HUB = read('components/espaces/client/HubPages.tsx')
const LAYOUT = read('app/[locale]/citoyen/(espace)/layout.tsx')
const CSS = read('styles/v4/client-space.css')

describe('the profile hub (ClientFrame)', () => {
  it('no door bar and no rail: a light bar with the brand, the bell and the profile chip that opens the hub', () => {
    expect(FRAME).not.toMatch(/DoorRail|DoorTabs/)
    expect(FRAME).toContain('<SheetOpen id="cx-me" target={CLIENT_HUB} className="cx-me" label={x.openMenu}>')
    expect(FRAME).toContain('<BellButton unread={bell.data.unread} label={t.notify.title} className="cx-bell" />')
    expect(FRAME).toContain('<Sheet id={CLIENT_HUB} title={x.menu} kicker={spaceLabel} closeLabel={f.close}>')
    // in the hub: who I am, the pages, the other spaces, the language, the public site, «اخرج»
    for (const piece of ['<HubPages pages={pages}', '<HubLang locale={locale}', 'id="cx-spaces"', 'id="cx-site"', '<form action={logoutAction}>', 'id="cx-logout"'])
      expect(FRAME, piece).toContain(piece)
    // the page sheet and the notification window, as in the partner's frame
    expect(FRAME).toContain('<UrlSheet ')
    expect(FRAME).toContain('<NotificationCenter')
    // 3D icons from the AI set, never a drawn one
    expect(HUB).toContain('<Ai name={p.ai} size={38} />')
    expect(HUB).toContain('<Ai name="globe" size={26} />')
  })

  it('the partner space keeps its own frame', () => {
    expect(read('app/[locale]/fournisseur/(portal)/layout.tsx')).toContain('<SpaceFrame')
    expect(LAYOUT).not.toContain('<SpaceFrame')
    expect(LAYOUT).toContain('<ClientFrame')
  })

  it('every old address sits under one page of the hub', () => {
    const base = '/ar/citoyen'
    const pages = [
      { href: base, exact: true, also: [`${base}/devis`, `${base}/demandes`, `${base}/chantier`] },
      { href: `${base}/projet` },
      { href: `${base}/profil`, also: [`${base}/avis`] },
    ]
    expect(LAYOUT).toContain('also: [`${base}/devis`, `${base}/demandes`, `${base}/chantier`]')
    expect(LAYOUT).toContain("{ href: `${base}/profil`, label: x.pages.settings, hint: x.hints.settings, ai: 'key', also: [`${base}/avis`] }")
    for (const [path, page] of [
      ['/ar/citoyen', base],
      ['/ar/citoyen/devis', base],
      ['/ar/citoyen/demandes/abc/offre/def', base],
      ['/ar/citoyen/chantier', base],
      ['/ar/citoyen/projet', `${base}/projet`],
      ['/ar/citoyen/avis', `${base}/profil`],
    ])
      expect(activeNav(path, pages), path).toBe(page)
  })

  it('the hub is a bottom sheet on a phone and a compact card under the chip on a computer', () => {
    expect(CSS).toContain('@media (min-width: 761px) {\n  #cx-hub .es-sheet-panel {')
    expect(CSS).toContain('.cx-pages { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }')
    expect(CSS).toContain('html.is-embed .cx-top { display: none; }')
  })

  it('both languages have the same keys', () => {
    const keys = (o: object, p = ''): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? keys(v, `${p}${k}.`) : [`${p}${k}`]))
    expect(keys(fr.v4espaces.cx)).toEqual(keys(ar.v4espaces.cx))
    expect(ar.v4espaces.cx.pages).toEqual({ project: 'مشروعي', documents: 'وثائقي', choices: 'اختياراتي', settings: 'الإعدادات' })
  })
})

describe('«مشروعي»: one card per project, all its steps, the popup (owner, 08/12/2026)', () => {
  const HOME = read('components/espaces/client/ProjectsHome.tsx')
  const DATA = read('components/espaces/client/projects.ts')
  const PAGE = read('app/[locale]/citoyen/(espace)/page.tsx')

  it('every request of this citizen is a card, a just-sent one too (it sits on «المطلب»)', () => {
    expect(PAGE).toContain('getProjectCards(session.citizenId)')
    expect(DATA).toContain(".eq('citizen_id', citizenId)")
    expect(DATA).toContain("const stage: FileStage = step?.stage ?? 'demande'")
    expect(DATA).toContain('bar: STAGE_BAR[stage],')
  })

  it('a card shows the whole line of steps, the current one marked; tapping it opens the popup in the page', () => {
    expect(HOME).toContain("const state = i < at - 1 ? 'is-done' : i === at - 1 ? 'is-now' : 'is-next'")
    expect(HOME).toContain('aria-current={i === at - 1 ? \'step\' : undefined}')
    expect(HOME).toContain('<SheetOpen target={popId(c.id)}')
    expect(HOME).toContain('<Sheet id={popId(c.id)} title={title} kicker={c.ref}')
    expect(CSS).toContain('.cx-steps { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr));')
  })

  it('one column of cards on a phone, two on a computer', () => {
    expect(CSS).toContain('.cx-cards { display: grid; grid-template-columns: minmax(0, 1fr);')
    expect(CSS).toContain('@media (min-width: 760px) { .cx-cards { grid-template-columns: repeat(2, minmax(0, 1fr));')
  })
})
