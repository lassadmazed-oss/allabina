import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { STAGE_BAR, architectBand, bandIsMine, clientBand, clientBar, focusMission, houseImage, partnerBand, phoneLinks } from '@/components/espaces/homes'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { FILE_STAGES } from '@/lib/project-file'
import { spaceLinks, spacesOf } from '@/lib/spaces'
import type { Session } from '@/lib/auth'

/**
 * Order F, built (owner's go, 07/12/2026: "10 or 100 times easier"): the client's, the partner's and the architect's
 * homes in the shapes shared with the admin — the house, the 7 bars, ONE «الخطوة الجاية» band with ONE button, who
 * is with me, «شنوّة صار» — and 3 doors per space, nothing deleted (every old page sits under a door).
 */
const read = (file: string) => readFileSync(file, 'utf8')
const PARTNER_LAYOUT = read('app/[locale]/fournisseur/(portal)/layout.tsx')
const PARTNER_PAGE = read('app/[locale]/fournisseur/(portal)/page.tsx')
const PARTNER_VIEW = read('components/espaces/partner/PartnerHome.tsx')
const CLIENT_LAYOUT = read('app/[locale]/citoyen/(espace)/layout.tsx')
const CLIENT_PAGE = read('app/[locale]/citoyen/(espace)/page.tsx')
const CLIENT_VIEW = read('components/espaces/client/ClientHome.tsx')
const count = (s: string, part: string) => s.split(part).length - 1

describe('the 7 bars', () => {
  it('every file stage has its bar, in order; the archive stays on the last', () => {
    expect(FILE_STAGES.map((s) => STAGE_BAR[s])).toEqual([1, 2, 3, 4, 5, 6, 7, 7])
    for (const d of [ar, fr]) expect(d.v4espaces.home.stages).toHaveLength(7)
    expect(ar.v4espaces.home.stages).toEqual(['المطلب', 'الدراسة', 'الديفي', 'العرض', 'العقد', 'الحضيرة', 'التسليم'])
  })

  it('a client without a request has no bars; a request without its file is on the first', () => {
    expect(clientBar(false, null)).toBe(0)
    expect(clientBar(true, null)).toBe(1)
    expect(clientBar(true, 'offre')).toBe(4)
    expect(clientBar(true, 'archive')).toBe(7)
  })
})

describe('the one next step', () => {
  it('client: start, or send the picks already on the board; then the file speaks; new site photos first', () => {
    expect(clientBand({ hasRequest: false, picks: 0, stage: null, newPhotos: 0 })).toBe('start')
    expect(clientBand({ hasRequest: false, picks: 5, stage: null, newPhotos: 0 })).toBe('send')
    expect(clientBand({ hasRequest: true, picks: 5, stage: null, newPhotos: 0 })).toBe('demande')
    expect(clientBand({ hasRequest: true, picks: 0, stage: 'offre', newPhotos: 0 })).toBe('offre')
    expect(clientBand({ hasRequest: true, picks: 0, stage: 'chantier', newPhotos: 4 })).toBe('photos')
    expect(clientBand({ hasRequest: true, picks: 0, stage: 'chantier', newPhotos: 0 })).toBe('chantier')
    expect(clientBand({ hasRequest: true, picks: 0, stage: 'archive', newPhotos: 0 })).toBe('livre')
  })

  it('partner: the client who waits, then the page, the items, the team, a pack; all done → the page is live', () => {
    const all = { waitingLead: false, stepMissing: false, itemsMissing: false, active: true, visible: true }
    expect(partnerBand({ ...all, waitingLead: true, stepMissing: true })).toBe('lead')
    expect(partnerBand({ ...all, stepMissing: true, itemsMissing: true })).toBe('step')
    expect(partnerBand({ ...all, itemsMissing: true, active: false })).toBe('items')
    expect(partnerBand({ ...all, active: false })).toBe('team')
    expect(partnerBand({ ...all, visible: false })).toBe('pack')
    expect(partnerBand(all)).toBe('live')
  })

  it('architect: the work in hand first, then what waits for his answer; gold only when he acts', () => {
    const m = (id: string, status: string, created_at = '2026-12-01') => ({ id, status, created_at })
    expect(focusMission([m('a', 'offered'), m('b', 'sent'), m('c', 'accepted')])?.id).toBe('c')
    expect(focusMission([m('a', 'sent', '2026-12-01'), m('b', 'sent', '2026-12-05')])?.id).toBe('b')
    expect(focusMission([m('a', 'done'), m('b', 'declined')])).toBeNull()
    expect(['accepted', 'sent', 'clarification', 'provisional', 'offered', 'delivered'].map(architectBand)).toEqual(['accepted', 'newMission', 'newMission', 'newMission', 'offered', 'delivered'])
    expect((['accepted', 'newMission', 'offered', 'delivered'] as const).map(bandIsMine)).toEqual([true, true, false, false])
  })

  it('each home has ONE band; the page decides it once', () => {
    expect(count(PARTNER_VIEW, '<NextBand ')).toBe(1)
    expect(count(CLIENT_VIEW, '<NextBand ')).toBe(1)
    expect(count(read('components/espaces/HomeParts.tsx'), "'es-btn-yellow'")).toBe(1)
    // the team holds it → a quiet button on the dark band, never a second gold one
    // the client's «مشروعي» (owner, 08/12/2026): a card says whose move it is from the file's own step
    expect(read('components/espaces/client/projects.ts')).toContain("mine: step?.who === 'client',")
    expect(PARTNER_PAGE).toContain("else if (kind === 'team') band = { text: h.partner.teamCheck, action: null }")
  })
})

