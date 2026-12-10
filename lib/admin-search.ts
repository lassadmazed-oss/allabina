import { normalizeSearch } from '@/lib/catalogue'
import { toAsciiDigits } from '@/lib/format'

/**
 * The admin search (owner 10/12/2026: «a search bar in all the pages in the admin … projects, clients, workers, all
 * kinds of things, a very smart and useful search»). Pure parts here, no database: reading what was typed (a code, a
 * phone, words), the patterns the database matches with, and the order of the results. The reads are in
 * lib/admin-search-queries.ts, the box in components/admin/AdminSearch.tsx.
 *
 * The database has no pg_trgm and no folded columns, so the folding is done in the pattern: each typed letter becomes the
 * class of its spellings (ا = أ إ آ ٱ, ه = ة, ي = ى, e = é è ê ë…) and the tashkeel may sit after any Arabic letter.
 * PostgREST's `imatch` (~*) runs it. The patterns never hold a backslash or a double quote, so they ride safely inside
 * PostgREST's double-quoted values.
 */

/** the groups, in the order they show when no result is better than another */
export const SEARCH_KINDS = [
  'project',
  'client',
  'request',
  'quote',
  'offer',
  'worker',
  'staff',
  'supplier',
  'prospect',
  'purchase',
  'order',
  'invoice',
  'expense',
  'material',
  'mission',
] as const
export type SearchKind = (typeof SEARCH_KINDS)[number]
export const isSearchKind = (v: unknown): v is SearchKind => typeof v === 'string' && (SEARCH_KINDS as readonly string[]).includes(v)

/** the right that opens each group's pages: a group is read only for who holds it (never a leak) */
export const SEARCH_RIGHT: Record<SearchKind, string> = {
  project: 'projects.read',
  client: 'citizens.read',
  request: 'citizens.read',
  quote: 'estimates.read',
  offer: 'citizens.read',
  worker: 'sites.work',
  staff: 'users.manage',
  supplier: 'suppliers.read',
  prospect: 'suppliers.read',
  purchase: 'purchases.read',
  order: 'purchases.read',
  invoice: 'suppliers.read',
  expense: 'budgets.read',
  material: 'catalog.read',
  mission: 'projects.read',
}

/** a code's letters → its group */
export const CODE_KIND: Record<string, SearchKind> = {
  PRJ: 'project',
  CIT: 'client',
  DEM: 'request',
  DEV: 'quote',
  OFT: 'offer',
  FRN: 'supplier',
  PRS: 'prospect',
  DA: 'purchase',
  BC: 'order',
  FAC: 'invoice',
  DEP: 'expense',
  MAT: 'material',
  MS: 'mission',
}

/** fewer letters than this: nothing is searched */
export const SEARCH_MIN = 2
/** what one group shows; one more is read to know there is more */
export const GROUP_SHOW = 5
/** the «recent» list, when the box is empty */
export const RECENT_MAX = 6

export type SearchCode = {
  /** PRJ, FAC…; null = a bare number, any group */
  prefix: string | null
  kind: SearchKind | null
  /** the number without its zeros: «00013» → «13» */
  num: string
  /** FAC-2026-00007 */
  year: string | null
  /** MAT-00012-D12 */
  suffix: string | null
}

export type ParsedQuery = {
  /** folded: no tashkeel, ا for أ, ه for ة, ي for ى, no accents, lower case, Latin digits */
  text: string
  /** the folded words, at most 4 */
  words: string[]
  code: SearchCode | null
  /** the phone digits (4 or more), +216 / 00216 taken off */
  digits: string | null
  /** only a phone or a number was typed: no word search */
  numeric: boolean
}

/** folded text: the same rule for what is typed and for what is shown first */
export const fold = (s: string | null | undefined): string => normalizeSearch(toAsciiDigits(s ?? ''))

const CODE_RE = /^([a-z]{2,3})[\s-]*(?:(20\d{2})[\s-]+)?0*(\d{1,6})(?:-([a-z0-9]{1,8}))?$/i

