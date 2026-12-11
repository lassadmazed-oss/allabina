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
const NAV = read('components/espaces/client/ClientNav.tsx')
const LAYOUT = read('app/[locale]/citoyen/(espace)/layout.tsx')
const CSS = read('styles/v4/client-space.css')

describe('the profile hub (ClientFrame)', () => {
  it('always in view, one tap to each page: a side bar on a computer, a bottom bar on a phone (owner, 08/12/2026)', () => {
    expect(FRAME).not.toMatch(/DoorRail|DoorTabs/)
    // the computer: brand and bell, who I am, the pages, then the spaces, the language, the site and «اخرج»
    expect(FRAME).toContain('<aside className="cx-side" aria-label={x.menu} id="cx-side">')
    expect(FRAME).toContain('<SideNav pages={pages} label={x.menu} />')
    // the phone: مشروعي · وثائقي · اختياراتي, and «حسابي» opens the sheet with the rest
    expect(FRAME).toContain('<TabBar pages={pages} label={x.menu} account={{ target: CLIENT_HUB, label: x.menu, initial, hot }} />')
    expect(FRAME).toContain('<Sheet id={CLIENT_HUB} title={x.menu} kicker={spaceLabel} closeLabel={f.close}>')
    expect(FRAME).toContain('<MenuRows pages={pages} />')
    for (const piece of ['<HubLang locale={locale}', 'id={`${prefix}site`}', '<form action={logoutAction}>', 'id={`${prefix}logout`}', "ends('cx-side-')", "ends('cx-')"])
      expect(FRAME, piece).toContain(piece)
    expect(FRAME).toContain('<BellButton unread={bell.data.unread} label={t.notify.title} className="cx-bell" />')
    // the page sheet and the notification window, as in the partner's frame
    expect(FRAME).toContain('<UrlSheet ')
    expect(FRAME).toContain('<NotificationCenter')
    // the tapped page turns gold at once, before the next page is there
    expect(NAV).toContain('onClick={() => tapped(p.href)}')
    expect(NAV).toContain('<nav className="cx-tabs" aria-label={label} id="cx-tabs">')
    expect(NAV).toContain('.filter((p) => !p.menu)')
    expect(NAV).toContain('id="cx-tab-account"')
    // 3D icons from the AI set, never a drawn one
    expect(NAV).toContain('<Ai name={p.ai} size={28} />')
    expect(NAV).toContain('<Ai name={p.ai} size={26} />')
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
      { href: `${base}/profil` },
    ]
    expect(LAYOUT).toContain('also: [`${base}/devis`, `${base}/demandes`, `${base}/chantier`]')
    expect(LAYOUT).toContain("{ href: `${base}/profil`, label: x.pages.settings, hint: x.hints.settings, ai: 'key', menu: true }")
    for (const [path, page] of [
      ['/ar/citoyen', base],
      ['/ar/citoyen/devis', base],
      ['/ar/citoyen/demandes/abc/offre/def', base],
      ['/ar/citoyen/chantier', base],
      ['/ar/citoyen/projet', `${base}/projet`],
    ])
      expect(activeNav(path, pages), path).toBe(page)
  })

  it('the bottom bar is fixed under 1024 px and never covers the page; the side bar takes over from 1024 px', () => {
    expect(CSS).toContain('.cx-main { min-width: 0; padding: 12px 12px calc(var(--tab-h) + 20px + env(safe-area-inset-bottom)); }')
    expect(CSS).toContain('padding: 5px 6px calc(5px + env(safe-area-inset-bottom));')
    expect(CSS).toContain('@media (min-width: 1024px) {\n  .cx-tabs { display: none; }\n  .cx-side {')
    expect(CSS).toContain('.cx-main { margin-inline-start: var(--side-w); padding: 18px 24px 32px; }')
    expect(CSS).toContain('html.is-embed .cx-top, html.is-embed .cx-tabs, html.is-embed .cx-side { display: none; }')
    // phone labels and tap targets stay readable
    expect(CSS).toMatch(/\.cx-tab \{[^}]*min-height: 52px;/)
    expect(CSS).toMatch(/\.cx-tab-txt \{[^}]*font-size: \.75rem;/)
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
    // each step's own state (the client's journey, 09/12/2026: a step passed without him is «skipped», never ticked)
    expect(HOME).toContain("const state = states?.[i] ?? (i < at - 1 ? 'done' : i === at - 1 ? 'now' : 'next')")
    expect(HOME).toContain("aria-current={now ? 'step' : undefined}")
    expect(HOME).toContain('<JourneyLine journey={c.journey} t={t} />')
    expect(HOME).toContain('<SheetOpen target={popId(c.id)}')
    expect(HOME).toContain('<Sheet id={popId(c.id)} title={title} kicker={c.ref}')
    expect(CSS).toContain('.cx-steps { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr));')
  })

  it('one column of cards on a phone, two on a computer', () => {
    expect(CSS).toContain('.cx-cards { display: grid; grid-template-columns: minmax(0, 1fr);')
    expect(CSS).toContain('@media (min-width: 760px) { .cx-cards { grid-template-columns: repeat(2, minmax(0, 1fr));')
  })
})

