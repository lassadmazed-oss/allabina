import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SHORT_SESSION_COOKIE, sessionOnly } from '@/lib/ds/remember'
import { withParam } from '@/components/admin/kit/params'
import { buildAdminMenu, groupOf, navDoorOf } from '@/components/admin/doors'
import { FILE_CHIPS, chipHref, newestFirst, requestMatches, requestPhoto } from '@/components/admin/projects/files'
import { STORY_LINES, contactLinks, fileStory } from '@/components/admin/projects/story'
import { REQUEST_STORY_LINES, firstWords, preferredMove, requestNext, requestStory, storyText, type RequestNextInput } from '@/components/admin/requests/next'
import { REQUEST_STATUSES } from '@/lib/citizens'
import type { FileFacts } from '@/lib/project-file'
import { v4adminAr, v4adminFr } from '@/lib/i18n/v4/admin'
import { LATE_DAYS, TEAM_AI, daysSince, lineText, lineVerb, sinceLabel, splitNow } from '@/components/admin/today/lines'
import { existsSync } from 'node:fs'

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
  const list = read('app/[locale]/admin/projets/page.tsx') + read('components/admin/projects/FileCards.tsx')
  const q = read('components/admin/projects/queries.ts')
  it('one search and 4 chips (F6.7), 48 cards a page, the count from the same query', () => {
    expect(q).toContain("export const PROJECT_TABS = ['open', 'done', 'archived'] as const")
    expect(q).toContain(".select(COLUMNS, { count: 'exact' })")
    expect(list).toContain('const PER_PAGE = 48')
    expect(list).toContain('const chips: Chip[] = FILE_CHIPS.map(')
    expect(list).not.toContain('<Tabs')
    expect(list).toContain('className="ak-pcards"')
  })
  it('a worksite photo only for those the file route lets see it, else the photo of the kind of building', () => {
    expect(list).toContain("const seesPhotos = session.permissions.has('sites.all') || session.permissions.has('media.publish')")
    expect(list).toContain('fileImage(`/api/files/site/${cover}`')
    expect(list).toContain("TYPE_PHOTO[p.project_type_code ?? ''] ?? 'chantier-3'")
    expect(list).toContain('const photo = requestPhoto(r)')
    const view = read('supabase/migrations/20270407090000_v4_3_admin_core_project_covers.sql')
    expect(view).toContain('with (security_invoker = true)')
    expect(view).toContain('revoke all on project_covers from anon, authenticated;')
  })
  it('two waits after the session: rows with counts, then steps with photos; the form only when the sheet is open', () => {
    // Agent 1 (11/12/2026): the rows start with the session; steps and photos as soon as they are here
    expect(list).toContain('const listRead = started(getProjectList({ q, tab, status }))')
    expect(list).toContain('listRead,\n    creating ? getProjectFormData() : Promise.resolve(null),\n    withRequests ? getOpenRequests(q) : Promise.resolve([] as RequestCardRow[]),')
    expect(list).toContain('const [steps, covers] = await Promise.all([stepsRead, coversRead])')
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
  it('no «{date}» or «{w}» left on the card (found by the mock render, 07/12; a line of «توّا» since F6)', () => {
    const page = read('components/admin/today/Now.tsx')
    expect(page).not.toContain('withN(w.pay')
    expect(page).toContain("w.pay.replace('{date}', formatDate(pay.saturday))")
    expect(page).toContain('fillText(w.payWho, { w: formatNumber(pay.workers), s: formatNumber(pay.sites) })')
    // every other {x} placeholder in the admin texts is {n} (withN) or filled by name where it is used
    const texts = read('lib/i18n/v4/admin.ts')
    const named = [...new Set([...texts.matchAll(/\{([a-z]+)\}/g)].map((m) => m[1]))].sort()
    expect(named).toEqual(['date', 'n', 'name', 'r', 's', 'type', 'w'])
  })
})

