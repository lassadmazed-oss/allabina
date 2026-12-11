import { CLIENT_OFFER_TONE, ESTIMATE_TONE, HOUSING_TONE, ORDER_TONE, PROJECT_TONE, REQUEST_TONE } from '@/lib/status-tones'
import type { Tone as KitTone } from '@/components/admin/kit/Bits'
import {
  GROUP_SHOW,
  SEARCH_KINDS,
  SEARCH_RIGHT,
  anyColumn,
  digitsPattern,
  fold,
  parseQuery,
  refPattern,
  scoreHit,
  searchable,
  seeAllHref,
  wordPattern,
  type ParsedQuery,
  type SearchKind,
} from '@/lib/admin-search'
import type { Session } from '@/lib/auth'
import { displayPhone } from '@/lib/citizens'
import { formatDate, formatMoney, ltr } from '@/lib/format'
import { getDict, nameOf, type Dict, type Locale } from '@/lib/i18n'
import { adminSearchText, type AdminSearchText } from '@/lib/i18n/v4/admin-search'
import { MISSION_TONE } from '@/lib/missions'
import { seesPartnerMoney } from '@/lib/partner-office'
import { isTrade } from '@/lib/partners'
import { STAGE_TONE, isProspectExtraTrade } from '@/lib/prospects'
import { sb } from '@/lib/supabase'

/**
 * The admin search's reads (owner 10/12/2026). One call: the groups this account may read start together, each one
 * limited read (two where a client's or a partner's name leads to their requests, offers or invoices), on the columns
 * the lists already filter on. Matching rules and order: lib/admin-search.ts.
 */

export type SearchPill = { label: string; tone: KitTone }
export type SearchHit = { kind: SearchKind; id: string; href: string; code: string | null; title: string; sub: string; pill: SearchPill | null; score: number }
export type SearchGroup = { kind: SearchKind; label: string; hits: SearchHit[]; more: boolean; seeAll: string | null }
export type SearchResult = { q: string; groups: SearchGroup[]; ms: number }

/** each group reads this many, ranks them, shows GROUP_SHOW; «زيد» (more) reads up to EXPAND */
const READ = 20
const EXPAND = 30
/** the client or partner names that lead to their requests, offers, invoices */
const LINKED = 50

/** the shared states' colours (components/ui tones) in the admin kit's words */
const KIT: Record<string, KitTone> = { gray: 'dim', gold: 'gold', green: 'ok', red: 'bad', blue: 'info', amber: 'warn' }
const MATERIAL_TONE: Record<string, KitTone> = { pending: 'warn', validated: 'ok', refused: 'bad', archived: 'dim' }
const SUPPLIER_TONE: Record<string, KitTone> = { pending: 'gold', active: 'ok', suspended: 'bad', rejected: 'dim' }
const INVOICE_TONE: Record<string, KitTone> = { issued: 'warn', paid: 'ok', cancelled: 'bad' }

type Ctx = {
  p: ParsedQuery
  locale: Locale
  t: Dict
  s: AdminSearchText
  a: string
  limit: number
  session: Session
  gov: (code: string | null) => string
  govCodes: (word: string) => string[]
  /** the projects in the bin, read once per search and only if a group asks */
  binned: () => Promise<string[]>
}

type Spec = { kind: SearchKind; cols: string[]; phone?: string[]; gov?: string; ref?: string | null }

/**
 * The or() groups of one read, ANDed: a code → its ref (in its own group only); a number → the refs and the phones;
 * words → each word in one of the columns, a phone column or a governorate. null = this group has nothing to look for.
 */
function filters(c: Ctx, spec: Spec): string[] | null {
  const { p } = c
  const ref = spec.ref === undefined ? 'ref' : spec.ref
  if (p.code?.prefix) return p.code.kind === spec.kind && ref ? [anyColumn([ref], refPattern(p.code))] : null
  if (p.numeric) {
    const ors: string[] = []
    if (p.code && ref) ors.push(anyColumn([ref], refPattern(p.code)))
    if (p.digits && spec.phone) ors.push(anyColumn(spec.phone, digitsPattern(p.digits)))
    return ors.length ? [ors.join(',')] : null
  }
  if (p.words.length === 0) return null
  return p.words.map((word) => {
    const ors = [anyColumn(spec.cols, wordPattern(word))]
    if (spec.phone && /^\d{3,}$/.test(word)) ors.push(anyColumn(spec.phone, digitsPattern(word)))
    const codes = spec.gov ? c.govCodes(word) : []
    if (codes.length) ors.push(`${spec.gov}.in.(${codes.join(',')})`)
    return ors.join(',')
  })
}