describe('three doors, nothing deleted', () => {
  it('partner: what waits (home) · what I show · the account; every old page under one of them', () => {
    expect(PARTNER_LAYOUT.match(/^  const doors: Door\[\] = \[/m)).toBeTruthy()
    expect(PARTNER_LAYOUT).toContain('also: [`${base}/contacts`, `${base}/demandes`, `${base}/commandes`, `${base}/missions`, `${base}/clients`]')
    expect(PARTNER_LAYOUT).toContain("const pageAlso = [`${base}/vitrine`, `${base}/entreprise`, `${base}/portfolio`, `${base}/projets`]")
    expect(PARTNER_LAYOUT).toContain("also: [`${base}/produits`, ...pageAlso]")
    expect(PARTNER_LAYOUT).toContain('also: [`${base}/parrainage`]')
    expect(PARTNER_LAYOUT).toContain("allHref: `${base}?nouvelles=1`")
    // the old «اليوم» in «⋯»: answered, closed, team quotes, orders, missions, clients, public page, news
    for (const id of ['more-replied', 'more-closed', 'more-rfq', 'more-orders', 'more-missions', 'more-clients', 'more-public', 'more-news']) expect(PARTNER_PAGE).toContain(`id: '${id}'`)
    // items ⇄ page, designs ⇄ page: one door, one tab between them
    expect(read('app/[locale]/fournisseur/(portal)/articles/page.tsx')).toContain('{ href: `/${locale}/fournisseur/vitrine`, label: t.v4espaces.home.doors.page, on: false }')
    expect(read('components/espaces/partner/PageTabs.tsx')).toContain("[{ href: `${base}/articles`, label: t.v4espaces.home.partner.items, on: false }]")
    expect(read('app/[locale]/fournisseur/(portal)/modeles/page.tsx')).toContain('<PageTabs locale={locale} t={t} kind="architect" on="designs"')
  })

  it('client: its own profile frame (owner, 08/12: «something like profile»), the pages in the hub', () => {
    expect(CLIENT_LAYOUT).toContain('<ClientFrame')
    expect(CLIENT_LAYOUT).not.toContain('<Shell')
    // «بطاقتي» (بطاقة اللّبنة، 11/12/2026) قبل الإعدادات
    expect([...CLIENT_LAYOUT.matchAll(/ai: '(\w+)'/g)].map((m) => m[1])).toEqual(['house', 'upload', 'sofa', 'wallet', 'key'])
    expect(CLIENT_LAYOUT).toContain("allHref: `${base}?nouvelles=1`")
    expect(read('app/[locale]/citoyen/(espace)/chantier/page.tsx')).toContain('<ClientKpis project={project}')
  })

  it('door labels: 3 words or fewer, both languages; Arabic bands 4 words or fewer', () => {
    const words = (s: string) => s.replace(/\{\w+\}/g, 'x').trim().split(/\s+/).length
    for (const d of [ar, fr]) for (const label of Object.values(d.v4espaces.home.doors)) expect(words(label), label).toBeLessThanOrEqual(3)
    const h = ar.v4espaces.home
    for (const text of [h.client.start, h.client.sendPicks, h.client.demande, h.client.etude, h.client.devis, h.client.offre, h.client.contrat, h.client.chantier, h.client.photos, h.client.livre, h.partner.waitsPrice, h.partner.waitsAnswer, h.partner.teamCheck, h.partner.pack, h.partner.live, h.architect.accepted, h.architect.newMission, h.architect.offered, h.architect.delivered])
      expect(words(text), text).toBeLessThanOrEqual(4)
  })

  it('both languages have the same keys', () => {
    const keys = (o: object, p = ''): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? keys(v, `${p}${k}.`) : [`${p}${k}`]))
    expect(keys(fr.v4espaces.home)).toEqual(keys(ar.v4espaces.home))
  })
})