describe('«الملفّات» (order F, F6.7): projects and requests in one list, «مشاريعي», links never get a second ?', () => {
  const list = read('app/[locale]/admin/projets/page.tsx') + read('components/admin/projects/FileCards.tsx')
  const q = read('components/admin/projects/queries.ts')
  it('a request without a project is a file at stage «المطلب» (open, not deleted, not refused or completed)', () => {
    expect(q).toContain(".is('project_id', null)")
    expect(q).toContain(".not('status', 'in', '(refused,completed)')")
    expect(q).toContain(".is('deleted_at', null)")
    expect(list).toContain('const withRequests = seesRequests && !status')
    expect(list).toContain("<span className=\"ak-pc-stage ak-pc-stage--req\">{t.projectFile.stages.demande}</span>")
    expect(list).toContain('href={`/${locale}/admin/demandes/${c.r.id}`}')
    expect(newestFirst([{ at: '2026-12-01', k: 'p1' }], [{ at: '2026-12-05', k: 'r1' }, { at: '2026-11-20', k: 'r2' }]).map((x) => x.k)).toEqual(['r1', 'p1', 'r2'])
    expect(requestMatches({ ref: 'DEM-2026-0042', citizens: { full_name: 'Amel Ben Ali' } }, 'amel')).toBe(true)
    expect(requestMatches({ ref: 'DEM-2026-0042', citizens: null }, '0042')).toBe(true)
    expect(requestMatches({ ref: 'DEM-2026-0042', citizens: null }, 'villa')).toBe(false)
  })
  it('the photo of a request: its work kind first, else its house type', () => {
    expect(requestPhoto({ housing_type: 'maison', work_kind: 'cloture', space_kind: null })).toBe('tile-garden')
    expect(requestPhoto({ housing_type: 'autre', work_kind: 'amenagement', space_kind: 'cafe' })).toBe('proj-cafe')
    expect(requestPhoto({ housing_type: 'villa', work_kind: 'construction', space_kind: null })).toBe('proj-villa')
    expect(requestPhoto({ housing_type: 'autre', work_kind: null, space_kind: null })).toBe('chantier-3')
  })
  it('4 chips: open files · mine · handed over · archive; the search words stay', () => {
    expect(FILE_CHIPS).toEqual(['all', 'mine', 'done', 'archived'])
    expect(chipHref('/ar/admin/projets', 'all', '')).toBe('/ar/admin/projets')
    expect(chipHref('/ar/admin/projets', 'mine', 'villa')).toBe('/ar/admin/projets?q=villa&moi=1')
    expect(chipHref('/ar/admin/projets', 'done', '')).toBe('/ar/admin/projets?status=done')
  })
  it('«مشاريعي» = the projects I lead and the requests given to me, out of the rows already read', () => {
    expect(list).toContain('const myProjects = all.filter((p) => p.technical_lead_id === me)')
    expect(list).toContain('const myRequests = requests.filter((r) => r.assigned_to === me)')
  })
  it('cards: photo + stage + name + who + 7 bars; no next step, no numbers, no initial; a name wraps, never cut', () => {
    for (const gone of ['f.actions[step.next]', 'ak-pc-lead', 'ak-pc-meta', 'built_area_m2']) expect(list, gone).not.toContain(gone)
    const css = read('styles/v4/admin.css')
    const name = css.slice(css.indexOf('.ak-pc-name {'), css.indexOf('.ak-pc-who {'))
    expect(name).not.toMatch(/line-clamp|ellipsis|nowrap/)
    expect(css).not.toContain('.ak-pc-lead {')
    const now = css.slice(css.indexOf('.ak-now-tx b > span,'), css.indexOf('.ak-now-tx small {\n  font-size'))
    expect(now).not.toMatch(/ellipsis|nowrap/)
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
    // F6.2: no back on the photo, the shell has one (top bar on a phone, path line on a computer)
    expect(file).not.toContain('backLabel=')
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
    expect(file).toContain('<div className="ak-stack" data-tab={open}>')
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

describe('«توّا» (order F, F6.1): one list, the first line gold, no reading', () => {
  it('a line: the project or site in bold, what it is in ≤ 3 words under it; a count line has only its short name', () => {
    const w = v4adminAr.now
    expect(lineText({ key: 'file-1', step: 'devis_validate', title: 'صادق ولّا رجّع الديفي', reason: 'فيلا بالمنزه' }, w)).toEqual({ main: 'فيلا بالمنزه', sub: 'ديفي يستنّاك' })
    expect(lineText({ key: 'validate-9', title: 'صادق على التقارير', reason: 'دار عائلة الطرابلسي · تقارير بعثها فريق الحضيرة' }, w)).toEqual({ main: 'دار عائلة الطرابلسي', sub: 'تقارير تستنّاك' })
    expect(lineText({ key: 'purchases', title: 'مطالب شراء تنتظر المصادقة', reason: null }, w)).toEqual({ main: 'طلبات شراء', sub: null })
    expect(lineText({ key: 'unknown', title: 'Titre long', reason: null }, w)).toEqual({ main: 'Titre long', sub: null })
    // the verb: a file step keeps its own, a count gets one word
    expect(lineVerb({ key: 'file-1', step: 'devis_validate', cta: 'راجع الديفي' }, w)).toBe('راجع الديفي')
    expect(lineVerb({ key: 'suppliers', cta: 'افتح' }, w)).toBe('فعّل')
  })
  it('every kind of line the queue makes has a short name (≤ 3 words) in both languages; every count and site line a verb', () => {
    const queue = read('lib/today-queue.ts')
    const counts = [...queue.matchAll(/count\('([a-z]+)'/g)].map((m) => m[1])
    const sites = [...queue.matchAll(/key: `([a-z]+)-\$\{c\.id\}`/g)].map((m) => m[1])
    const steps = [...queue.slice(queue.indexOf('const STEP'), queue.indexOf('const ICON')).matchAll(/^  ([a-z_]+): /gm)].map((m) => m[1])
    expect(counts.length).toBeGreaterThan(15)
    // + `pay-<site>`: Saturday's pay per site (live A1, origin/v1 07/12/2026)
    expect(new Set(sites)).toEqual(new Set(['validate', 'report', 'tasks', 'incoming', 'pay']))
    expect(steps.length).toBe(16)
    for (const now of [v4adminAr.now, v4adminFr.now]) {
      for (const k of [...counts, ...sites, ...steps]) {
        expect(now.what[k], k).toBeTruthy()
        expect(now.what[k].split(/\s+/).length, k).toBeLessThanOrEqual(3)
      }
      for (const k of [...counts, ...sites]) expect(now.go[k], k).toBeTruthy()
    }
    expect(Object.keys(v4adminFr.now.what).sort()).toEqual(Object.keys(v4adminAr.now.what).sort())
    expect(Object.keys(v4adminFr.now.go).sort()).toEqual(Object.keys(v4adminAr.now.go).sort())
  })
  it('since when, in days (Tunis dates), red from 3 days', () => {
    expect(daysSince('2026-12-07', '2026-12-07')).toBe(0)
    expect(daysSince('2026-12-06T23:10:00+01:00', '2026-12-07')).toBe(1)
    expect(daysSince('2026-11-29', '2026-12-07')).toBe(8)
    expect(daysSince(null, '2026-12-07')).toBeNull()
    const w = v4adminAr.now
    expect([0, 1, 4].map((d) => sinceLabel(d, w))).toEqual(['اليوم', 'البارح', '4 أيّام'])
    expect(sinceLabel(2, v4adminFr.now)).toBe('2 j')
    expect(LATE_DAYS).toBe(3)
  })
  it('what waits on someone else is folded, the rest keeps its order', () => {
    const tasks = [{ key: 'a', bucket: 'review' }, { key: 'b', bucket: 'wait' }, { key: 'c', bucket: 'todo' }] as const
    const { now, wait } = splitNow(tasks)
    expect(now.map((x) => x.key)).toEqual(['a', 'c'])
    expect(wait.map((x) => x.key)).toEqual(['b'])
  })
  it('every team has a 3D icon of the set', () => {
    for (const ai of Object.values(TEAM_AI)) expect(existsSync(`public/ds/icons/ai/${ai}-128.webp`), ai).toBe(true)
  })
  it('the page: search on top, one gold button (the first line), no hello / counters / cards', () => {
    const page = read('components/admin/today/Now.tsx') + read('app/[locale]/admin/page.tsx')
    expect(page.indexOf('<Search')).toBeLessThan(page.indexOf('id="today-list"'))
    expect(page).toContain("btn(first ? 'gold' : 'line', 'sm')")
    expect(page.match(/'gold'/g)).toHaveLength(1)
    for (const gone of ['<PageHead', 'w.morning', '<Stats label={w.counters}', '<Card', '<Chips', 'kind="gold"']) expect(page, gone).not.toContain(gone)
    expect(page).toContain('className="ak-fold ak-now-wait"')
    expect(page).toContain('t.tache.openTaskMode')
  })
})

describe('one file on one page (order F, F6.2): photo, who, bars, next step, «شنوّة صار», the rest folded', () => {
  const file = read('app/[locale]/admin/projets/[id]/page.tsx')
  const top = read('components/admin/projects/FileTop.tsx')
  const css = read('styles/v4/admin.css')
  const facts: FileFacts = {
    status: 'active',
    createdAt: '2026-11-01T09:00:00Z',
    contractSignedOn: '2026-11-20',
    contractPriced: true,
    installments: 2,
    requests: [{ created_at: '2026-10-30T08:00:00Z' }],
    metres: [
      { id: 'm1', status: 'validated', created_at: '2026-11-02T08:00:00Z', validated_at: '2026-11-05T10:00:00Z' },
      { id: 'm2', status: 'draft', created_at: '2026-11-03T08:00:00Z', validated_at: null },
    ],
    versions: [{ id: 'v1', status: 'validated', created_at: '2026-11-06T08:00:00Z', submitted_at: '2026-11-08T08:00:00Z', decided_at: '2026-11-10T08:00:00Z' }],
    unconfirmed: 0,
    offers: [{ version_id: 'v1', status: 'accepted', sent_at: '2026-11-12T08:00:00Z', responded_at: '2026-11-15T08:00:00Z' }],
    reports: [
      { status: 'submitted', report_date: '2026-12-01', submitted_at: '2026-12-01T17:00:00Z' },
      { status: 'submitted', report_date: '2026-12-03', submitted_at: '2026-12-03T17:00:00Z' },
      { status: 'draft', report_date: '2026-12-04', submitted_at: null },
    ],
    receivedOn: null,
  }

  it('«شنوّة صار»: the newest first, 5 lines, only what really happened (a validated metre, one line for the reports)', () => {
    const story = fileStory(facts)
    expect(STORY_LINES).toBe(5)
    expect(story.map((x) => x.key)).toEqual(['report', 'contract', 'offerYes', 'offerSent', 'devisOk'])
    expect(story[0].at).toBe('2026-12-03T17:00:00Z')
    const all = fileStory(facts, 99).map((x) => x.key)
    expect(all).toEqual(['report', 'contract', 'offerYes', 'offerSent', 'devisOk', 'devisSent', 'metre', 'opened', 'request'])
    expect(all.filter((k) => k === 'metre')).toHaveLength(1)
    expect(all.filter((k) => k === 'report')).toHaveLength(1)
    // a declined offer says so; a new file has one line
    expect(fileStory({ ...facts, offers: [{ ...facts.offers[0], status: 'declined' }] }, 99).map((x) => x.key)).toContain('offerNo')
    expect(fileStory({ ...facts, requests: [], metres: [], versions: [], offers: [], reports: [], contractSignedOn: null })).toEqual([{ key: 'opened', at: facts.createdAt }])
  })

  it('every story line has a short text in ar and fr (≤ 6 words), and the shared title stays «شنوّة صار»', () => {
    expect(v4adminAr.file.storyTitle).toBe('شنوّة صار')
    const keys = Object.keys(v4adminAr.file.story)
    expect(keys.sort()).toEqual(Object.keys(v4adminFr.file.story).sort())
    for (const k of ['opened', 'request', 'metre', 'devisSent', 'devisOk', 'offerSent', 'offerYes', 'offerNo', 'contract', 'report', 'received']) {
      for (const w of [v4adminAr, v4adminFr]) {
        const line = (w.file.story as Record<string, string>)[k]
        expect(line, k).toBeTruthy()
        expect(line.split(/\s+/).length, `${k}: ${line}`).toBeLessThanOrEqual(6)
      }
    }
  })

  it('call and WhatsApp only for a real Tunisian number; WhatsApp opens apart', () => {
    expect(contactLinks('58415520')).toEqual({ tel: 'tel:+21658415520', wa: 'https://wa.me/21658415520' })
    expect(contactLinks('+216 58 415 520')).toEqual({ tel: 'tel:+21658415520', wa: 'https://wa.me/21658415520' })
    expect(contactLinks('21658415520')?.tel).toBe('tel:+21658415520')
    expect(contactLinks('1234')).toBeNull()
    expect(contactLinks('')).toBeNull()
    expect(contactLinks(null)).toBeNull()
    expect(top).toContain('id="file-whatsapp" target="_blank" rel="noopener noreferrer"')
    expect(top).toContain('<a href={links.tel} className="ak-who-btn" id="file-call"')
    // the number shows only for who may see the clients (the query hides it), the name always
    expect(file).toContain("const seesClients = has('citizens.read')")
  })

  it('the order on the page: photo + name, who, the 7 bars, the next step, «شنوّة صار», then «كلّ التفاصيل» folded', () => {
    const at = (x: string) => {
      const i = file.indexOf(x)
      expect(i, x).toBeGreaterThan(-1)
      return i
    }
    const order = ['<FileHero', '<Who />', '<Stages />', '<NextStep />', '<Story />', '<details id="file-all"'].map(at)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(file).toContain('<details id="file-all" className="ak-fold ak-file-all" open={open !== null}>')
    expect(file).toContain('<summary>{v.file.all}</summary>')
    expect(v4adminAr.file.all).toBe('كلّ التفاصيل')
    // no page head any more: the name is the photo's title; one back only, the shell's
    expect(file).not.toContain('<PageHead')
    expect(top).toContain('<h1>{name}</h1>')
    expect(top).not.toContain('ak-hero-back')
    expect(read('components/admin/AdminShell.tsx')).toContain('<BackArrow label={v.back} signedIn className="ak-top-btn" />')
    expect(read('components/admin/AdminNav.tsx')).toContain('<BackArrow label={back} signedIn className="ak-path-back" />')
  })

  it('a file without a worksite photo shows the photo of its kind; edit and delete wait in the «…» sheet', () => {
    expect(file).toContain("const typePhoto = TYPE_PHOTO[(project.project_type_code as string | null) ?? ''] ?? 'chantier-3'")
    expect(file).toContain("fileImage(`/api/files/site/${cover}`, 'wide')")
    expect(file).toContain('<SheetButton target={MORE_SHEET} label={v.more} className="ak-hero-btn">')
    expect(file).toMatch(/<Sheet id=\{MORE_SHEET\}[\s\S]*?<MoreItem href=\{editHref\} ai="blueprint"[\s\S]*?<MoreItem href=\{sheetHref\('supprimer'\)\}/)
  })

  it('names wrap, never cut: the photo title and who', () => {
    for (const sel of ['.ak-hero-ttl h1 {', '.ak-who-txt b {']) {
      const block = css.slice(css.indexOf(sel), css.indexOf('}', css.indexOf(sel)))
      expect(block, sel).toContain('overflow-wrap: anywhere')
      expect(block, sel).not.toMatch(/ellipsis|line-clamp|nowrap/)
    }
  })
})

describe('one request = one file (order F, F6.2, step 4b): the project page at stage «المطلب»', () => {
  const page = read('app/[locale]/admin/demandes/[id]/page.tsx')
  const top = read('components/admin/requests/RequestTop.tsx')
  const base: RequestNextInput = { status: 'new', deleted: false, hasProject: false, canManage: true, canDecide: false, canCreate: true, seesProjects: true }

  it('the band: one next step and one gold action, by what the request needs and what this account may do', () => {
    expect(requestNext(base)).toEqual({ key: 'make', act: 'make', to: null })
    expect(requestNext({ ...base, canCreate: false })).toEqual({ key: 'new', act: 'move', to: 'under_study' })
    expect(requestNext({ ...base, canCreate: false, status: 'under_study' })).toEqual({ key: 'under_study', act: 'move', to: 'pending_decision' })
    expect(requestNext({ ...base, canCreate: false, status: 'missing_documents' })).toEqual({ key: 'missing_documents', act: 'move', to: 'under_study' })
    expect(requestNext({ ...base, status: 'pending_decision', canDecide: true })).toEqual({ key: 'decide', act: 'decide', to: null })
    expect(requestNext({ ...base, status: 'pending_decision' })).toEqual({ key: 'decisionWait', act: null, to: null })
    expect(requestNext({ ...base, hasProject: true })).toEqual({ key: 'project', act: 'project', to: null })
    expect(requestNext({ ...base, hasProject: true, seesProjects: false }).act).toBeNull()
    expect(requestNext({ ...base, status: 'refused' })).toEqual({ key: 'refused', act: null, to: null })
    expect(requestNext({ ...base, deleted: true }).key).toBe('deleted')
    expect(requestNext({ ...base, canManage: false, canCreate: false })).toEqual({ key: 'wait', act: null, to: null })
    // a move never decides: accept / refuse stay with whoever has citizens.decide
    for (const st of REQUEST_STATUSES) expect(['accepted_conditional', 'refused']).not.toContain(preferredMove(st))
  })

  it('every band line and verb has short words in ar and fr', () => {
    const keys = ['deleted', 'project', 'decide', 'decisionWait', 'make', 'new', 'under_study', 'missing_documents', 'accepted_conditional', 'in_progress', 'refused', 'completed', 'wait']
    for (const w of [v4adminAr, v4adminFr]) {
      expect(Object.keys(w.request.next).sort()).toEqual([...keys].sort())
      for (const k of keys) expect((w.request.next as Record<string, string>)[k].split(/\s+/).length, k).toBeLessThanOrEqual(7)
      for (const st of REQUEST_STATUSES) {
        const to = preferredMove(st)
        if (to) expect((w.request.moveTo as Record<string, string>)[to], `${st} → ${to}`).toBeTruthy()
      }
      for (const g of Object.values(w.request.go)) expect(g.split(/\s+/).length).toBeLessThanOrEqual(3)
    }
    expect(v4adminAr.request.start).toBe('يحبّ يبدا')
  })

  it('«شنوّة صار»: the history newest first, «المطلب وصل» at the end, 5 lines, a note as its first words', () => {
    const story = requestStory('2026-12-01T08:00:00Z', [
      { kind: 'note', to_status: null, note: 'الحريف يحبّ يزيد بيت ثالثة فوق القاراج ويبدا في الربيع', created_at: '2026-12-04T09:00:00Z' },
      { kind: 'status', to_status: 'under_study', note: null, created_at: '2026-12-03T09:00:00Z' },
      { kind: 'contact', to_status: null, note: 'كلّمتو', created_at: '2026-12-02T09:00:00Z' },
    ])
    expect(story.map((x) => x.kind)).toEqual(['note', 'status', 'contact', 'request'])
    expect(REQUEST_STORY_LINES).toBe(5)
    const many = Array.from({ length: 9 }, (_, i) => ({ kind: 'note', to_status: null, note: 'x', created_at: `2026-12-0${i + 1}T09:00:00Z` }))
    expect(requestStory('2026-11-30T08:00:00Z', many)).toHaveLength(5)
    const w = { request: v4adminAr.file.story.request, status: { under_study: 'قيد الدراسة' }, kinds: { status: 'تبديل حالة', note: 'ملاحظة داخلية', contact: 'اتّصال بالحريف', document: 'وثيقة' } }
    expect(story.map((x) => storyText(x, w))).toEqual(['ملاحظة داخلية: الحريف يحبّ يزيد بيت ثالثة فوق…', 'قيد الدراسة', 'اتّصال بالحريف: كلّمتو', 'المطلب وصل'])
    expect(storyText({ kind: 'document', at: '', status: null, note: 'x' }, w)).toBe('وثيقة')
    expect(firstWords('واحد اثنين')).toBe('واحد اثنين')
  })

  it('the order on the page: photo + client, who, «يحبّ يبدا», the 7 bars, the band, «شنوّة صار», then «كلّ التفاصيل» folded', () => {
    const at = (x: string) => {
      const i = page.indexOf(x)
      expect(i, x).toBeGreaterThan(-1)
      return i
    }
    const order = ['<FileHero', '<FileWho', '<RequestStart', '<FileStages', '<RequestNext', '<FileStory', '<details id="file-all"', '<RequestPathCard', '{/* ── معطيات المطلب ── */}', '{/* ── التاريخ ── */}', '</details>'].map(at)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(page).not.toContain('<PageHeader')
    expect(page).toContain('name={citizen.full_name}')
    expect(page).toContain('href={clientHref}')
    // a request that became a project: no bars here, the band opens the project
    expect(page).toContain("{project ? null : <FileStages step={{ stage: 'demande'")
  })

  it('status and decision open in sheets over the page; client page and delete wait in «…»', () => {
    expect(page.indexOf('<Sheet id={MOVE_SHEET}')).toBeLessThan(page.indexOf('<form action={moveHousingRequestAction}'))
    expect(page.indexOf('<Sheet id={DECIDE_SHEET}')).toBeLessThan(page.indexOf('<form action={decideHousingRequestAction}'))
    expect(page).toContain('defaultValue={preferred ?? steps[0]}')
    expect(page).toMatch(/<Sheet id=\{MORE_SHEET\}[\s\S]*?<MoreItem href=\{clientHref\}[\s\S]*?<SheetButton target=\{MOVE_SHEET\}[\s\S]*?deleteRequest/)
    // the bin still shows «في السلّة» and «رجّع» when the request is in it
    expect(page).toContain('{deletedAt ? <TrashBar kind="request"')
    // the band: «اعمل المشروع» is the path card's form; the others open the sheets or the project
    expect(top).toContain('<form action={projectFromRequestAction} className="ak-next-form">')
    expect(top).toContain('<button id="file-next-make" type="submit" className={gold}>')
    expect(top).toContain('<SheetButton target={decideSheet} className={gold}>')
    expect(top).toContain('<SheetButton target={moveSheet} className={gold}>')
  })

  it('«يحبّ يبدا» only when the client said a month, gold «قريب» when it is 3 months away or less', () => {
    expect(top).toContain('const label = wantedStartLabel(value, locale)\n  if (!label) return null')
    expect(top).toContain('<p id="request-start" className="ak-start" data-soon={soon ? \'1\' : undefined}>')
    expect(top).toContain('{soon ? <span className="ak-start-soon">{w.soon}</span> : null}')
    expect(page).toContain('<RequestStart value={(request.wanted_start as string | null) ?? null} locale={locale} t={t} />')
  })
})

describe('the space switch in the admin bar (manager 07/12, same as the spaces\' SpaceFrame): «الإدارة» ▾ opens «فضاءاتك»', () => {
  const shell = read('components/admin/AdminShell.tsx')
  const frame = read('components/espaces/SpaceFrame.tsx')
  const css = read('styles/v4/admin.css')
  it('with 2+ spaces the pill is the switch, in the phone bar after the logo and under the brand on a computer; with one space nothing', () => {
    expect(shell).toMatch(/<BrandMark className="size-\[26px\]" \/>\s*<\/Link>\s*<Suspense fallback=\{null\}>\s*<SpaceChipSlot spaces=\{spaces\} id="space-chip"/)
    expect(shell).toMatch(/<SpaceChipSlot spaces=\{spaces\} id="space-chip-rail"[^>]*rail \/>\s*<\/Suspense>\s*<Suspense fallback=\{<RailSkeleton \/>\}>/)
    expect(shell.match(/if \(list\.length < 2\) return null/g)).toHaveLength(3)
    expect(shell).toContain("const news = list.some((s) => !s.current && s.unread)")
    expect(frame).toContain('many.some((s) => !s.current && s.unread)')
  })
  it('one tap opens «فضاءاتك» as big rows, the current one marked, unread counts kept; the «المزيد» row stays', () => {
    expect(shell).toContain("export const SPACES_SHEET = 'ak-spaces-sheet'")
    expect(shell).toContain('<SheetButton target={SPACES_SHEET} id={id}')
    expect(shell).toContain('<Sheet id={SPACES_SHEET} title={title} closeLabel={closeLabel} lazy={false}>')
    expect(shell).toContain('<nav id="space-switch-sheet" aria-label={title} className="ak-space-rows">')
    expect(shell).toContain("aria-current={s.current ? 'page' : undefined}")
    expect(shell).toContain('<SpacesSlot spaces={spaces} title={v.otherSpaces} unreadLabel={t.notify.unread} />')
    // the same words as the spaces: the pill says the space, the sheet «فضاءاتك»
    expect(shell).toContain('<SpacesSheetSlot spaces={spaces} title={t.spaces.title}')
    expect(frame).toContain('<Sheet id={SPACES_SHEET} title={t.spaces.title}')
    expect(shell).toContain('label={`${label} · ${title}`}')
  })
  it('the same look: yellow pill with the brick, ▾, a red dot ringed by the bar', () => {
    expect(css).toMatch(/\.ak-space-chip \{[^}]*border: 1px solid rgb\(246 195 36 \/ 0\.55\);[^}]*color: var\(--ak-yellow\);/)
    expect(css).toMatch(/\.ak-space-dot \{[^}]*background: var\(--ak-bad\);[^}]*box-shadow: 0 0 0 2px var\(--ak-ink\);/)
    expect(css).toMatch(/\.ak-space-more \{[^}]*transform: rotate\(90deg\);/)
    expect(css).toMatch(/\.ak-space-rows a \{[^}]*min-height: 52px;/)
    expect(css).toMatch(/\.ak-rail:has\(\.ak-space-chip--rail\) \.ak-brand-txt small \{\s+display: none;/)
    expect(read('components/admin/kit/Sheet.tsx')).toContain('<button type="button" id={id} aria-haspopup="dialog"')
  })
})

describe('the bell (manager\'s test 08/12, 64622aca): a tap closes it for good, a new one mid-task only rings', () => {
  const bell = read('components/NotificationCenter.tsx')
  it('what the window already showed in this visit never opens it again (the tap reopened it: A,B → B)', () => {
    expect(bell).toContain('const [shown, setShown] = useState<readonly number[]>([])')
    expect(bell).toContain('.filter((x) => !shown.includes(x.id))')
    expect(bell).toContain("setShown((s) => [...s, ...freshKey.split(',').map(Number)])")
  })
  it('a new notice never opens the window over the page (manager 09/12: it opened by itself on /ar/citoyen/projet): only the short line, which counts as seen', () => {
    expect(bell).not.toContain('firstLook')
    const ring = bell.slice(bell.indexOf("setShown((s) => [...s, ...freshKey.split(',').map(Number)])"))
    expect(ring.slice(0, ring.indexOf('}, [freshKey, locale, toastText])'))).not.toContain('showModal')
    expect(bell).toMatch(/setToast\(\{ text: toastText, ids: freshKey \}\)\s*for \(const id of freshKey\.split\(','\)\.map\(Number\)\) post\(locale, id, 'seen'\)/)
    expect(bell).toContain('id="notification-toast"')
    expect(bell).toContain("for (const id of toast.ids.split(',').map(Number)) post(locale, id, 'seen')")
    expect(bell).toContain('window.setTimeout(() => setToast(null), 6000)')
    expect(bell).toContain('role="status" aria-live="polite"')
  })
  it('the line never takes a click aimed at the page (manager 09/12: «احفظ النسب» opened the toast that had just appeared over it)', () => {
    // on a computer: the bottom corner on the start side, over the menu column, not centred over the page's buttons
    expect(bell).toContain('fixed inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-50 lg:inset-x-auto lg:start-3 lg:bottom-3 lg:w-[16.5rem]')
    // no tap for its first 700 ms: until then the click goes through to what is under it
    expect(bell).toContain('const TOAST_ARM_MS = 700')
    expect(bell).toMatch(/setArmed\(false\)\s+const arm = window\.setTimeout\(\(\) => setArmed\(true\), TOAST_ARM_MS\)/)
    expect(bell).toContain("className={`${armed ? 'pointer-events-auto' : 'pointer-events-none'} mx-auto flex w-full")
    expect(bell).toContain('if (!armed) return')
  })
})

describe('the money path (manager\'s walk 08/12, MET-00001 → DEV-00002 → OFT-00001): no traps between the sheet and the offer', () => {
  const metre = read('app/[locale]/admin/metres/[id]/page.tsx')
  const devis = read('app/[locale]/admin/devis/[id]/page.tsx')
  it('«اعمل الديفي النهائي» only from an APPROVED estimate (it made a 2nd empty sheet from a half-filled one)', () => {
    expect(metre).toContain("canFinal={has('estimates.prepare') && stepOf('approximatif')?.status === 'validated'}")
  })
  it('a sheet opened with «افتح الميتري» counts in the steps, with its quote\'s status (it said «مازال» once approved)', () => {
    expect(metre).toContain("if (metre.kind === kind) return { metreId: metre.id, versionId: version?.id ?? '', status: version?.status ?? 'draft' }")
    expect(metre).toContain(".or('version_id.not.is.null,estimate_id.not.is.null')")
    expect(metre).toContain("select('id, version_no, status')")
  })
  it('the next step at the top of the sheet: what is missing, «0 = not needed» (was only in each line\'s «…»), the jump', () => {
    expect(metre).toContain('const missingRow = firstMissing(data.rows)')
    expect(metre).toContain('id="metre-next"')
    expect(metre).toContain('<span id="metre-zero-hint" className="block text-xs text-ink-soft">{b.notNeededHint}</span>')
    expect(metre).toContain('href={`#b-${missingRow.item.code}`}')
    expect(metre).toContain('href="#bordereau-actions"')
  })
  it('after «صادق»: «حضّر العرض للحريف» gold at the top; «افتح إصداراً جديداً» loud only after a refusal', () => {
    expect(devis).toContain('id="devis-next-offer"')
    expect(devis).toContain("className={status === 'refused' ? btnPrimary : btnGhost}")
  })
  it('no second offer for a request while one is out (sent or accepted): «اسحب العرض» first', () => {
    expect(devis).toContain("const liveOffer = (requestId: string) => offers.some((o) => o.request_id === requestId && (o.status === 'sent' || o.status === 'accepted'))")
    expect(devis).toContain('{openRequests.map((r) => (')
    expect(devis).not.toContain(".filter((r) => r.status !== 'refused' && r.status !== 'completed')\n")
  })
})