/** apply the or() groups to a read (each .or() is ANDed with the others) */
function where<Q extends { or: (f: string) => Q }>(query: Q, groups: readonly string[]): Q {
  return groups.reduce((q, g) => q.or(g), query)
}

/**
 * The bin (manager 10/12/2026, the same rule as the client's side, lib/client-bin.ts): what hangs off a binned project —
 * its quotes, purchases, orders, expenses, missions, workers — is not found by the search. A binned request is already
 * out of its own group; its offers leave with it (offers()). `nullable`: an expense with no project (the office's) stays.
 */
function offBin<Q extends { or: (f: string) => Q; not(column: string, operator: string, value: unknown): Q }>(query: Q, ids: readonly string[], nullable = false): Q {
  if (!ids.length) return query
  const list = `(${ids.join(',')})`
  return nullable ? query.or(`project_id.is.null,project_id.not.in.${list}`) : query.not('project_id', 'in', list)
}

/** the projects in the bin; a failed read hides nothing more than before */
function binRead(): () => Promise<string[]> {
  let read: Promise<string[]> | null = null
  return () =>
    (read ??= Promise.resolve(sb().from('projects').select('id').not('deleted_at', 'is', null).limit(500)).then(
      ({ data }) => (data ?? []).map((r) => String(r.id)),
      () => [],
    ))
}

const dot = (...parts: (string | null | undefined | false)[]): string => parts.filter((x): x is string => !!x && !!x.trim()).join(' · ')
const money = (c: Ctx, n: number | null | undefined): string | null => (n === null || n === undefined ? null : formatMoney(Number(n), c.locale))
const phone = (v: string | null | undefined): string | null => (v ? ltr(displayPhone(v.replace(/\s/g, ''))) : null)
const label = (map: unknown, key: string): string => ((map ?? {}) as Record<string, string>)[key] ?? key
const pill = (tones: Record<string, string>, labels: unknown, status: string | null | undefined): SearchPill | null =>
  status ? { label: label(labels, status), tone: KIT[tones[status]] ?? (tones[status] as KitTone) ?? 'dim' } : null

function hit(c: Ctx, kind: SearchKind, h: Omit<SearchHit, 'kind' | 'score' | 'href'> & { path: string; phone?: string | null }): SearchHit {
  const { path, phone: tel, ...rest } = h
  return { ...rest, kind, href: `${c.a}${path}`, score: scoreHit(c.p, { code: h.code, title: h.title, phone: tel }) }
}

/** one: the first of two reads to answer, the other's rows after, each id once */
function merge<T extends { id: string }>(...lists: (T[] | null | undefined)[]): T[] {
  const seen = new Set<string>()
  return lists.flatMap((l) => l ?? []).filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)))
}

/* ───────────────────────── the groups ───────────────────────── */

type Row = Record<string, unknown> & { id: string }
const rows = (data: unknown): Row[] => (data ?? []) as Row[]
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)
const num = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v))
const one = (v: unknown): Row | null => (Array.isArray(v) ? ((v[0] as Row) ?? null) : ((v as Row) ?? null))

async function projects(c: Ctx): Promise<SearchHit[]> {
  const f = filters(c, { kind: 'project', cols: ['name', 'ref', 'client_name', 'address', 'contract_ref'], phone: ['client_phone'], gov: 'governorate_code' })
  if (!f) return []
  const { data } = await where(sb().from('projects').select('id, ref, name, client_name, client_phone, governorate_code, status').is('deleted_at', null), f)
    .order('updated_at', { ascending: false })
    .limit(c.limit)
  return rows(data).map((r) =>
    hit(c, 'project', {
      id: r.id,
      path: `/projets/${r.id}`,
      code: str(r.ref),
      title: str(r.name) ?? str(r.ref) ?? '',
      sub: dot(str(r.client_name), c.gov(str(r.governorate_code))),
      pill: pill(PROJECT_TONE, c.t.projects.status, str(r.status)),
      phone: str(r.client_phone),
    }),
  )
}