describe('what the homes read', () => {
  it('the client home reads by the session only; the architect sees no client name nor amount', () => {
    expect(CLIENT_PAGE).toContain('getProjectCards(session.citizenId)')
    expect(read('components/espaces/client/projects.ts')).toContain(".eq('citizen_id', citizenId)")
    const arch = read('components/espaces/server/architect.ts')
    expect(arch).toContain("project: full ? partnerView(full) : null")
    // the amount is read only to know whether it is written (the stage needs it), and never leaves
    expect(arch).toContain('contract_priced: file.contract_amount !== null')
    expect(arch).not.toMatch(/\bamount:/)
    // the partner's folder still never names the clients' tables (§10.3, tests/citizens.test.ts)
    expect(PARTNER_PAGE).not.toMatch(/housing_requests|citizens|estimate_versions/)
  })

  it('a call and a WhatsApp link only from a real Tunisian number', () => {
    expect(phoneLinks('22 123 456')).toEqual({ tel: 'tel:+21622123456', wa: 'https://wa.me/21622123456' })
    expect(phoneLinks('+216 22123456')).toEqual({ tel: 'tel:+21622123456', wa: 'https://wa.me/21622123456' })
    expect(phoneLinks('123')).toBeNull()
    expect(phoneLinks(null)).toBeNull()
  })

  it('the house photo by its kind, from the real photo set', () => {
    expect(houseImage('villa')).toBe('/ds/images/proj-villa-800.webp')
    expect(houseImage('appartement')).toBe('/ds/images/proj-immeuble-800.webp')
    expect(houseImage(null)).toBe('/ds/images/proj-villa-800.webp')
    for (const kind of ['villa', 'maison', 'duplex', 'appartement', 'immeuble', 'lotissement', 'extension', 'renovation', 'amenagement']) {
      const file = `public${houseImage(kind)}`
      expect(() => readFileSync(file), file).not.toThrow()
    }
  })
})

describe('the pages under the tabs', () => {
  it('a quote: one page, ONE gold «نوافق» opening its sheet, the confirm inside it (2 taps)', () => {
    const view = read('components/espaces/client/OfferView.tsx')
    // the page's own gold opens the sheet; the sheet's confirm is the second and last
    expect(count(view, 'es-btn-yellow')).toBe(2)
    expect(view.indexOf('id="offer-accept"')).toBeLessThan(view.indexOf('id="offer-accept-confirm"'))
    expect(view.indexOf('<Sheet id={ACCEPT_SHEET}')).toBeLessThan(view.indexOf('id="offer-accept-confirm"'))
    for (const d of [ar, fr]) expect(d.v4espaces.offer.accept.trim().split(/\s+/).length).toBeLessThanOrEqual(3)
  })

  it('«الديفي والعقد»: the same answer sheets as the quote, ONE gold on the page, «مطالبي» behind «⋯»', () => {
    const view = read('components/espaces/client/DevisView.tsx')
    expect(count(view, 'es-btn-yellow')).toBe(1)
    expect(view).toContain("import { ACCEPT_SHEET, OfferSheets, REMARKS_SHEET")
    expect(read('components/espaces/client/OfferView.tsx')).toContain('{answerable && <OfferSheets ')
    expect(view).toContain('<MoreSheet id={DEVIS_MORE}')
  })
})

