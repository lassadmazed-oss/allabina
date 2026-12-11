import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  GROUP_SHOW,
  RECENT_MAX,
  SEARCH_KINDS,
  SEARCH_RIGHT,
  anyColumn,
  codeKey,
  digitsPattern,
  fold,
  parseQuery,
  pushRecent,
  readRecent,
  refPattern,
  scoreHit,
  searchable,
  seeAllHref,
  wordPattern,
  type RecentItem,
} from '@/lib/admin-search'

/** the pattern as Postgres' ~* reads it, near enough: JS's RegExp with the i flag */
const finds = (pattern: string, text: string) => new RegExp(pattern, 'iu').test(text)

describe('admin search · what was typed', () => {
  it('codes in any form: PRJ-0001, prj1, prj 1, DEM-00013, FAC-2026-00007, MAT-00012-D12', () => {
    expect(parseQuery('PRJ-0001').code).toMatchObject({ prefix: 'PRJ', kind: 'project', num: '1' })
    expect(parseQuery('prj1').code).toMatchObject({ prefix: 'PRJ', num: '1' })
    expect(parseQuery('prj 1').code).toMatchObject({ prefix: 'PRJ', num: '1' })
    expect(parseQuery('DEM-00013').code).toMatchObject({ kind: 'request', num: '13' })
    expect(parseQuery('fac-2026-00007').code).toMatchObject({ kind: 'invoice', year: '2026', num: '7' })
    expect(parseQuery('MAT-00012-D12').code).toMatchObject({ kind: 'material', num: '12', suffix: 'D12' })
    expect(parseQuery('bc-7').code).toMatchObject({ kind: 'order', num: '7' })
    expect(parseQuery('MS-0003').code).toMatchObject({ kind: 'mission', num: '3' })
    // a code searches its own group only: no words
    expect(parseQuery('PRJ-0001').words).toEqual([])
  })
  it('a bare number is a code of any group, and a phone from 4 digits', () => {
    expect(parseQuery('13')).toMatchObject({ code: { prefix: null, num: '13' }, digits: null, numeric: true, words: [] })
    expect(parseQuery('0013').code?.num).toBe('13')
    expect(parseQuery('٢٠١٢').digits).toBe('2012')
  })
  it('phones in any form → the 8 digits', () => {
    for (const typed of ['20123456', '20 123 456', '+216 20 123 456', '0021620123456', '216 20123456', '+216-20-123-456']) {
      expect(parseQuery(typed).digits, typed).toBe('20123456')
      expect(parseQuery(typed).code, typed).toBeNull()
    }
  })
  it('names: tashkeel, hamzas, ة, ى and accents are folded; letters that are not a code stay words', () => {
    expect(fold('أَحْمَد')).toBe('احمد')
    expect(fold('مدرسة الإمام')).toBe('مدرسه الامام')
    expect(fold('مصطفى')).toBe('مصطفي')
    expect(fold('Béton Prêt')).toBe('beton pret')
    expect(parseQuery('علي بن صالح').words).toEqual(['علي', 'بن', 'صالح'])
    expect(parseQuery('ab 12').code).toBeNull()
    expect(parseQuery('احمد ب').words).toEqual(['احمد'])
  })
  it('two letters before anything is searched', () => {
    expect(searchable(parseQuery('ا'))).toBe(false)
    expect(searchable(parseQuery('اح'))).toBe(true)
    expect(searchable(parseQuery('7'))).toBe(true)
  })
})