type Citizen = Row & { ref: string; full_name: string; phone: string | null; email: string | null; governorate_code: string | null }
function citizensRead(c: Ctx): Promise<Citizen[]> | null {
  const f = filters(c, { kind: 'client', cols: ['full_name', 'ref', 'email', 'address'], phone: ['phone'], gov: 'governorate_code' })
  if (!f) return null
  return Promise.resolve(
    where(sb().from('citizens').select('id, ref, full_name, phone, email, governorate_code').is('deleted_at', null), f)
      .order('created_at', { ascending: false })
      .limit(LINKED),
  ).then(({ data }) => (data ?? []) as Citizen[])
}

async function clients(c: Ctx, found: Promise<Citizen[]> | null): Promise<SearchHit[]> {
  return ((await found) ?? []).map((r) =>
    hit(c, 'client', { id: r.id, path: `/citoyens/${r.id}`, code: r.ref, title: r.full_name, sub: dot(phone(r.phone), c.gov(r.governorate_code), r.email), pill: null, phone: r.phone }),
  )
}

/** a client's name or phone leads to the client's requests (and offers): only when it is not a code of another group */
const viaClient = (c: Ctx) => !c.p.code?.prefix

async function requests(c: Ctx, found: Promise<Citizen[]> | null): Promise<SearchHit[]> {
  const f = filters(c, { kind: 'request', cols: ['ref', 'city'], gov: 'governorate_code' })
  const select = 'id, ref, city, governorate_code, status, budget_amount, citizen:citizens!housing_requests_citizen_id_fkey(full_name, phone)'
  const own = f ? where(sb().from('housing_requests').select(select).is('deleted_at', null), f).order('created_at', { ascending: false }).limit(c.limit) : null
  const ids = viaClient(c) ? ((await found) ?? []).map((r) => r.id) : []
  const theirs = ids.length ? sb().from('housing_requests').select(select).is('deleted_at', null).in('citizen_id', ids).order('created_at', { ascending: false }).limit(c.limit) : null
  const [a, b] = await Promise.all([own, theirs])
  return merge(rows(a?.data), rows(b?.data)).map((r) => {
    const who = one(r.citizen)
    return hit(c, 'request', {
      id: r.id,
      path: `/demandes/${r.id}`,
      code: str(r.ref),
      title: str(who?.full_name) ?? str(r.ref) ?? '',
      sub: dot(str(r.city) ?? c.gov(str(r.governorate_code)), money(c, num(r.budget_amount))),
      pill: pill(HOUSING_TONE, c.t.requests.status, str(r.status)),
      phone: str(who?.phone),
    })
  })
}

async function offers(c: Ctx, found: Promise<Citizen[]> | null): Promise<SearchHit[]> {
  const f = filters(c, { kind: 'offer', cols: ['ref'] })
  const select =
    'id, ref, status, amount_ht, request_id, request:housing_requests!client_offers_request_id_fkey!inner(ref, citizen_id, citizen:citizens!housing_requests_citizen_id_fkey(full_name, phone)), version:estimate_versions(estimate:cost_estimates(project_id))'
  // the words of a name are not in an offer: only its code here; the name goes through the client
  // the bin: not an offer on a binned request (the inner embed), nor on a quote of a binned project (below)
  const own = f && (c.p.code || c.p.numeric) ? where(sb().from('client_offers').select(select).is('request.deleted_at', null), f).order('sent_at', { ascending: false }).limit(c.limit) : null
  const ids = viaClient(c) ? ((await found) ?? []).map((r) => r.id) : []
  const theirs = ids.length ? sb().from('client_offers').select(select).is('request.deleted_at', null).in('request.citizen_id', ids).order('sent_at', { ascending: false }).limit(c.limit) : null
  const [a, b, binned] = await Promise.all([own, theirs, c.binned()])
  const out = new Set(binned)
  const live = (r: Row) => !out.has(String(one(one(r.version)?.estimate)?.project_id))
  return merge(rows(a?.data), rows(b?.data)).filter(live).map((r) => {
    const req = one(r.request)
    const who = one(req?.citizen)
    return hit(c, 'offer', {
      id: r.id,
      path: `/demandes/${str(r.request_id)}`,
      code: str(r.ref),
      title: str(who?.full_name) ?? str(r.ref) ?? '',
      sub: dot(str(req?.ref) ? ltr(String(req?.ref)) : null, money(c, num(r.amount_ht))),
      pill: pill(CLIENT_OFFER_TONE, c.t.clientOffer.status, str(r.status)),
      phone: str(who?.phone),
    })
  })
}

