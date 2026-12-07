import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SHORT_SESSION_COOKIE, sessionOnly } from '@/lib/ds/remember'
import { withParam } from '@/components/admin/kit/params'
import { buildAdminMenu, groupOf, navDoorOf } from '@/components/admin/doors'
import { v4adminAr, v4adminFr } from '@/lib/i18n/v4/admin'

const read = (p: string) => readFileSync(p, 'utf8')

/** V4, agent 3: the admin core track (frame, speed, sign-in plumbing) */
describe('«خلّيني داخل في الجهاز هذا»: التجديد والخروج', () => {
  it('the middleware writes the refreshed session without a lifetime when the account unticked the box', () => {
    const mw = read('middleware.ts')
    expect(mw).toContain("import { SHORT_SESSION_COOKIE, sessionOnly } from './lib/ds/remember'")
    expect(mw).toContain('const short = request.cookies.has(SHORT_SESSION_COOKIE)')
    expect(mw).toContain('response.cookies.set(name, value, short && value ? sessionOnly(options) : options)')
    // one place only writes the session cookies in the middleware
    expect(mw.match(/response\.cookies\.set\(name, value/g)).toHaveLength(1)
  })

  it('a refresh with the box unticked drops the lifetime, a deletion keeps maxAge 0', () => {
    const refresh = { path: '/', sameSite: 'lax' as const, maxAge: 400 * 24 * 3600 }
    const pick = (short: boolean, value: string, options: typeof refresh) => (short && value ? sessionOnly(options) : options)
    expect(pick(true, 'token', refresh)).toEqual({ path: '/', sameSite: 'lax' })
    expect(pick(false, 'token', refresh)).toEqual(refresh)
    expect(pick(true, '', { ...refresh, maxAge: 0 })).toEqual({ ...refresh, maxAge: 0 })
  })

  it('logging out also removes the short-session mark', () => {
    const auth = read('lib/actions/auth.ts')
    expect(auth).toContain("import { HINT_COOKIE, SHORT_SESSION_COOKIE } from '@/lib/ds/remember'")
    const logout = auth.slice(auth.indexOf('export async function logoutAction'), auth.indexOf('export async function devLoginAction'))
    expect(logout).toContain('store.delete(SHORT_SESSION_COOKIE)')
    expect(logout.indexOf('signOut()')).toBeLessThan(logout.indexOf('store.delete(SHORT_SESSION_COOKIE)'))
    // the signed-in hint goes too (manager, 07/12/2026: tests/v4-signed-in-hint.test.ts)
    expect(logout.indexOf('signOut()')).toBeLessThan(logout.indexOf('store.delete(HINT_COOKIE)'))
    expect(SHORT_SESSION_COOKIE).toBe('labina-short')
  })
})

describe('V4 speed: every section answers at once with its own shape', () => {
  const shapes: Record<string, string> = {
    projets: 'list',
    'projets/[id]': 'file',
    demandes: 'list',
    'demandes/[id]': 'file',
    citoyens: 'list',
    'citoyens/[id]': 'file',
    consultations: 'list',
    'consultations/[id]': 'file',
    devis: 'list',
    'devis/[id]': 'sheet',
    metres: 'sheet',
    suivi: 'board',
    kashf: 'sheet',
    chantiers: 'cards',
    'chantiers/[id]': 'file',
    missions: 'list',
    'missions/[ref]': 'file',
    montage: 'cards',
    'montage/[id]': 'file',
  }
  it.each(Object.entries(shapes))('%s has a loading.tsx shaped "%s", with no data read', (folder, shape) => {
    const src = read(`app/[locale]/admin/${folder}/loading.tsx`)
    expect(src).toContain(`shape="${shape}"`)
    expect(src).toContain('label={LOADING_LABEL}')
    expect(src).not.toMatch(/\bawait\b|\basync\b|sb\(\)/)
  })
})

describe('V4 projets: photo cards, one job, the sheet for a new project', () => {
  const list = read('app/[locale]/admin/projets/page.tsx')
  const q = read('components/admin/projects/queries.ts')
  it('three tabs, stage chips, 48 cards a page, the count from the same query', () => {
    expect(q).toContain("export const PROJECT_TABS = ['open', 'done', 'archived'] as const")
    expect(q).toContain(".select(COLUMNS, { count: 'exact' })")
    expect(list).toContain('const PER_PAGE = 48')
    expect(list).toContain('<Tabs label={w.statusLabel}')
    expect(list).toContain('className="ak-pcards"')
  })
  it('a worksite photo only for those the file route lets see it, else the photo of the kind of building', () => {
    expect(list).toContain("const seesPhotos = session.permissions.has('sites.all') || session.permissions.has('media.publish')")
    expect(list).toContain('fileImage(`/api/files/site/${cover}`')
    expect(list).toContain("TYPE_PHOTO[p.project_type_code ?? ''] ?? 'chantier-3'")
    const view = read('supabase/migrations/20270407090000_v4_3_admin_core_project_covers.sql')
    expect(view).toContain('with (security_invoker = true)')
    expect(view).toContain('revoke all on project_covers from anon, authenticated;')
  })
  it('two waits after the session: rows with counts, then steps with photos; the form only when the sheet is open', () => {
    expect(list).toContain("await Promise.all([getProjectList({ q, tab, status }), creating ? getProjectFormData() : Promise.resolve(null)])")
    expect(list).toContain('const [steps, covers] = await Promise.all([')
    expect(list).toContain('defaultOpen closeHref={here}')
    expect(read('app/[locale]/admin/projets/nouveau/page.tsx')).toContain("const q = new URLSearchParams({ nouveau: '1' })")
  })
  it('the project file paints its head with the project, the step and the tab stream in', () => {
    const file = read('app/[locale]/admin/projets/[id]/page.tsx')
    expect(file).toContain('const accessRead = getSiteAccess(session, id)')
    expect(file).toContain('const stepRead = factsRead.then(fileStep)')
    expect(file).toContain('<Suspense fallback={<FileSkeleton />}>')
    expect(file).not.toContain('const [facts, siteAccess] = await Promise.all([')
  })
})

describe('V4 compact on phones (owner 07/12: "a lot more compact, less bullshit")', () => {
  const css = read('styles/v4/admin.css')
  const phone = css.slice(css.indexOf('/* ── V4 compact on phones'))
  it('one phone block: tight bars, title and main action on one row, one line of intro, no hints', () => {
    expect(phone).toContain('@media (max-width: 1023.98px) {')
    expect(phone).toContain('--ak-bar-h: 50px;')
    expect(phone).toContain('padding: 8px 10px calc(var(--ak-tab-h) + 14px + env(safe-area-inset-bottom));')
    expect(phone).toContain('flex-wrap: nowrap;')
    expect(phone).toContain('font-size: 1.18rem;')
    expect(phone).toContain('-webkit-line-clamp: 1;')
    expect(phone).toMatch(/\.ak-stat-h \{\s+display: none;/)
  })
  it('tabs are separate pills, the open one marked', () => {
    expect(css).toContain('/* tabs: one segmented row of separate pills')
    expect(css).toMatch(/\.ak-tab\[aria-current\] \{\s+background: #fff;/)
  })
})

describe('never twice: a page head never repeats the door name (the top bar and the rail show it)', () => {
  const files = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.tsx') ? [join(dir, e.name)] : []))
  it.each(['app/[locale]/admin', 'components/admin'])('no kicker={…doors.…} under %s', (dir) => {
    const bad = files(dir).filter((f) => /kicker=\{[^}]*\bdoors\./.test(read(f)))
    expect(bad).toEqual([])
  })
})

describe('Today: the Saturday pay card fills its own placeholders (withN only fills {n})', () => {
  it('no «{date}» or «{w}» left on the card (found by the mock render, 07/12)', () => {
    const page = read('app/[locale]/admin/page.tsx')
    expect(page).not.toContain('withN(w.pay')
    expect(page).toContain("w.pay.replace('{date}', formatDate(pay.saturday))")
    expect(page).toContain("w.payWho.replace('{w}', formatNumber(pay.workers)).replace('{s}', formatNumber(pay.sites))")
    // every other {x} placeholder in the admin texts is {n} (withN) or filled by name where it is used
    const texts = read('lib/i18n/v4/admin.ts')
    const named = [...new Set([...texts.matchAll(/\{([a-z]+)\}/g)].map((m) => m[1]))].sort()
    expect(named).toEqual(['date', 'n', 'name', 'r', 's', 'type', 'w'])
  })
})

describe('projects list, 07/12 (manager): the lead as an initial, «مشاريعي», links never get a second ?', () => {
  const list = read('app/[locale]/admin/projets/page.tsx')
  it('the lead: a 22px initial in the photo corner, full name on hover and for screen readers, gold when it is me', () => {
    expect(read('components/admin/projects/queries.ts')).toContain('technical_lead_id, lead:users!projects_technical_lead_id_fkey(full_name)')
    expect(list).toContain("<span className={`ak-pc-lead${p.technical_lead_id === me ? ' ak-pc-lead--me' : ''}`} title={p.lead.full_name}>")
    expect(list).toContain('<span className="sr-only">{`${t.admin3.file.lead}: ${p.lead.full_name}`}</span>')
    expect(read('styles/v4/admin.css')).toMatch(/\.ak-pc-lead \{[^}]*width: 22px;[^}]*height: 22px;/)
  })
  it('«مشاريعي» keeps the projects I lead (out of the tab\'s rows, no extra query); the stage chips count inside it', () => {
    expect(list).toContain("const mine = sp.moi === '1'")
    expect(list).toContain('const scoped = mine ? all.filter((p) => p.technical_lead_id === me) : all')
    expect(list).toContain("if (mineCount > 0 || mine) chips.push({ href: linkWith('moi', mine ? null : '1'), label: w.mine, count: mineCount, on: mine })")
    expect(list).toContain("keep={{ status: exact ?? undefined, etape: stage ?? undefined, moi: mine ? '1' : undefined }}")
  })
  it('every link of the list is built from the bare path (was `?status=done?status=done&etape=…`)', () => {
    expect(list).not.toContain('withParam(here,')
    expect(list).toContain('const linkWith = (key: string, value: string | null) => withParam(base, query, key, value)')
    const sp = { status: 'done', q: 'villa', nouveau: undefined, page: '3', ok: 'saved' }
    const href = withParam('/ar/admin/projets', sp, 'etape', 'devis')
    expect(href.split('?')).toHaveLength(2)
    expect(href).toBe('/ar/admin/projets?status=done&q=villa&etape=devis')
  })
})

describe('the project file with the kit (V4, 07/12): one band, sheets for edit and delete, compact on phones', () => {
  const file = read('app/[locale]/admin/projets/[id]/page.tsx')
  const parts = read('components/admin/projects/FileParts.tsx')
  const trash = read('components/admin/projects/TrashProject.tsx')
  const css = read('styles/v4/admin.css')
  it('the head: back to the list, ref · city · m², the 7 stages as a strip (bars only on a phone)', () => {
    expect(file).toContain('back={{ href: base, label: t.projects.title }}')
    expect(parts).toContain("export const FILE_PATH: readonly FileStage[] = FILE_STAGES.filter((s) => s !== 'archive')")
    expect(parts).toContain('<Steps\n        bars')
    expect(css).toMatch(/@container \(max-width: 43\.99rem\) \{[\s\S]*?\.ak-steps--bars \.ak-step-txt \{\s+position: absolute;/)
  })
  it('ONE dark band says the next step and holds its one button; the lead is on it, not twice on the card', () => {
    expect(parts).toContain('<section id="file-head" className="ak-next"')
    expect(parts).toContain("className={btn('gold')}")
    expect(parts).not.toContain('{ label: p.lead, value: lead }')
    expect(file).not.toContain('lead={leadName}\n            client={client}')
  })
  it('edit and delete open in the sheet, their data read only when open; old addresses check the right first', () => {
    expect(file).toContain("const editing = canManage && sp.modifier === '1'")
    expect(file).toContain("const trashing = !editing && has('projects.delete') && sp.supprimer === '1'")
    expect(file).toContain('trashing ? getProjectFootprint(id) : Promise.resolve(null)')
    expect(file).toContain('defaultOpen closeHref={page}')
    expect(trash).toContain('defaultOpen closeHref={closeHref}')
    expect(read('app/[locale]/admin/projets/[id]/modifier/page.tsx')).toMatch(/await requireStaff\(locale, 'projects\.file'\)[\s\S]*redirect\(/)
    expect(read('app/[locale]/admin/projets/[id]/supprimer/page.tsx')).toMatch(/await requireStaff\(locale, 'projects\.delete'\)[\s\S]*redirect\(/)
    expect(read('app/[locale]/admin/projets/nouveau/page.tsx')).toMatch(/await requireStaff\(locale, 'projects\.file'\)[\s\S]*redirect\(/)
  })
  it('a new quote opens in the sheet; the four tabs keep their ids and fit one phone row', () => {
    expect(file).toContain('<Btn sheet={ESTIMATE_SHEET} kind="line" size="sm">')
    expect(file).toContain('id: `file-tab-${x}`')
    expect(read('components/admin/kit/Chips.tsx')).toContain('<Link id={c.id} href={c.href} scroll={false}')
    expect(read('lib/i18n/v4/admin.ts')).toContain("tabs: { resume: 'Aperçu', etude: 'Étude et devis', chantier: 'Chantier', finance: 'Finances' }")
  })
  it('review 07/12: two budgets never share a name, no empty report tile, 6 key facts then «المزيد»', () => {
    expect(parts).toContain('label: t.v4admin.file.clientBudget, value: <Money value={project.budget_amount}')
    expect(parts).not.toContain('label: s.budget,')
    expect(read('lib/i18n/v4/admin.ts')).toContain("clientBudget: 'ميزانية الحريف',")
    expect(file).toContain('{siteAccess && lastReport && (')
    expect(parts).toContain('<details id="project-facts-more" className="ak-facts-more">')
    const key = parts.slice(parts.indexOf('const key: Item[] = ['), parts.indexOf('const rest: Item[] = []'))
    for (const label of ['p.cardClient', 'p.place', 'p.area', 'p.cardCalendar', 't.v4admin.file.clientBudget', 't.build.label']) expect(key).toContain(`label: ${label}`)
    expect(key.match(/label: /g)).toHaveLength(6)
  })
  it('the shared cards keep their look but the stack spaces them (no double margins)', () => {
    expect(file).toContain('<div className="ak-stack" data-tab={tab}>')
    expect(css).toContain('.ak-stack > *,\n.ak-stack > * > :is(section, div):first-child {\n  margin-block: 0;\n}')
  })
})

describe('order F frame (owner 07/12: "10 or 100 times easier"): 3 doors, the rest as tiles in «المزيد»', () => {
  it('each path lights one door: Today, a file (projects, or the detail page of a file section), or «المزيد»', () => {
    expect(navDoorOf('/ar/admin')).toBe('today')
    expect(navDoorOf('/fr/admin/notifications')).toBe('today')
    expect(navDoorOf('/ar/admin/projets')).toBe('files')
    expect(navDoorOf('/ar/admin/projets/3f1e2d4c-0000-4000-8000-000000000001')).toBe('files')
    expect(navDoorOf('/ar/admin/demandes/42')).toBe('files')
    expect(navDoorOf('/fr/admin/missions/MIS-0003')).toBe('files')
    expect(navDoorOf('/ar/admin/demandes')).toBe('more')
    expect(navDoorOf('/ar/admin/materiaux')).toBe('more')
    expect(navDoorOf('/ar/admin/fournisseurs/3f1e2d4c-0000-4000-8000-000000000001')).toBe('more')
    expect(navDoorOf('/ar/admin/a-new-section')).toBe('more')
    expect(navDoorOf('/ar/espace')).toBeNull()
  })
  it('the tile of a path: the old door, and the old «more» is the settings tile', () => {
    expect(groupOf('/ar/admin')).toBeNull()
    expect(groupOf('/ar/admin/demandes/42')).toBe('clients')
    expect(groupOf('/ar/admin/fournisseurs')).toBe('partners')
    expect(groupOf('/fr/admin/prix')).toBe('catalog')
    expect(groupOf('/ar/admin/utilisateurs')).toBe('settings')
  })

  const base = '/ar/admin'
  const labels = { nav: v4adminAr.nav, groups: { ...v4adminAr.doors, clients: v4adminAr.doorsShort.clients, settings: v4adminAr.settings } }
  const item = (seg: string, badge?: number) => ({ href: seg ? `${base}/${seg}` : base, label: seg || 'home', badge })
  const all = [item(''), item('projets'), item('suivi', 2), item('demandes', 3), item('materiaux'), item('prix', 1), item('utilisateurs'), item('corbeille'), item('corbeille'), item('compte')]

  it('the super admin: 3 doors, no counters on them; the tiles keep the counters and every page (nothing lost)', () => {
    const menu = buildAdminMenu(all, base, labels, false)
    expect(menu.doors.map((d) => d.key)).toEqual(['today', 'files', 'more'])
    expect(menu.doors.map((d) => d.label)).toEqual(['توّا', 'الملفّات', 'المزيد'])
    expect(menu.groups[0].label).toBe('الحرفاء') // not «الحرفاء والملفات»: «الملفّات» is a door now
    expect(menu.doors.find((d) => d.key === 'files')?.href).toBe(`${base}/projets`)
    expect(menu.doors.some((d) => 'badge' in d)).toBe(false)
    expect(menu.groups.map((g) => [g.key, g.href, g.badge])).toEqual([
      ['clients', `${base}/suivi`, 5],
      ['catalog', `${base}/materiaux`, 1],
      ['settings', `${base}/utilisateurs`, undefined],
    ])
    const reachable = new Set([...menu.doors.map((d) => d.href), ...menu.groups.flatMap((g) => g.pages.map((p) => p.href))])
    for (const i of all) expect(reachable.has(i.href), i.href).toBe(true)
    expect(menu.groups.flatMap((g) => g.pages).filter((p) => p.href.endsWith('/corbeille'))).toHaveLength(1)
  })
  it('«الملفّات» opens the first list the account has; a temporary password only gets «المزيد» (my account)', () => {
    expect(buildAdminMenu([item('demandes'), item('citoyens')], base, labels, false).doors.find((d) => d.key === 'files')?.href).toBe(`${base}/demandes`)
    expect(buildAdminMenu([item('chantiers')], base, labels, false).doors.map((d) => d.key)).toEqual(['today', 'more'])
    const temp = buildAdminMenu([item('compte')], base, labels, true)
    expect(temp.doors.map((d) => d.key)).toEqual(['more'])
    expect(temp.groups.map((g) => g.key)).toEqual(['settings'])
  })
  it('the «المزيد» door and the avatar open the same sheet: tiles first, then the account', () => {
    const shell = read('components/admin/AdminShell.tsx')
    expect(shell.match(/target=\{MORE_SHEET\}/g)).toHaveLength(2)
    expect(shell.indexOf('<MoreSlot')).toBeLessThan(shell.indexOf('<SpacesSlot'))
    expect(read('components/admin/AdminNav.tsx')).toContain('aria-controls={MORE_SHEET}')
    expect(read('styles/v4/admin.css')).toContain('grid-template-columns: repeat(3, minmax(0, 1fr));')
  })
  it('the door names are short, in both languages', () => {
    for (const nav of [v4adminAr.nav, v4adminFr.nav]) for (const w of Object.values(nav)) expect(w.split(/\s+/).length).toBeLessThanOrEqual(2)
  })
})