export function parseQuery(raw: string): ParsedQuery {
  const text = fold(raw).replace(/["\\,()]/g, ' ').replace(/\s+/g, ' ').trim()
  const compact = text.replace(/[\s.()-]/g, '')
  const numeric = /^\+?\d+$/.test(compact)

  let digits: string | null = null
  if (numeric) {
    let d = compact.replace(/^\+/, '')
    if (d.startsWith('00216')) d = d.slice(5)
    else if (d.startsWith('216') && d.length === 11) d = d.slice(3)
    if (d.length >= 4) digits = d
  }

  let code: SearchCode | null = null
  const m = text.match(CODE_RE)
  if (m && CODE_KIND[m[1].toUpperCase()]) {
    const prefix = m[1].toUpperCase()
    code = { prefix, kind: CODE_KIND[prefix], num: String(Number(m[3])), year: m[2] ?? null, suffix: m[4] ? m[4].toUpperCase() : null }
  } else if (numeric && /^#?\d{1,6}$/.test(compact)) {
    code = { prefix: null, kind: null, num: String(Number(compact)), year: null, suffix: null }
  }

  const all = numeric || code?.prefix ? [] : text.split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w))
  // «احمد ب»: a lone letter beside a real word finds everything — it waits for the next letter
  const words = (all.some((w) => [...w].length > 1) ? all.filter((w) => [...w].length > 1) : all).slice(0, 4)
  return { text, words, code, digits, numeric }
}

/** enough typed to search */
export const searchable = (p: ParsedQuery): boolean => p.code !== null || p.digits !== null || p.text.replace(/\s/g, '').length >= SEARCH_MIN

const TASHKEEL = '[\u064B-\u0652\u0670\u0640]*'
// folding takes the hamza off its seat (NFD: ؤ → و, ئ → ي): each seat finds its hamza back
const LETTER: Record<string, string> = {
  ا: '[اأإآٱ]',
  ه: '[هة]',
  ي: '[يىئ]',
  و: '[وؤ]',
  a: '[aàâäáÀÂÄÁ]',
  c: '[cçÇ]',
  e: '[eéèêëÉÈÊË]',
  i: '[iîïíÎÏ]',
  o: '[oôöóÔÖ]',
  u: '[uùûüúÙÛÜ]',
  y: '[yÿ]',
}

/** a folded word → the pattern that finds it in any spelling */
export function wordPattern(word: string): string {
  let out = ''
  for (const ch of word) {
    if (LETTER[ch]) out += LETTER[ch]
    else if (/[\p{L}\p{N}]/u.test(ch)) out += ch
    else if (ch === '.') out += '[.]'
    else if (ch === '-' || ch === '@' || ch === '_' || ch === "'") out += ch
    else continue
    if (/[\u0621-\u064A]/.test(ch)) out += TASHKEEL
  }
  return out
}

/** «20123» → 2·0·1·2·3 with anything but a digit between: «20 123 456», «+216 20123456» */
export const digitsPattern = (digits: string): string => [...digits].join('[^0-9]*')

/** the code as the database writes it, with any number of zeros */
export function refPattern(code: SearchCode): string {
  const num = `0*${code.num}`
  if (!code.prefix) return `^[A-Z]+-([0-9][0-9][0-9][0-9]-)?${num}(-[A-Z0-9]+)?$`
  if (code.prefix === 'FAC') return `^FAC-${code.year ?? '[0-9][0-9][0-9][0-9]'}-${num}$`
  if (code.suffix) return `^${code.prefix}-${num}-${code.suffix}$`
  // MAT-00012 also brings its sizes (MAT-00012-D12…), after itself
  return `^${code.prefix}-${num}(-[A-Z0-9]+)?$`
}

/** one PostgREST or() over columns: `name.imatch."…",ref.imatch."…"` */
export const anyColumn = (columns: readonly string[], pattern: string): string => columns.map((c) => `${c}.imatch."${pattern}"`).join(',')