async function quotes(c: Ctx): Promise<SearchHit[]> {
  const f = filters(c, { kind: 'quote', cols: ['ref', 'title', 'project_name', 'project_ref'] })
  if (!f) return []
  const { data } = await where(offBin(sb().from('estimate_version_overview').select('id, estimate_id, version_no, status, ref, title, project_name, total'), await c.binned()), f)
    .order('version_no', { ascending: false })
    .limit(c.limit * 2)
  // one line per quote: its last version
  const seen = new Set<string>()
  return rows(data)
    .filter((r) => (seen.has(String(r.estimate_id)) ? false : (seen.add(String(r.estimate_id)), true)))
    .slice(0, c.limit)
    .map((r) =>
      hit(c, 'quote', {
        id: r.id,
        path: `/devis/${r.id}`,
        code: str(r.ref),
        title: str(r.title) ?? str(r.project_name) ?? str(r.ref) ?? '',
        sub: dot(str(r.title) ? str(r.project_name) : null, c.s.version.replace('{n}', String(r.version_no)), money(c, num(r.total))),
        pill: pill(ESTIMATE_TONE, c.t.estimates.status, str(r.status)),
      }),
    )
}

async function workers(c: Ctx): Promise<SearchHit[]> {
  const f = filters(c, { kind: 'worker', cols: ['name'], phone: ['phone'], ref: null })
  if (!f) return []
  // a worksite's workers: who enters every site, or the sites whose team holds this account (lib/sites.ts accessOf)
  let sites: string[] | null = null
  if (!c.session.permissions.has('sites.all')) {
    const { data } = await sb().from('project_members').select('project_id').eq('user_id', c.session.userId)
    sites = (data ?? []).map((m) => String(m.project_id))
    if (sites.length === 0) return []
  }
  let query = where(offBin(sb().from('site_workers').select('id, name, phone, day_rate, active, project_id, project:projects!site_workers_project_id_fkey(ref, name)'), await c.binned()), f)
  if (sites) query = query.in('project_id', sites)
  const { data } = await query.order('active', { ascending: false }).order('name').limit(c.limit)
  return rows(data).map((r) => {
    const site = one(r.project)
    const rate = money(c, num(r.day_rate))
    return hit(c, 'worker', {
      id: r.id,
      path: `/chantiers/${str(r.project_id)}`,
      code: null,
      title: str(r.name) ?? '',
      sub: dot(str(site?.name), phone(str(r.phone)), rate ? `${rate} ${c.s.perDay}` : null),
      pill: r.active === false ? { label: c.s.inactive, tone: 'dim' } : null,
      phone: str(r.phone),
    })
  })
}

