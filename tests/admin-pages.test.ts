import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import { dictText, foldPages, foldWords, homeOf, inAdmin, matchPages, oneEditAway, PAGE_INDEX, pageOfPath, pathOf, pushVisit, readVisits, visiblePages, type PageEntry } from '@/lib/admin-pages'
import { getDict } from '@/lib/i18n'

/**
 * Admin page search (owner 10/12/2026: «search for pages, the whole admin»). lib/admin-pages.ts is the index; these tests
 * keep it whole (a new admin page without an entry fails here), safe (an entry never shows to an account the page would
 * refuse) and smart (Arabic and French folding, a slip, any order, the dialect).
 */

const ROOT = join('app', '[locale]', 'admin')
const read = (p: string) => readFileSync(p, 'utf8')

/** every admin page: its path ('' = the admin home) and its source */
function adminPages(): { path: string; src: string }[] {
  const out: { path: string; src: string }[] = []
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name)
      if (e.isDirectory()) walk(p)
      else if (e.name === 'page.tsx') out.push({ path: p.split(sep).join('/').slice(ROOT.length).replace(/\/page\.tsx$/, ''), src: read(p) })
    }
  }
  walk(ROOT)
  return out
}
const PAGES = adminPages()
const STATIC = PAGES.filter((p) => !p.path.includes('['))
const DYNAMIC = PAGES.filter((p) => p.path.includes('['))
// requirePartnerMoney / requirePartnersOffice (lib/partner-office-guard.ts, 11/12/2026) ask «يشوف الشركاء» first, then the money or the office
const guardOf = (src: string): string | undefined =>
  /requirePartner(?:Money|sOffice)\(\s*locale\s*\)/.test(src) ? 'suppliers.read' : src.match(/requireStaff\(\s*locale\s*(?:,\s*'([a-z._]+)')?/)?.[1]
const pageEntries = PAGE_INDEX.filter((e) => !e.sheet && e.path === pathOf(e))

/** detail pages whose list lives elsewhere (their first plain folder is not a page) */
const DETAIL_HOME: Record<string, string> = { '/commandes': '/achats', '/metres': '/devis', '/packs/factures': '/packs', '/corbeille/projet': '/corbeille', '/prospection/agent': '/prospection' }

describe('every admin page is in the search', () => {
  it('found 100+ admin pages (the walk works)', () => {
    expect(PAGES.length).toBeGreaterThan(100)
    expect(STATIC.length).toBeGreaterThan(50)
  })

  it('each page without an id in its path has its own entry', () => {
    const indexed = new Set(pageEntries.map((e) => e.path))
    const missing = STATIC.map((p) => p.path).filter((p) => !indexed.has(p))
    expect(missing, 'add these pages to PAGE_INDEX in lib/admin-pages.ts').toEqual([])
  })

  it('each page with an id is reached from an indexed list page', () => {
    const indexed = new Set(pageEntries.map((e) => e.path))
    const orphans = DYNAMIC.map((p) => p.path.slice(0, p.path.indexOf('/[')))
      .map((list) => DETAIL_HOME[list] ?? list)
      .filter((list) => !indexed.has(list))
    expect([...new Set(orphans)]).toEqual([])
  })

  it('no entry points to a page that does not exist, nor twice to the same thing', () => {
    const real = new Set(STATIC.map((p) => p.path))
    expect(PAGE_INDEX.map(pathOf).filter((p) => !real.has(p))).toEqual([])
    const keys = PAGE_INDEX.map((e) => `${e.path}|${e.sheet ?? ''}`)
    expect(keys.length).toBe(new Set(keys).size)
  })

  /** a page and the components it imports straight away (a sheet often lives in the page's board) */
  const withParts = (src: string) =>
    [src, ...[...src.matchAll(/from '@\/(components\/[^']+)'/g)].map((m) => [`${m[1]}.tsx`, `${m[1]}.ts`, `${m[1]}/index.ts`].find((f) => existsSync(f)))]
      .map((f) => (f === src ? src : f ? read(f) : ''))
      .join('\n')

  it('an action opens a sheet or reaches a section its page really has', () => {
    for (const e of PAGE_INDEX) {
      const src = withParts(STATIC.find((p) => p.path === pathOf(e))?.src ?? '')
      if (e.sheet) expect(src, `${e.path}: sheet ${e.sheet}`).toMatch(new RegExp(`['"]${e.sheet}['"]`))
      const anchor = e.path.split('#')[1]
      if (anchor) expect(src, `${e.path}: #${anchor}`).toMatch(new RegExp(`id="${anchor}"|id=\\{?['"\`]${anchor}`))
    }
  })

  it('every entry has words in Arabic letters and in Latin letters', () => {
    for (const e of PAGE_INDEX) {
      expect(e.keys, e.path).toMatch(/[\u0600-\u06FF]/)
      expect(e.keys, e.path).toMatch(/[a-z]/)
    }
  })

  it('every title from the dictionaries reads in Arabic and in French', () => {
    for (const e of PAGE_INDEX) {
      if (typeof e.title !== 'string') continue
      expect(dictText(getDict('ar'), e.title), `${e.path} ar ${e.title}`).not.toBe('')
      expect(dictText(getDict('fr'), e.title), `${e.path} fr ${e.title}`).not.toBe('')
    }
  })
})

describe('rights: only what the account may open', () => {
  it("each entry asks for exactly the right its page asks for (the page's requireStaff)", () => {
    for (const e of PAGE_INDEX) {
      const src = STATIC.find((p) => p.path === pathOf(e))?.src ?? ''
      expect(e.right, `${e.path}${e.sheet ? ` (${e.sheet})` : ''}`).toBe(guardOf(src))
    }
  })

  it('each entry hangs on a page the sidebar can show (lib/admin-nav.ts), or is a page every staff member opens', () => {
    const nav = read(join('lib', 'admin-nav.ts'))
    const sidebar = new Set(['', ...[...nav.matchAll(/`\$\{base\}(\/[a-z/-]+)`/g)].map((m) => m[1])])
    for (const e of PAGE_INDEX) {
      if (e.free) continue
      expect(sidebar.has(homeOf(e)), `${e.path} hangs on ${homeOf(e)}`).toBe(true)
    }
  })

  const base = '/fr/admin'
  const side = new Map([
    [`${base}/factures`, { title: 'Factures', sub: 'Partenaires', ai: 'handshake' }],
    [`${base}/packs`, { title: 'Packs et prix', sub: 'Partenaires', ai: 'handshake' }],
    [`${base}/projets`, { title: 'Projets', sub: 'Dossiers', ai: 'addressbook' }],
    [`${base}/compte`, { title: 'Mon compte', sub: 'Réglages', ai: 'key' }],
  ])
  const text = (t: NonNullable<PageEntry['title']>) => (typeof t === 'string' ? dictText(getDict('fr'), t) : t.fr)
  const visible = (rights: string[], past = true) => visiblePages(PAGE_INDEX, base, side, (r) => past && rights.includes(r), past, text)

  it('a page shows when its sidebar page shows and the right is held; never otherwise', () => {
    const hrefs = visible(['suppliers.read', 'projects.read']).map((p) => p.href)
    expect(hrefs).toContain(`${base}/factures`)
    expect(hrefs).toContain(`${base}/factures#invoice-export`)
    expect(hrefs).toContain(`${base}/packs?p=settings#pack-panel`)
    expect(hrefs).toContain(`${base}/notifications`)
    // not in this account's sidebar: never, whatever the right
    expect(hrefs).not.toContain(`${base}/sms`)
    expect(hrefs.some((h) => h.startsWith(`${base}/utilisateurs`))).toBe(false)
  })

  it('a sub-page asking for more than its list page stays hidden without that right', () => {
    expect(visible(['projects.read']).map((p) => p.href)).not.toContain(`${base}/projets/nouveau`)
    expect(visible(['projects.read', 'projects.file']).map((p) => p.href)).toContain(`${base}/projets/nouveau`)
  })

  it('an action whose button asks for more than its page: hidden without that right too', () => {
    const p = [`${base}/fournisseurs`, { title: 'Partenaires', sub: 'Partenaires', ai: 'handshake' }] as const
    const withBoard = (rights: string[]) => visiblePages(PAGE_INDEX, base, new Map([...side, p]), (r) => rights.includes(r), true, text)
    expect(withBoard(['suppliers.read']).some((x) => x.sheet === 'new-company')).toBe(false)
    expect(withBoard(['suppliers.read', 'suppliers.followup']).some((x) => x.sheet === 'new-company')).toBe(true)
    // pinned to the button: the board shows «add a company» on suppliers.followup only
    expect(read(join('components', 'admin', 'areas', 'partners', 'PartnersBoard.tsx'))).toContain("const canManage = session.permissions.has('suppliers.followup')")
  })

  it('the sidebar shows a page but the account lacks its right: hidden', () => {
    expect(visible(['projects.read']).map((p) => p.href)).not.toContain(`${base}/factures`)
  })

  it('a temporary password: only its account page', () => {
    expect(visible(['suppliers.read'], false).map((p) => p.href)).toEqual([`${base}/compte`])
  })

  it('a sidebar page takes the sidebar label and tile; an action, the page it lives in', () => {
    const list = visible(['suppliers.read'])
    expect(list.find((p) => p.href === `${base}/factures`)).toMatchObject({ title: 'Factures', sub: 'Partenaires', ai: 'handshake' })
    expect(list.find((p) => p.href === `${base}/factures#invoice-export`)).toMatchObject({ title: 'Exporter les factures', sub: 'Factures' })
  })
})

describe('the matching: Arabic, French, the dialect, a slip', () => {
  it('folds Arabic spellings, tashkeel, tatweel, Arabic digits, accents and «ال»', () => {
    expect(foldWords('الفَواتِير')).toEqual(['فواتير'])
    expect(foldWords('إعدادات أداء آخر')).toEqual(['اعدادات', 'اداء', 'اخر'])
    expect(foldWords('فاتورة')).toEqual(['فاتوره'])
    expect(foldWords('مستشفى')).toEqual(['مستشفي'])
    expect(foldWords('الـــفواتير')).toEqual(['فواتير'])
    expect(foldWords('PRJ-٠٠٧')).toEqual(['prj', '007'])
    expect(foldWords('Dépenses, Réglages')).toEqual(['depenses', 'reglages'])
    expect(foldWords('main-d’œuvre')).toEqual(['main', 'd', 'oeuvre'])
    expect(foldWords('مسؤول مسئول')).toEqual(['مسوول', 'مسيول'])
  })

  it('one letter off, at most', () => {
    expect(oneEditAway('factures', 'facture')).toBe(true)
    expect(oneEditAway('fatcure', 'facture')).toBe(true)
    expect(oneEditAway('factore', 'facture')).toBe(true)
    expect(oneEditAway('fourniseur', 'fournisseur')).toBe(true)
    expect(oneEditAway('fatura', 'facture')).toBe(false)
  })

  // every page and action, as an account holding every right would see them; a sidebar page is named by its first
  // words (the sidebar label, in the real box)
  const everything = new Map(
    PAGE_INDEX.filter((e) => !e.under && !e.sheet && e.path === pathOf(e)).map((e) => [`/ar/admin${e.path}`, { title: e.keys.split(' ').slice(0, 2).join(' '), sub: '', ai: 'key' }]),
  )
  const named = visiblePages(PAGE_INDEX, '/ar/admin', everything, () => true, true, (t) => (typeof t === 'string' ? dictText(getDict('ar'), t) : t.ar))
  const folded = foldPages(named)
  const top = (q: string) => matchPages(folded, q).map((p) => p.href.replace('/ar/admin', ''))

  it('«factures», «فواتير», «fatura» (the dialect in Latin) and «factur» (cut short) find the invoices', () => {
    expect(top('factures')[0]).toBe('/factures')
    expect(top('فواتير')[0]).toBe('/factures')
    expect(top('الفاتورة')[0]).toBe('/factures')
    expect(top('fatura')[0]).toBe('/factures')
    expect(top('factur')[0]).toBe('/factures')
  })

  it('«sms» finds the SMS page, «إعدادات sms» its settings, in any order', () => {
    expect(top('sms')[0]).toBe('/sms')
    // the page first, then its own actions
    expect(matchPages(folded, 'sms')[0].sheet).toBeUndefined()
    expect(matchPages(folded, 'factures')[0].href).toBe('/ar/admin/factures')
    expect(top('اعدادات sms')[0]).toBe('/sms')
    expect(named.find((p) => p.href === '/ar/admin/sms' && p.sheet === 'sms-settings')).toBeTruthy()
    const settings = matchPages(folded, 'sms إعدادات').find((p) => p.sheet === 'sms-settings')
    expect(settings).toBeTruthy()
  })

  it('the dialect: «فلوس», «خلاص», «5las», «زيد شريك»', () => {
    expect(top('فلوس')).toContain('/finances')
    expect(top('خلاص')).toContain('/kashf')
    expect(top('5las')).toContain('/kashf')
    expect(top('زيد شريك')[0]).toBe('/fournisseurs')
    expect(matchPages(folded, 'زيد شريك')[0].sheet).toBe('new-company')
    expect(matchPages(folded, 'ajouter partenaire')[0].sheet).toBe('new-company')
  })

  it('a slip in a long word still finds it: «fourniseur», «depnses», «فاتوره»', () => {
    expect(top('fourniseur')[0]).toBe('/fournisseurs')
    expect(top('depnses')).toContain('/depenses')
    expect(top('فاتوره')[0]).toBe('/factures')
  })

  it('every typed word must meet the page; nothing for nonsense; at most 5', () => {
    expect(top('factures zzzz')).toEqual([])
    expect(top('qwxz')).toEqual([])
    expect(top('a')).toEqual([])
    expect(top('e').length).toBe(0)
    expect(top('ل').length).toBe(0)
    expect(matchPages(folded, 'زيد').length).toBeLessThanOrEqual(5)
  })
})

describe('the last pages visited', () => {
  const pages = [
    { href: '/ar/admin/projets', title: 'المشاريع', sub: '', ai: 'x', keys: '' },
    { href: '/ar/admin/projets/nouveau', title: 'مشروع جديد', sub: '', ai: 'x', keys: '' },
    { href: '/ar/admin/sms', title: 'SMS', sub: '', ai: 'x', keys: '' },
    { href: '/ar/admin/sms', title: 'إعدادات', sub: '', ai: 'x', sheet: 'sms-settings', keys: '' },
  ]
  it('a pathname → its page (a file → its list), never an action', () => {
    expect(pageOfPath(pages, '/ar/admin/projets/123')?.href).toBe('/ar/admin/projets')
    expect(pageOfPath(pages, '/ar/admin/projets/nouveau')?.href).toBe('/ar/admin/projets/nouveau')
    expect(pageOfPath(pages, '/ar/admin/sms')?.sheet).toBeUndefined()
    expect(pageOfPath(pages, '/ar/admin/autre')).toBeNull()
  })
  it('newest first, no twice, 5 at most, anything odd stored reads as none', () => {
    let s: string | null = null
    for (const h of ['a', 'b', 'c', 'a', 'd', 'e', 'f']) s = JSON.stringify(pushVisit(s, h))
    expect(readVisits(s)).toEqual(['f', 'e', 'd', 'a', 'c'])
    expect(readVisits('{"x":1}')).toEqual([])
    // the same page in the other language is the same visit
    expect(pushVisit(JSON.stringify(['/ar/admin/sms', '/ar/admin/factures']), '/fr/admin/factures')).toEqual(['/fr/admin/factures', '/ar/admin/sms'])
    expect(inAdmin('/fr/admin')).toBe('')
    expect(inAdmin('/ar/admin/packs')).toBe('/packs')
    expect(readVisits('not json')).toEqual([])
    expect(readVisits(null)).toEqual([])
  })
})

describe('the box', () => {
  const box = read(join('components', 'admin', 'AdminSearch.tsx'))
  const shell = read(join('components', 'admin', 'AdminShell.tsx'))
  it('the shell hands the pages to both boxes, from the menu the sidebar renders', () => {
    expect(shell).toContain('const pages = searchPagesFor(menu, locale)')
    expect(shell.match(/<AdminSearch [^>]*pages=\{pages\}/g)?.length).toBe(2)
  })
  it('pages are matched in the box with no network, first; the empty box shows the pages visited', () => {
    expect(box).toContain('matchPages(folded, q, 5)')
    expect(box).toContain('loadVisits(who)')
    expect(box).toContain('saveVisit(who, page.href)')
    // the device keeps page addresses only: the store holds what pageOfPath gives, an admin path
    expect(read(join('lib', 'admin-pages.ts'))).toContain('JSON.stringify(pushVisit(localStorage.getItem(visitKey(who)), href))')
    expect(box).toContain('data-kind="pages"')
    expect(box).not.toMatch(/adminSearchAction\([^)]*pages/)
  })
})