describe('admin search · the patterns the database matches with', () => {
  it('one typed spelling finds every stored spelling', () => {
    const p = wordPattern(fold('احمد'))
    for (const stored of ['أحمد', 'احمد', 'إحمد', 'أَحْمَد', 'أحـمد']) expect(finds(p, stored), stored).toBe(true)
    expect(finds(wordPattern(fold('فاطمه')), 'فاطمة')).toBe(true)
    expect(finds(wordPattern(fold('فاطمة')), 'فاطمه')).toBe(true)
    expect(finds(wordPattern(fold('مصطفي')), 'مصطفى')).toBe(true)
    // ؤ and ئ: typed with or without the hamza, found either way (fold takes it off its seat)
    expect(finds(wordPattern(fold('مؤسسه')), 'مؤسّسة البناء')).toBe(true)
    expect(finds(wordPattern(fold('موسسة')), 'مؤسّسة البناء')).toBe(true)
    expect(finds(wordPattern(fold('رئيس')), 'رئيس حضيرة')).toBe(true)
    expect(finds(wordPattern(fold('beton')), 'Bétonnière')).toBe(true)
    expect(finds(wordPattern(fold('sfax')), 'SFAX')).toBe(true)
  })
  it('safe inside PostgREST: no backslash, no double quote, no comma, whatever is typed', () => {
    for (const typed of ['a"b', 'a\\b', 'a,b', 'x(y)', '%_*', "l'eau", 'a.b@c.tn']) {
      const p = wordPattern(fold(typed))
      expect(p, typed).not.toMatch(/["\\,]/)
    }
    expect(anyColumn(['name', 'ref'], 'x')).toBe('name.imatch."x",ref.imatch."x"')
  })
  it('phones match with spaces or a country code in the stored number', () => {
    const p = digitsPattern('20123456')
    for (const stored of ['20123456', '20 123 456', '+216 20 123 456', '20-123-456']) expect(finds(p, stored), stored).toBe(true)
    expect(finds(digitsPattern('2012'), '74 000 000')).toBe(false)
  })
  it('codes match with any zeros; MAT brings its sizes; FAC its year; a bare number any group', () => {
    const prj = refPattern(parseQuery('prj1').code!)
    expect(finds(prj, 'PRJ-0001')).toBe(true)
    expect(finds(prj, 'PRJ-0011')).toBe(false)
    const mat = refPattern(parseQuery('MAT-12').code!)
    expect(['MAT-00012', 'MAT-00012-D12'].every((r) => finds(mat, r))).toBe(true)
    expect(finds(mat, 'MAT-00120')).toBe(false)
    expect(finds(refPattern(parseQuery('MAT-00012-D12').code!), 'MAT-00012-D10')).toBe(false)
    expect(finds(refPattern(parseQuery('fac 7').code!), 'FAC-2026-00007')).toBe(true)
    const any = refPattern(parseQuery('13').code!)
    expect(['DEM-00013', 'PRJ-0013', 'FAC-2026-00013', 'MAT-00013-D12'].every((r) => finds(any, r))).toBe(true)
    expect(finds(any, 'DEM-00113')).toBe(false)
  })
})

describe('admin search · the best first', () => {
  it('the exact code, then its sizes, then the phone, then the name from its start, then anything else', () => {
    const code = parseQuery('MAT-12')
    expect(scoreHit(code, { code: 'MAT-00012', title: 'حديد' })).toBe(1000)
    expect(scoreHit(code, { code: 'MAT-00012-D12', title: 'حديد Ø12' })).toBe(950)
    expect(scoreHit(parseQuery('13'), { code: 'DEM-00013', title: 'x' })).toBe(900)
    expect(scoreHit(parseQuery('fac 1'), { code: 'FAC-2026-00001', title: 'x' })).toBe(1000)
    expect(scoreHit(parseQuery('FAC-2026-1'), { code: 'FAC-2026-00001', title: 'x' })).toBe(1000)
    expect(scoreHit(parseQuery('FAC-2025-1'), { code: 'FAC-2026-00001', title: 'x' })).toBe(100)
    expect(scoreHit(parseQuery('+216 20 123 456'), { title: 'x', phone: '20 123 456' })).toBe(800)
    expect(scoreHit(parseQuery('2012'), { title: 'x', phone: '20 123 456' })).toBe(700)
    expect(scoreHit(parseQuery('20 12'), { title: 'x', phone: '+216 20123456' })).toBe(700)
    expect(scoreHit(parseQuery('9999'), { title: 'x', phone: '20 123 456' })).toBe(100)
    const name = parseQuery('احمد')
    expect(scoreHit(name, { title: 'أحمد' })).toBe(600)
    expect(scoreHit(name, { title: 'أحمد بن علي' })).toBe(500)
    expect(scoreHit(parseQuery('بن احمد'), { title: 'علي بن أحمد' })).toBe(400)
    expect(scoreHit(name, { title: 'محمد الاحمدي' })).toBe(300)
    expect(scoreHit(name, { title: 'شركة الجنوب' })).toBe(100)
  })
  it('codeKey: zeros off, the invoice year kept', () => {
    expect(codeKey('PRJ-0001')).toBe('PRJ-1')
    expect(codeKey('FAC-2026-00007')).toBe('FAC-2026-7')
    expect(codeKey('mat-00012-d12')).toBe('MAT-12-D12')
  })
})

describe('admin search · groups, rights, «شوف الكلّ», recent', () => {
  it('every group has the right of its list page', () => {
    expect(Object.keys(SEARCH_RIGHT).sort()).toEqual([...SEARCH_KINDS].sort())
    const nav = readFileSync('lib/admin-nav.ts', 'utf8')
    for (const right of new Set(Object.values(SEARCH_RIGHT))) expect(nav, right).toContain(`has('${right}')`)
    expect(GROUP_SHOW).toBe(5)
  })
  it('«شوف الكلّ» opens the list already searched, only where the list reads ?q=', () => {
    expect(seeAllHref('project', '/ar/admin', 'فيلا صفاقس')).toBe('/ar/admin/projets?q=%D9%81%D9%8A%D9%84%D8%A7%20%D8%B5%D9%81%D8%A7%D9%82%D8%B3')
    expect(seeAllHref('order', '/ar/admin', 'x')).toBe('/ar/admin/achats?list=orders&q=x')
    // no list of their own: workers (each site's page), the clients' offers (their request) → «زيد» in the box
    expect(seeAllHref('worker', '/ar/admin', 'x')).toBeNull()
    expect(seeAllHref('offer', '/ar/admin', 'x')).toBeNull()
    const lists: Record<string, string> = {
      projets: 'components/admin/projects/queries.ts',
      citoyens: 'app/[locale]/admin/citoyens/page.tsx',
      devis: 'app/[locale]/admin/devis/page.tsx',
      factures: 'app/[locale]/admin/factures/page.tsx',
      materiaux: 'app/[locale]/admin/materiaux/page.tsx',
      fournisseurs: 'components/admin/areas/partners/PartnersBoard.tsx',
      demandes: 'app/[locale]/admin/demandes/page.tsx',
      achats: 'app/[locale]/admin/achats/page.tsx',
      depenses: 'app/[locale]/admin/depenses/page.tsx',
      missions: 'app/[locale]/admin/missions/page.tsx',
      utilisateurs: 'app/[locale]/admin/utilisateurs/page.tsx',
    }
    for (const kind of SEARCH_KINDS) {
      const href = seeAllHref(kind, '/ar/admin', 'x')
      if (!href) continue
      const page = href.split('/')[3].split('?')[0]
      expect(lists[page], kind).toBeDefined()
      expect(readFileSync(lists[page], 'utf8'), page).toMatch(/\bq\b/)
    }
  })
  it('recent: the last opened first, each page once, six at most; a broken stored value is dropped', () => {
    const item = (n: number): RecentItem => ({ kind: 'project', href: `/ar/admin/projets/${n}`, title: `P${n}`, code: null, sub: '' })
    let list: RecentItem[] = []
    for (let n = 1; n <= 8; n++) list = pushRecent(list, item(n))
    expect(list.map((r) => r.title)).toEqual(['P8', 'P7', 'P6', 'P5', 'P4', 'P3'])
    expect(pushRecent(list, item(5)).map((r) => r.title)).toEqual(['P5', 'P8', 'P7', 'P6', 'P4', 'P3'])
    expect(list.length).toBe(RECENT_MAX)
    expect(readRecent(JSON.stringify(list))).toEqual(list)
    expect(readRecent('{oops')).toEqual([])
    expect(readRecent(JSON.stringify([{ kind: 'project', href: 'https://evil.example', title: 'x' }]))).toEqual([])
  })
})

describe('admin search · wired in the frame, rights first, no page taller', () => {
  const shell = readFileSync('components/admin/AdminShell.tsx', 'utf8')
  const box = readFileSync('components/admin/AdminSearch.tsx', 'utf8')
  const reads = readFileSync('lib/admin-search-queries.ts', 'utf8')
  const action = readFileSync('lib/actions/admin-search.ts', 'utf8')
  const css = readFileSync('styles/v4/admin-search.css', 'utf8')

  it('every admin page: a field in the desktop path row, an icon in the phone top bar', () => {
    expect(shell).toMatch(/<div className="ak-pathbar no-print">\s*<Suspense fallback=\{<div className="ak-path" \/>\}>\s*<PathSlot[^]*?<\/Suspense>\s*<AdminSearch variant="bar"/)
    expect(shell).toMatch(/<span className="ak-top-end">\s*<AdminSearch variant="sheet"/)
    expect(readFileSync('app/[locale]/admin/layout.tsx', 'utf8')).toContain('userId={session.userId}')
  })
  it('the field is the row’s own height: 36px in a 36px row, the row’s gap kept', () => {
    expect(css).toMatch(/\.ak-pathbar \{\s*display: flex;\s*align-items: center;\s*gap: 12px;\s*min-height: 36px;\s*margin-bottom: 10px;/)
    expect(css).toMatch(/\.ak-pathbar > \.ak-path \{[^}]*margin-bottom: 0;/)
    expect(css).toMatch(/\.ak-gs-field \{[^}]*height: 36px;/)
    // the results float over the page; the phone sheet is a dialog (top layer)
    expect(css).toMatch(/\.ak-gs--bar \.ak-gs-panel \{\s*position: absolute;/)
    expect(box).toContain('d.showModal()')
  })
  it('one read-only action: staff past a temporary password, like every admin page; each group then asks its own right', () => {
    expect(action.startsWith("'use server'")).toBe(true)
    expect(action).toContain('const session = await requireStaff(locale)\n')
    expect(action).not.toMatch(/\.(insert|update|delete|upsert|rpc)\(/)
    expect(reads).not.toMatch(/\.(insert|update|delete|upsert|rpc)\(/)
  })
  it('a group is read only for who holds its right; workers only on the sites the account may enter', () => {
    expect(reads).toContain('const may = (k: SearchKind) => (!only || only === k) && session.permissions.has(SEARCH_RIGHT[k])')
    expect(reads).toContain('const kinds = SEARCH_KINDS.filter(may)')
    // the shared name reads start only when a group that needs them may be read
    expect(reads).toContain("const citizens = may('client') || may('request') || may('offer') ? citizensRead(c) : null")
    expect(reads).toContain("const partners = may('supplier') || may('invoice') ? suppliersRead(c) : null")
    expect(reads).toMatch(/if \(!c\.session\.permissions\.has\('sites\.all'\)\) \{\s*const \{ data \} = await sb\(\)\.from\('project_members'\)\.select\('project_id'\)\.eq\('user_id', c\.session\.userId\)/)
    // the bin is not searched
    for (const table of ['projects', 'citizens', 'housing_requests']) expect(reads, table).toContain(`from('${table}').select(`)
    expect(reads.match(/from\('(projects|citizens|housing_requests)'\)[^\n]*\.is\('deleted_at', null\)/g)?.length).toBe(4)
  })
  it('fast: every read limited; 200 ms after the last key; a late answer never replaces a newer one', () => {
    const froms = reads.match(/sb\(\)\.from\('(?!governorates|project_members)\w+'\)/g) ?? []
    expect(froms.length).toBeGreaterThanOrEqual(15)
    expect(reads.match(/\.limit\(/g)?.length).toBeGreaterThanOrEqual(froms.length)
    expect(box).toContain('const WAIT_MS = 200')
    expect(box).toContain('if (mine !== seq.current) return')
  })
  it('keys: Ctrl+K / ⌘K and «/» outside a field; ↑ ↓ Enter Esc; the recent list per account', () => {
    expect(box).toContain("(e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k'")
    expect(box).toContain("e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !field")
    for (const key of ["'ArrowDown'", "'ArrowUp'", "'Enter'", "'Escape'"]) expect(box).toContain(key)
    expect(box).toContain('const storeKey = `ak-search-recent:${who}`')
    // for the tab only (as KeepFold): names of clients do not stay on a shared computer; the privacy policy lists cookies only
    expect(box).not.toContain('localStorage')
    expect(box.match(/sessionStorage\.\w+\(storeKey/g)?.length).toBe(4)
    expect(box).toContain('role="combobox"')
    expect(box).toContain('aria-activedescendant=')
  })
  it('what the browser walk found (10/12): «شوف الكلّ» only past five; codes and phones left to right; the bar empty after a pick', () => {
    expect(reads).toContain('seeAll: more ? seeAllHref(kind, a, q) : null')
    // «+216 29 000 001» typed in the Arabic page keeps its order
    expect(box).toMatch(/dir=\{q && !\/\[\\u0590-\\u08FF\]\/\.test\(q\) \? 'ltr' : undefined\}/)
    expect(box).toMatch(/const opened = \([^)]*\) => \{\s*remember\([^]*?setQ\(''\)\s*run\(''\)/)
    // the first wait is said on the page, the next ones dim the last results
    expect(box).toContain("state.kind === 'busy' && !shown ?")
  })
  it('AR and FR: every text in both, every group named', async () => {
    const { adminSearchText } = await import('@/lib/i18n/v4/admin-search')
    const ar = adminSearchText('ar')
    const fr = adminSearchText('fr')
    expect(Object.keys(fr).sort()).toEqual(Object.keys(ar).sort())
    for (const k of SEARCH_KINDS) {
      expect(ar.groups[k], k).toBeTruthy()
      expect(fr.groups[k], k).toBeTruthy()
    }
    expect(ar.none).toContain('{q}')
    expect(fr.none).toContain('{q}')
  })
})

describe('admin search · the lists read ?q= with the box’s own matching (manager 10/12/2026)', () => {
  const reads = readFileSync('lib/admin-search-queries.ts', 'utf8')
  const css = readFileSync('styles/v4/admin-search.css', 'utf8')
  const chip = readFileSync('components/admin/SearchChip.tsx', 'utf8')
  it('searchIds: one kind, the same readers and right, at most LIST_MAX ids; one letter or nothing → no filter', () => {
    expect(reads).toContain('export const LIST_MAX = 100')
    expect(reads).toContain("export async function searchIds(session: Session, locale: Locale, kind: SearchKind, raw: unknown): Promise<ListSearch | null> {")
    expect(reads).toContain('if (!text || !searchable(p)) return null')
    expect(reads).toContain('const may = (k: SearchKind) => k === kind && session.permissions.has(SEARCH_RIGHT[k])')
    expect(reads).toContain('const readers = await prepare(session, locale, p, LIST_MAX, may)')
    // the box uses the very same readers
    expect(reads).toContain('const readers = await prepare(session, locale, p, only ? EXPAND : READ, may)')
    // found nothing → an id no row has, never «in.()»
    expect(reads).toContain("export const searchedIds = (found: ListSearch): string[] => (found.ids.size ? [...found.ids] : [NO_ID])")
  })
  it('the chip: «بحث: …» in the filters’ own row, its × back to the list without it; nothing taller', () => {
    expect(chip).toContain('aria-label={`${w.chipClear}: ${text}`}')
    expect(chip).toMatch(/<Link href=\{clear\} scroll=\{false\} className="ak-chip ak-chip--q"/)
    expect(css).toMatch(/\.ak-qline \{\s*display: flex;\s*align-items: center;/)
    expect(css).toMatch(/\.ak-chip\.ak-chip--q \{[^}]*background: var\(--ak-yellow\);/)
  })
  it('requests: the ids the search finds, the chip beside the status chips, the statuses keep the search', () => {
    const page = readFileSync('app/[locale]/admin/demandes/page.tsx', 'utf8')
    expect(page).toContain("const found = await searchIds(session, locale, 'request', sp.q)")
    expect(page).toContain("if (found) query = query.in('id', searchedIds(found))")
    expect(page).toMatch(/<div className=\{found \? 'ak-qline' : undefined\}>\s*\{found && <SearchChip text=\{found\.text\} clear=\{withParam\(path, sp, 'q', ''\)\}/)
    // the status chips are built from sp: q stays
    expect(page).toContain("withParam(path, sp, 'status', s)")
  })
  it('purchases: both tabs searched (their counts too); the status form keeps it; «waiting» is not searched', () => {
    const page = readFileSync('app/[locale]/admin/achats/page.tsx', 'utf8')
    // speed (Agent 1, 11/12/2026): without a search text the lists start before the session (searchIds would return null
    // without reading anything); with one, they wait for the search as before
    expect(page).toContain("searching ? searchIds(session, locale, 'purchase', sp.q) : null,")
    expect(page).toContain("searching ? searchIds(session, locale, 'order', sp.q) : null,")
    expect(page).toContain("const searching = (typeof sp.q === 'string' ? sp.q.trim() : '') !== ''")
    expect(page).toContain('await (plainLists ?? listsOf(foundRequests, foundOrders))')
    expect(readFileSync('lib/admin-search-queries.ts', 'utf8')).toContain("const text = typeof raw === 'string' ? raw.trim().slice(0, 80) : ''")
    expect(readFileSync('lib/admin-search-queries.ts', 'utf8')).toContain('if (!text || !searchable(p)) return null')
    expect(page).toContain("if (foundRequests) requestQuery = requestQuery.in('id', searchedIds(foundRequests))")
    expect(page).toContain("if (foundOrders) orderQuery = orderQuery.in('id', searchedIds(foundOrders))")
    expect(page).toContain("sp.list === 'requests' || status || searched ? 'requests'")
    expect(page).toContain('{searched && <input type="hidden" name="q" value={searched.text} />}')
    expect(page).toContain("withParam(here, { ...sp, status: undefined, q: undefined }, 'list', null)")
  })
  it('expenses, missions, the team: the same ids; the chip beside their own filters; the rest of the page as it is', () => {
    const exp = readFileSync('app/[locale]/admin/depenses/page.tsx', 'utf8')
    // speed (11/12/2026): a typed search still asks the box's own matching, with the session's rights; no text typed
    // = no search (searchIds gives null then), so the list starts with the session check
    expect(exp).toContain("const searching = typeof sp.q === 'string' && sp.q.trim() !== ''")
    expect(exp).toContain("const foundRead = searching ? searchIds(session, locale, 'expense', sp.q) : Promise.resolve(null)")
    expect(exp).toContain('const listRead = earlyList ?? foundRead.then(listOf)')
    expect(exp).toContain("if (found) query = query.in('id', searchedIds(found))")
    expect(exp).toContain('{found && <input type="hidden" name="q" value={found.text} />}')
    expect(exp).toContain('{found && <SearchChip text={found.text} clear={projectHref} w={adminSearchText(locale)} />}')
    const mis = readFileSync('app/[locale]/admin/missions/page.tsx', 'utf8')
    // speed (Agent 1, 11/12/2026): the same search, only when there is a text (searchIds returns null without one)
    expect(mis).toContain("searching ? searchIds(session, locale, 'mission', sp.q) : null])")
    expect(mis).toContain("const searching = (typeof sp.q === 'string' ? sp.q.trim() : '') !== ''")
    expect(mis).toContain('const missions = found ? listed.filter((x) => found.ids.has(x.id)) : listed')
    // the status chips keep the search; the chip's × drops it only
    expect(mis).toContain('projet: project, q: found?.text, ...over')
    expect(mis).toContain('clear={q({ q: undefined })}')
    const team = readFileSync('app/[locale]/admin/utilisateurs/page.tsx', 'utf8')
    expect(team).toContain("const searched = await searchIds(session, locale, 'staff', sp.q)")
    expect(team).toContain('const users = searched ? team.filter((u) => searched.ids.has(u.id)) : team')
    // a filter form beside the chip stays on one line
    expect(readFileSync('styles/v4/admin-search.css', 'utf8')).toMatch(/\.ak-qline > \.aa-filter \{\s*flex-wrap: nowrap;/)
  })
})

describe('the bin (manager 10/12/2026): the search finds nothing hanging off a binned request or project', () => {
  const reads = readFileSync('lib/admin-search-queries.ts', 'utf8')
  const body = (name: string) => reads.slice(reads.indexOf(`async function ${name}(`), reads.indexOf('\n}\n', reads.indexOf(`async function ${name}(`)))

  it('the projects in the bin are read once per search, and a failed read hides nothing more', () => {
    expect(reads).toContain("sb().from('projects').select('id').not('deleted_at', 'is', null).limit(500)")
    expect(reads).toContain('binned: binRead(),')
    expect(reads).toContain('(read ??= ')
  })

  it('quotes, workers, purchases, orders, missions: not on a binned project; an office expense (no project) stays', () => {
    for (const name of ['quotes', 'workers', 'purchases', 'orders', 'missions']) {
      expect(body(name), name).toMatch(/offBin\([\s\S]*?, await c\.binned\(\)\)/)
    }
    expect(body('expenses')).toContain("await c.binned(), true)")
    expect(reads).toContain("nullable ? query.or(`project_id.is.null,project_id.not.in.${list}`) : query.not('project_id', 'in', list)")
    // a builder is a thenable: the filter is applied, never awaited (an async offBin would run the read)
    expect(reads).toMatch(/^function offBin</m)
  })

  it('offers: not on a binned request (both reads), nor on a quote of a binned project', () => {
    const offers = body('offers')
    expect(offers.match(/\.is\('request\.deleted_at', null\)/g)).toHaveLength(2)
    expect(offers).toContain('version:estimate_versions(estimate:cost_estimates(project_id))')
    expect(offers).toContain('.filter(live)')
    // the client's side has the same rule (agent 2, lib/client-bin.ts)
    expect(readFileSync('lib/client-offer-queries.ts', 'utf8')).toContain('!o.request?.deleted_at && !o.version?.estimate?.project?.deleted_at')
  })
})