async function staff(c: Ctx): Promise<SearchHit[]> {
  const f = filters(c, { kind: 'staff', cols: ['full_name', 'email'], phone: ['phone'], ref: null })
  if (!f) return []
  const { data } = await where(sb().from('users').select('id, full_name, email, phone, status').eq('kind', 'staff'), f).order('full_name').limit(c.limit)
  const found = rows(data)
  // «عون تجاري» (Saif 11/12/2026: «نكتب يخرج لنا اسمه شنو عمل وشنو ما عملش»): اسمو يحلّ صفحتو، والحساب زرّ فيها
  const agents = found.length && c.session.permissions.has('suppliers.followup') ? await salesAgents(found.map((r) => r.id)) : new Set<string>()
  return found.map((r) =>
    hit(c, 'staff', {
      id: r.id,
      path: agents.has(r.id) ? `/prospection/agent/${r.id}` : `/utilisateurs/${r.id}`,
      code: null,
      title: str(r.full_name) ?? str(r.email) ?? '',
      sub: dot(str(r.email) ? ltr(String(r.email)) : null, phone(str(r.phone))),
      pill: str(r.status) && r.status !== 'active' ? { label: c.s.suspended, tone: 'bad' } : agents.has(r.id) ? { label: c.s.salesAgent, tone: 'info' } : null,
      phone: str(r.phone),
    }),
  )
}

/** among these team members, who holds the «عون تجاري» role */
async function salesAgents(ids: string[]): Promise<Set<string>> {
  const { data } = await sb().from('user_roles').select('user_id, roles!inner(code)').in('user_id', ids).eq('roles.code', 'agent_commercial').limit(ids.length)
  return new Set(((data ?? []) as { user_id: string }[]).map((r) => r.user_id))
}

const tradeName = (c: Ctx, code: string | null): string | null =>
  !code ? null : isTrade(code) ? c.t.partners.trades[code] : isProspectExtraTrade(code) ? c.t.prospects.extraTrades[code] : code

type Supplier = Row & { ref: string; company_name: string; company_name_fr: string | null; trade: string | null; phone: string | null; governorate_code: string | null; status: string }
function suppliersRead(c: Ctx): Promise<Supplier[]> | null {
  const f = filters(c, { kind: 'supplier', cols: ['company_name', 'company_name_fr', 'ref', 'contact_name', 'email'], phone: ['phone', 'whatsapp'], gov: 'governorate_code' })
  if (!f) return null
  return Promise.resolve(
    where(sb().from('suppliers').select('id, ref, company_name, company_name_fr, trade, phone, governorate_code, status'), f)
      .order('updated_at', { ascending: false })
      .limit(LINKED),
  ).then(({ data }) => (data ?? []) as Supplier[])
}
const companyName = (c: Ctx, r: Record<string, unknown> | null): string =>
  (c.locale === 'fr' ? str(r?.company_name_fr) : null) ?? str(r?.company_name) ?? ''

async function suppliers(c: Ctx, found: Promise<Supplier[]> | null): Promise<SearchHit[]> {
  return ((await found) ?? []).map((r) =>
    hit(c, 'supplier', {
      id: r.id,
      path: `/fournisseurs/${r.id}`,
      code: r.ref,
      title: companyName(c, r),
      sub: dot(tradeName(c, r.trade), c.gov(r.governorate_code), phone(r.phone)),
      pill: r.status ? { label: label(c.t.suppliers.status, r.status), tone: SUPPLIER_TONE[r.status] ?? 'dim' } : null,
      phone: r.phone,
    }),
  )
}

async function prospects(c: Ctx): Promise<SearchHit[]> {
  const f = filters(c, { kind: 'prospect', cols: ['company_name', 'ref', 'contact_name', 'email', 'address'], phone: ['phone'], gov: 'governorate_code' })
  if (!f) return []
  // already a partner: found in its own group, not twice
  const { data } = await where(sb().from('partner_prospects').select('id, ref, company_name, trade, phone, governorate_code, status').is('supplier_id', null), f)
    .order('updated_at', { ascending: false })
    .limit(c.limit)
  return rows(data).map((r) =>
    hit(c, 'prospect', {
      id: r.id,
      path: `/prospection/${str(r.ref)}`,
      code: str(r.ref),
      title: str(r.company_name) ?? str(r.ref) ?? '',
      sub: dot(tradeName(c, str(r.trade)), c.gov(str(r.governorate_code)), phone(str(r.phone))),
      pill: pill(STAGE_TONE, c.t.prospects.statuses, str(r.status)),
      phone: str(r.phone),
    }),
  )
}