/** «PRJ-0001» → «PRJ-1», «FAC-2026-00007» → «FAC-2026-7», «MAT-00012-D12» → «MAT-12-D12» */
export function codeKey(ref: string): string {
  const parts = ref.toUpperCase().split('-')
  const year = parts[0] === 'FAC' ? 1 : -1
  return parts.map((part, i) => (i > 0 && i !== year && /^\d+$/.test(part) ? String(Number(part)) : part)).join('-')
}

/** the number of a code (its last run of digits, the size taken off) */
const codeNumber = (ref: string): string | null => ref.toUpperCase().match(/-0*(\d+)(?:-[A-Z0-9]*[A-Z][A-Z0-9]*)?$/)?.[1] ?? null

export type Scored = { code?: string | null; title: string; phone?: string | null }

/**
 * How good a result is: the exact code first, then the phone, then the name as typed, from its start, word by word, and
 * anything found elsewhere (a city, a client's name) last.
 */
export function scoreHit(p: ParsedQuery, hit: Scored): number {
  if (p.code && hit.code) {
    const ref = hit.code.toUpperCase()
    if (p.code.prefix) {
      const typed = codeKey([p.code.prefix, p.code.year, p.code.num, p.code.suffix].filter(Boolean).join('-'))
      // «fac 7» is FAC-2026-00007 whatever its year
      const key = p.code.prefix === 'FAC' && !p.code.year ? codeKey(ref).replace(/^FAC-\d{4}-/, 'FAC-') : codeKey(ref)
      if (key === typed) return 1000
      if (key.startsWith(`${typed}-`)) return 950
    } else if (codeNumber(ref) === p.code.num) return 900
  }
  if (p.digits && hit.phone) {
    const phone = toAsciiDigits(hit.phone).replace(/\D/g, '').replace(/^(00216|216)(?=\d{8}$)/, '')
    if (phone === p.digits) return 800
    if (phone.includes(p.digits)) return 700
  }
  const title = fold(hit.title)
  if (p.text && title === p.text) return 600
  if (p.text && title.startsWith(p.text)) return 500
  if (p.words.length > 0) {
    const starts = title.split(/[\s\-/()«»"'.,·]+/)
    if (p.words.every((w) => starts.some((s) => s.startsWith(w)))) return 400
    if (p.words.every((w) => title.includes(w))) return 300
  }
  return 100
}

/** «شوف الكلّ»: the list page with the search already in it, where the list reads `?q=`; null where it does not */
export function seeAllHref(kind: SearchKind, base: string, q: string): string | null {
  const page: Partial<Record<SearchKind, string>> = {
    project: 'projets',
    client: 'citoyens',
    quote: 'devis',
    supplier: 'fournisseurs',
    prospect: 'fournisseurs',
    invoice: 'factures',
    material: 'materiaux',
    // the lists that read ?q= through searchIds (manager 10/12/2026): the box's own matching
    request: 'demandes',
    purchase: 'achats?list=requests',
    order: 'achats?list=orders',
    expense: 'depenses',
    mission: 'missions',
    staff: 'utilisateurs',
  }
  // workers (on each site's page) and the clients' offers (on their request) have no list: «زيد» in the box
  const to = page[kind]
  return to ? `${base}/${to}${to.includes('?') ? '&' : '?'}q=${encodeURIComponent(q.trim())}` : null
}

export type RecentItem = { kind: SearchKind; href: string; title: string; code: string | null; sub: string }

/** the item just opened goes first; the same page once; six at most */
export function pushRecent(list: readonly RecentItem[], item: RecentItem): RecentItem[] {
  return [item, ...list.filter((r) => r.href !== item.href)].slice(0, RECENT_MAX)
}

/** what sessionStorage gave back, kept only if it is a list of items (an old or broken value is dropped) */
export function readRecent(raw: string | null): RecentItem[] {
  try {
    const value: unknown = JSON.parse(raw ?? '[]')
    if (!Array.isArray(value)) return []
    return value
      .filter((r): r is RecentItem => !!r && typeof r === 'object' && isSearchKind((r as RecentItem).kind) && typeof (r as RecentItem).href === 'string' && (r as RecentItem).href.startsWith('/') && typeof (r as RecentItem).title === 'string')
      .slice(0, RECENT_MAX)
  } catch {
    return []
  }
}