describe('«فضاءاتك»: the space pill is the switch', () => {
  it('with more than one space the pill opens them (phones too); with one it stays a label', () => {
    const frame = read('components/espaces/SpaceFrame.tsx')
    expect(frame).toContain('<SheetOpen id="space-chip" target={SPACES_SHEET} className="es-chip is-switch"')
    expect(frame).toContain('<Sheet id={SPACES_SHEET} title={t.spaces.title}')
    // the switch in the bar (computer) and in the account sheet stay
    for (const id of ['id="space-switch"', 'id="space-switch-phone"', 'id="space-switch-sheet"']) expect(frame).toContain(id)
    const css = read('styles/v4/espaces.css')
    expect(css).toContain('.es-chip:not(.is-switch) { display: none; }')
    expect(css).not.toMatch(/max-width: 420px\) \{\s*\.es-chip \{ display: none/)
  })
})

describe('«فضاءاتك» lists «مهامي» (/tache) for a team account with tasks (V4 agent 2, 08/12/2026)', () => {
  const session = (over: Partial<Session>): Session => ({
    userId: 'u1',
    kind: 'citizen',
    fullName: 'Test',
    email: null,
    roles: [],
    permissions: new Set<string>(),
    supplierId: null,
    supplierStatus: null,
    citizenId: null,
    mustChangePassword: false,
    ...over,
  })

  it('a team member with at least one task screen gets one more door, after the spaces; nobody else does', () => {
    // merged with origin/v1 (07/12/2026): a task is a stored row (user_tasks → session.tasks), not a permission, and
    // spaceLinks adds the door itself in every frame
    const labels = { client: 'Client', company: 'Company', admin: 'Admin' }
    const tasks = (s: Session) => spaceLinks(s, 'ar', labels, 'client').filter((x) => x.key === 'tache')
    expect(tasks(session({ kind: 'staff', citizenId: 'c1', tasks: [{ task: 'achats', projectId: null }] }))).toEqual([
      { key: 'tache', href: '/ar/tache', label: 'مهامي', current: false, unread: 0 },
    ])
    expect(spaceLinks(session({ kind: 'staff', citizenId: 'c1', tasks: [{ task: 'achats', projectId: null }] }), 'ar', labels, 'client').at(-1)?.key).toBe('tache')
    expect(tasks(session({ kind: 'staff', permissions: new Set(['users.manage']) }))).toEqual([])
    expect(tasks(session({ kind: 'staff', citizenId: 'c1', permissions: new Set(['sites.supply']) }))).toEqual([])
    expect(tasks(session({ kind: 'citizen', citizenId: 'c1', permissions: new Set(['sites.supply']) }))).toEqual([])
    expect(tasks(session({ kind: 'supplier', supplierId: 's1', permissions: new Set(['supplier.self']) }))).toEqual([])
    // not a space of its own: the landing and the bells stay as they were
    expect(spacesOf(session({ kind: 'staff', permissions: new Set(['sites.supply']) }))).toEqual(['admin'])
  })

  it('the client and partner frames add it to «فضاءاتك», in both languages', () => {
    expect(CLIENT_LAYOUT).toContain("spaces={spaceLinks(session, locale, t.spaces, 'client', elsewhere)}")
    expect(PARTNER_LAYOUT).toContain("spaces={spaceLinks(session, locale, t.spaces, 'company', elsewhere)}")
    expect(ar.v4espaces.frame.tasks).toBe('مهامي')
    expect(fr.v4espaces.frame.tasks).toBe('Mes tâches')
  })
})