async function purchases(c: Ctx): Promise<SearchHit[]> {
  const f = filters(c, { kind: 'purchase', cols: ['ref', 'reason'] })
  if (!f) return []
  const { data } = await where(offBin(sb().from('purchase_requests').select('id, ref, reason, status, estimated_amount, project:projects!purchase_requests_project_id_fkey(name)'), await c.binned()), f)
    .order('created_at', { ascending: false })
    .limit(c.limit)
  return rows(data).map((r) => {
    const site = one(r.project)
    return hit(c, 'purchase', {
      id: r.id,
      path: `/achats/${r.id}`,
      code: str(r.ref),
      title: str(r.reason) ?? str(site?.name) ?? str(r.ref) ?? '',
      sub: dot(str(r.reason) ? str(site?.name) : null, money(c, num(r.estimated_amount))),
      pill: pill(REQUEST_TONE, c.t.purchases.requestStatus, str(r.status)),
    })
  })
}

async function orders(c: Ctx): Promise<SearchHit[]> {
  const f = filters(c, { kind: 'order', cols: ['ref', 'supplier_name', 'project_name', 'project_ref'] })
  if (!f) return []
  const { data } = await where(offBin(sb().from('purchase_order_overview').select('id, ref, status, supplier_name, project_name, total_ttc'), await c.binned()), f)
    .order('created_at', { ascending: false })
    .limit(c.limit)
  return rows(data).map((r) =>
    hit(c, 'order', {
      id: r.id,
      path: `/commandes/${r.id}`,
      code: str(r.ref),
      title: str(r.supplier_name) ?? str(r.ref) ?? '',
      sub: dot(str(r.project_name), money(c, num(r.total_ttc))),
      pill: pill(ORDER_TONE, c.t.purchases.orderStatus, str(r.status)),
    }),
  )
}

async function invoices(c: Ctx, found: Promise<Supplier[]> | null): Promise<SearchHit[]> {
  const f = filters(c, { kind: 'invoice', cols: ['ref', 'pack_name_ar', 'pack_name_fr'] })
  const select = 'id, ref, status, amount_ttc, issued_on, pack_name_ar, pack_name_fr, supplier:suppliers!pack_invoices_supplier_id_fkey(company_name, company_name_fr)'
  const own = f ? where(sb().from('pack_invoices').select(select), f).order('issued_on', { ascending: false }).limit(c.limit) : null
  // a partner's name or phone brings its invoices
  const ids = !c.p.code?.prefix ? ((await found) ?? []).map((r) => r.id) : []
  const theirs = ids.length ? sb().from('pack_invoices').select(select).in('supplier_id', ids).order('issued_on', { ascending: false }).limit(c.limit) : null
  const [a, b] = await Promise.all([own, theirs])
  return merge(rows(a?.data), rows(b?.data)).map((r) =>
    hit(c, 'invoice', {
      id: r.id,
      path: `/factures/${r.id}`,
      code: str(r.ref),
      title: companyName(c, one(r.supplier)) || (str(r.ref) ?? ''),
      sub: dot(nameOf(c.locale, { name_ar: str(r.pack_name_ar) ?? '', name_fr: str(r.pack_name_fr) ?? '' }), money(c, num(r.amount_ttc)), str(r.issued_on) ? formatDate(String(r.issued_on)) : null),
      pill: str(r.status) ? { label: label(c.t.partners.statuses, String(r.status)), tone: INVOICE_TONE[String(r.status)] ?? 'dim' } : null,
    }),
  )
}

async function expenses(c: Ctx): Promise<SearchHit[]> {
  const f = filters(c, { kind: 'expense', cols: ['ref', 'label', 'payee', 'note'] })
  if (!f) return []
  const { data } = await where(offBin(sb().from('actual_expenses').select('id, ref, label, amount, expense_date, cancelled_at, project_id, project:projects!actual_expenses_project_id_fkey(name)'), await c.binned(), true), f)
    .order('expense_date', { ascending: false })
    .limit(c.limit)
  return rows(data).map((r) =>
    hit(c, 'expense', {
      id: r.id,
      // the ledger of its project (or of the general expenses), where its line and its «ألغِ» are
      path: `/depenses?project=${str(r.project_id) ?? 'general'}`,
      code: str(r.ref),
      title: str(r.label) ?? str(r.ref) ?? '',
      sub: dot(str(one(r.project)?.name) ?? c.s.general, money(c, num(r.amount)), str(r.expense_date) ? formatDate(String(r.expense_date)) : null),
      pill: r.cancelled_at ? { label: c.s.cancelled, tone: 'dim' } : null,
    }),
  )
}