describe('«وثائقي»: what the team asks me to send, and every file I sent (owner, 08/12/2026)', () => {
  const SQL = read('supabase/migrations/20270410100000_v4_document_asks.sql')
  const DATA = read('components/espaces/client/documents.ts')
  const VIEW = read('components/espaces/client/DocumentsView.tsx')
  const PAGE = read('app/[locale]/citoyen/(espace)/documents/page.tsx')
  const ACTIONS = read('lib/actions/client-documents.ts')
  const ADMIN = read('app/[locale]/admin/demandes/[id]/page.tsx')
  const base = '/ar/citoyen'

  it('one table, additive: one ask per paper, its file in application_documents, gone with its request', () => {
    expect(SQL).toContain('create table if not exists document_asks (')
    expect(SQL).toContain("status text not null default 'open' check (status in ('open', 'sent', 'accepted', 'refused', 'cancelled')),")
    expect(SQL).toContain('request_id uuid not null references housing_requests (id) on delete cascade,')
    expect(SQL).toContain('document_id uuid references application_documents (id) on delete cascade,')
    expect(SQL).toContain("check (status <> 'refused' or review_note is not null)")
    expect(SQL).toContain('alter table document_asks enable row level security;')
    expect(SQL).not.toMatch(/alter table (?!document_asks)\w+ (add|drop|alter)/)
  })

  it('a page in the hub, second after «مشروعي», with the red count of what is missing', () => {
    expect(LAYOUT).toContain('missingDocuments(session.citizenId).then(totalOf)')
    expect(LAYOUT).toContain("count: { value: missing, hot: true,")
    const pages = [{ href: base, exact: true }, { href: `${base}/documents` }, { href: `${base}/projet` }, { href: `${base}/profil` }]
    expect(activeNav('/ar/citoyen/documents', pages)).toBe(`${base}/documents`)
  })

  it('everything is read by the session’s own file id', () => {
    expect(PAGE).toContain('getDocumentBoard(session.citizenId)')
    expect(DATA).toContain(".eq('citizen_id', citizenId)")
    // the client sends only for an ask of his own open request, once: from «open» or «refused»
    expect(ACTIONS).toContain(".eq('housing_requests.citizen_id', session.citizenId)")
    expect(ACTIONS).toContain('if (!citizenCanUpload(request.status)) redirect(')
    expect(ACTIONS).toContain(".in('status', ['open', 'refused'])")
    expect(ACTIONS).toContain("const actor = await requireStaff(locale, 'citizens.requests')")
  })

  it('compact: small counts, one row per paper with its own «send», and the requests side by side on a computer', () => {
    // Saif 11/12/2026: the counts became four tiles that filter the rows (tests/client-docs-design.test.ts)
    expect(VIEW).toContain('<fieldset className="cxd-tiles" id="cx-sum">')
    expect(VIEW).toContain('<li key={a.id} id={`ask-${a.id}`} className={`cx-drow is-${a.status}`}>')
    expect(VIEW).toContain('<SheetOpen target={askSheet(a.id)} className="cx-send"')
    expect(VIEW).toContain('<form action={sendAskedDocumentAction} className="es-form">')
    expect(VIEW).toContain('<form action={addMyFileAction} className="es-form">')
    expect(CSS).toContain('@media (min-width: 900px) { .cx-dgrid.is-many { grid-template-columns: repeat(2, minmax(0, 1fr));')
    expect(CSS).toMatch(/\.cx-send \{[^}]*min-height: 40px;/)
  })

  it('the team asks, accepts or refuses with why, from the request’s page; the home card and popup say it', () => {
    expect(ADMIN).toContain('<DocumentAsks locale={locale} t={t} requestId={id} open={open} canManage={canManage} canFinance={canFinance} />')
    expect(read('components/espaces/client/ProjectsHome.tsx')).toContain('href: `${base}/documents#req-${c.ref}`')
    expect(read('components/espaces/client/projects.ts')).toContain('const missingN = missing.get(r.id) ?? 0')
  })
})