async function materials(c: Ctx): Promise<SearchHit[]> {
  const f = filters(c, { kind: 'material', cols: ['ref', 'name_ar', 'name_fr', 'brand'] })
  if (!f) return []
  const { data } = await where(sb().from('materials').select('id, ref, name_ar, name_fr, unit_code, brand, status'), f)
    .order('ref')
    .limit(c.limit)
  return rows(data).map((r) =>
    hit(c, 'material', {
      id: r.id,
      path: `/materiaux/${r.id}`,
      code: str(r.ref),
      title: nameOf(c.locale, { name_ar: str(r.name_ar) ?? '', name_fr: str(r.name_fr) ?? '' }),
      sub: dot(str(r.unit_code), str(r.brand)),
      pill: str(r.status) ? { label: label(c.t.materials.status, String(r.status)), tone: MATERIAL_TONE[String(r.status)] ?? 'dim' } : null,
    }),
  )
}

async function missions(c: Ctx): Promise<SearchHit[]> {
  const f = filters(c, { kind: 'mission', cols: ['ref', 'title'] })
  if (!f) return []
  const { data } = await where(
    offBin(sb().from('architect_missions').select('id, ref, title, status, project:projects!architect_missions_project_id_fkey(name), architect:suppliers!architect_missions_supplier_id_fkey(company_name, company_name_fr)'), await c.binned()),
    f,
  )
    .order('created_at', { ascending: false })
    .limit(c.limit)
  return rows(data).map((r) =>
    hit(c, 'mission', {
      id: r.id,
      path: `/missions/${str(r.ref)}`,
      code: str(r.ref),
      title: str(r.title) ?? str(r.ref) ?? '',
      sub: dot(str(one(r.project)?.name), companyName(c, one(r.architect)) || null),
      pill: pill(MISSION_TONE, c.t.missions.statuses, str(r.status)),
    }),
  )
}

/* ───────────────────────── the call ───────────────────────── */

/**
 * The 24 governorates, kept 10 minutes by this server: they never change, and the groups need them before they start
 * (a typed «صفاقس» is a governorate code). Only the first search after a start waits for them; a failed read is not kept.
 */
type Gov = { code: string; name_ar: string; name_fr: string }
let govKept: { at: number; list: Promise<Gov[]> } | null = null
function governorates(): Promise<Gov[]> {
  if (!govKept || Date.now() - govKept.at > 10 * 60_000) {
    govKept = {
      at: Date.now(),
      list: Promise.resolve(sb().from('governorates').select('code, name_ar, name_fr').order('sort')).then(({ data, error }) => {
        if (error) govKept = null
        return (data ?? []) as Gov[]
      }),
    }
  }
  return govKept.list
}

/**
 * Search what this account may read. `only`: one group, read further («زيد»). Each group only if its right is held;
 * a group that fails comes back empty and the others still answer.
 */
/** the search's context and one reader per group, for one text (the box and the lists' «بحث: …» share them) */
async function prepare(session: Session, locale: Locale, p: ParsedQuery, limit: number, may: (k: SearchKind) => boolean): Promise<Record<SearchKind, () => Promise<SearchHit[]>>> {
  const t = getDict(locale)
  const s = adminSearchText(locale)
  const govs = await governorates()
  const govNames = new Map(govs.map((g) => [g.code, nameOf(locale, g)]))
  const folded = govs.map((g) => ({ code: g.code, keys: [fold(g.name_ar), fold(g.name_fr)] }))
  const c: Ctx = {
    p,
    locale,
    t,
    s,
    a: `/${locale}/admin`,
    limit,
    session,
    gov: (code) => (code ? (govNames.get(code) ?? null) : null) ?? '',
    govCodes: (word) => ([...word].length < 3 ? [] : folded.filter((g) => g.keys.some((k) => k.includes(word))).map((g) => g.code)),
    binned: binRead(),
  }

  // the client and partner names, read once: their own group and the requests, offers, invoices they lead to
  const citizens = may('client') || may('request') || may('offer') ? citizensRead(c) : null
  const partners = may('supplier') || may('invoice') ? suppliersRead(c) : null
  return {
    project: () => projects(c),
    client: () => clients(c, citizens),
    request: () => requests(c, citizens),
    quote: () => quotes(c),
    offer: () => offers(c, citizens),
    worker: () => workers(c),
    staff: () => staff(c),
    supplier: () => suppliers(c, partners),
    prospect: () => prospects(c),
    purchase: () => purchases(c),
    order: () => orders(c),
    invoice: () => invoices(c, partners),
    expense: () => expenses(c),
    material: () => materials(c),
    mission: () => missions(c),
  }
}

export async function searchAdmin(session: Session, locale: Locale, q: string, only?: SearchKind): Promise<SearchResult> {
  const started = performance.now()
  const p = parseQuery(q)
  const may = (k: SearchKind) => (!only || only === k) && session.permissions.has(SEARCH_RIGHT[k]) && (k !== 'invoice' || seesPartnerMoney(session.permissions))
  if (!searchable(p) || !SEARCH_KINDS.some(may)) return { q, groups: [], ms: 0 }

  const readers = await prepare(session, locale, p, only ? EXPAND : READ, may)
  const kinds = SEARCH_KINDS.filter(may)
  const found = await Promise.all(kinds.map((k) => readers[k]().catch(() => [] as SearchHit[])))

  const s = adminSearchText(locale)
  const a = `/${locale}/admin`
  const show = only ? EXPAND : GROUP_SHOW
  const groups = kinds
    .map((kind, i): SearchGroup => {
      const ranked = [...found[i]].sort((x, y) => y.score - x.score)
      const more = ranked.length > show
      // «شوف الكلّ» only when there is more than the five shown
      return { kind, label: s.groups[kind], hits: ranked.slice(0, show), more, seeAll: more ? seeAllHref(kind, a, q) : null }
    })
    .filter((g) => g.hits.length > 0)
    // the group of the best result first; equal ones in the usual order
    .sort((x, y) => (y.hits[0]?.score ?? 0) - (x.hits[0]?.score ?? 0) || SEARCH_KINDS.indexOf(x.kind) - SEARCH_KINDS.indexOf(y.kind))
  return { q, groups, ms: Math.round(performance.now() - started) }
}

/** a list's «بحث: …» reads this many at most: their ids go in the list's own read */
export const LIST_MAX = 100
/** an id no row has: «.in('id', …)» when the search found nothing */
const NO_ID = '00000000-0000-0000-0000-000000000000'
export type ListSearch = { text: string; ids: ReadonlySet<string> }

/**
 * The lists' «بحث: …» (manager 10/12/2026: «شوف الكلّ» lands on a filtered list): what the box finds for one kind, with
 * the same matching, the same links (a client's name finds their requests) and the same right, as the ids the list's own
 * read keeps. null: no text, or nothing in it to look for (one letter) — the list is not filtered.
 */
export async function searchIds(session: Session, locale: Locale, kind: SearchKind, raw: unknown): Promise<ListSearch | null> {
  const text = typeof raw === 'string' ? raw.trim().slice(0, 80) : ''
  const p = parseQuery(text)
  if (!text || !searchable(p)) return null
  const may = (k: SearchKind) => k === kind && session.permissions.has(SEARCH_RIGHT[k]) && (k !== 'invoice' || seesPartnerMoney(session.permissions))
  if (!may(kind)) return { text, ids: new Set() }
  const readers = await prepare(session, locale, p, LIST_MAX, may)
  const hits = await readers[kind]().catch(() => [] as SearchHit[])
  return { text, ids: new Set(hits.map((h) => h.id)) }
}

/** the ids for «.in('id', …)»: never an empty list */
export const searchedIds = (found: ListSearch): string[] => (found.ids.size ? [...found.ids] : [NO_ID])
