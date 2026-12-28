import 'server-only'
import { cache } from 'react'
import { sb } from '@/lib/supabase'
import { articleSlug } from '@/lib/choices'
import { partnerSlug } from '@/lib/partners'
import { KEEP_DAYS, NO_STATS, type PeopleSort, type PeopleType, type Person, type DayUntil, type StatsAnswer } from '@/lib/stats'
import { nameOf, type Locale } from '@/lib/i18n'

/** «الإحصائيات»: القراءة (supabase/migrations/20270516090000_ihsaiyat.sql). كلّ صفحة تتثبّت من stats.read قبل ما تعرض. */

export async function loadStats(from: string, to: string): Promise<StatsAnswer> {
  const { data, error } = await sb().rpc('site_stats', { p_from: from, p_to: to })
  if (error) throw new Error(`site_stats: ${error.code}`)
  return { ...NO_STATS, ...(data as StatsAnswer | null) }
}

/** نهار واحد حتّى ساعة معيّنة، للمقارنة بنفس الساعة (الترحيل 20270519090000) */
export async function loadDayUntil(until: Date): Promise<DayUntil | null> {
  const { data, error } = await sb().rpc('site_day_until', { p_until: until.toISOString() })
  if (error) throw new Error(`site_day_until: ${error.code}`)
  return (data as DayUntil | null) ?? null
}

/**
 * كلّ ليلة (app/api/cron/visites): الأيّام اللي كملت تتجمع، والتفاصيل اللي فاتت KEEP_DAYS تتمسح. null: ما نجحتش.
 */
export async function rollVisits(): Promise<Record<string, unknown> | null> {
  const { data, error } = await sb().rpc('site_visits_rollup', { p_keep: KEEP_DAYS })
  if (error) {
    console.error(`[cron visites] ${error.code}`)
    return null
  }
  return (data as Record<string, unknown> | null) ?? {}
}

export type NowPerson = {
  user_id: string | null
  name: string | null
  source: string
  device: string
  country: string | null
  region: string | null
  page: string | null
  item: string | null
  started_at: string
  views: number
}
export async function loadNow(): Promise<{ count: number; people: NowPerson[] }> {
  const { data, error } = await sb().rpc('site_now')
  if (error) throw new Error(`site_now: ${error.code}`)
  return (data as { count: number; people: NowPerson[] } | null) ?? { count: 0, people: [] }
}

export type PeopleAnswer = { total: number; counts: Record<PeopleType, number>; people: Person[] }
export async function loadPeople(q: string, type: PeopleType, sort: PeopleSort, limit: number, offset: number): Promise<PeopleAnswer> {
  const { data, error } = await sb().rpc('site_people', { p_q: q, p_type: type, p_sort: sort, p_limit: limit, p_offset: offset })
  if (error) throw new Error(`site_people: ${error.code}`)
  return data as PeopleAnswer
}

/**
 * أسامي الحوايج اللي تشافت: «/modeles/[slug] dar-1» ← اسم الدار، الشريك، المنتوج، القصّة. اللي ما عادش موجود يقعد برمزو.
 */
export async function itemNames(keys: readonly string[], locale: Locale): Promise<Map<string, string>> {
  const by = new Map<string, Set<string>>()
  for (const k of keys) {
    const at = k.indexOf(' ')
    if (at < 0) continue
    const page = k.slice(0, at)
    by.set(page, (by.get(page) ?? new Set()).add(k.slice(at + 1)))
  }
  const ask = (...pages: string[]) => [...new Set(pages.flatMap((p) => [...(by.get(p) ?? [])]))].slice(0, 300)
  const out = new Map<string, string>()
  const put = (page: string, item: string, name: string | null | undefined) => {
    if (name) out.set(`${page} ${item}`, name)
  }
  const models = ask('/modeles/[slug]')
  const partners = ask('/partenaires/[ref]').map((s) => s.toUpperCase())
  const articles = ask('/choix/[ref]', '/choix/[ref]/devis').map((s) => s.toUpperCase())
  const stories = ask('/realisations/[slug]')
  const methods = ask('/methodes/[code]')
  await Promise.all([
    models.length > 0 &&
      sb().from('house_models').select('slug, title_ar, title_fr').in('slug', models).then(({ data }) => {
        for (const m of data ?? []) put('/modeles/[slug]', m.slug, locale === 'fr' ? m.title_fr || m.title_ar : m.title_ar)
      }),
    partners.length > 0 &&
      sb().from('suppliers').select('ref, company_name').in('ref', partners).then(({ data }) => {
        for (const s of data ?? []) put('/partenaires/[ref]', partnerSlug(s.ref), s.company_name)
      }),
    articles.length > 0 &&
      sb().from('partner_articles').select('ref, name, name_fr').in('ref', articles).then(({ data }) => {
        for (const a of data ?? []) {
          const name = locale === 'fr' ? a.name_fr || a.name : a.name
          put('/choix/[ref]', articleSlug(a.ref), name)
          put('/choix/[ref]/devis', articleSlug(a.ref), name)
        }
      }),
    stories.length > 0 &&
      sb().from('success_stories').select('slug, title_ar, title_fr').in('slug', stories).then(({ data }) => {
        for (const s of data ?? []) put('/realisations/[slug]', s.slug, locale === 'fr' ? s.title_fr || s.title_ar : s.title_ar)
      }),
    methods.length > 0 &&
      sb().from('construction_methods').select('code, name_ar, name_fr').in('code', methods).then(({ data }) => {
        for (const m of data ?? []) put('/methodes/[code]', m.code, nameOf(locale, m))
      }),
  ])
  return out
}

export const governorateNames = cache(async (locale: Locale): Promise<Map<string, string>> => {
  const { data } = await sb().from('governorates').select('code, name_ar, name_fr')
  return new Map((data ?? []).map((g) => [g.code as string, nameOf(locale, g)]))
})

/* ───────────────────────── ملفّ واحد ───────────────────────── */

export type PersonVisit = {
  id: string
  started_at: string
  last_at: string
  source: string
  device: string
  browser: string | null
  country: string | null
  region: string | null
  city: string | null
  site_views: { page: string; item: string | null; seconds: number; at: string }[]
  site_events: { name: string; step: string | null; at: string }[]
}
export type PersonFile = {
  user: { id: string; kind: string; full_name: string; email: string | null; phone: string | null; locale: string | null; status: string; created_at: string } | null
  roles: { name_ar: string; name_fr: string }[]
  lastLogin: string | null
  citizen: { id: string; ref: string; full_name: string; phone: string | null; email: string | null; governorate_code: string | null; address: string | null; created_at: string; phone_verified_at: string | null } | null
  supplier: {
    id: string
    ref: string
    company_name: string
    contact_name: string | null
    phone: string | null
    whatsapp: string | null
    email: string | null
    website: string | null
    address: string | null
    governorate_code: string | null
    status: string
    created_at: string
  } | null
  requests: { id: string; ref: string; housing_type: string; status: string; created_at: string; desired_area_m2: number | null; city: string | null; budget_amount: number | null; project: { id: string; ref: string; name: string } | null }[]
  simulations: { id: string; housing_type: string; area_m2: number; total: number | null; completion_stage: string | null; created_at: string }[]
  consultations: number
  leads: number
  articles: number
  visits: PersonVisit[]
  visitsTotal: number
  actions: { id: number; action: string; entity: string; note: string | null; created_at: string }[]
}

const VISITS_SHOWN = 40
const ACTIONS_SHOWN = 150

/** كلّ شيء على واحد: معلوماتو، مطالبو، دخلاتو بصفحاتها، وشنوّة عمل. null: ما عادش موجود. */
export async function loadPerson(kind: 'u' | 'c' | 's', id: string): Promise<PersonFile | null> {
  const one = kind === 'u' ? 'user_id' : 'id'
  const none = Promise.resolve({ data: null })
  const [user, citizen, supplier] = await Promise.all([
    kind === 'u' ? sb().from('users').select('id, kind, full_name, email, phone, locale, status, created_at').eq('id', id).maybeSingle() : none,
    kind === 's'
      ? none
      : sb().from('citizens').select('id, ref, full_name, phone, email, governorate_code, address, created_at, phone_verified_at').eq(one, id).is('deleted_at', null).maybeSingle(),
    kind === 'c'
      ? none
      : sb().from('suppliers').select('id, ref, company_name, contact_name, phone, whatsapp, email, website, address, governorate_code, status, created_at').eq(one, id).is('deleted_at', null).maybeSingle(),
  ])
  const u = user.data as PersonFile['user']
  const c = citizen.data as PersonFile['citizen']
  const s = supplier.data as PersonFile['supplier']
  if (!u && !c && !s) return null

  const empty = Promise.resolve({ data: [], count: 0 })
  const [roles, logins, requests, simulations, consultations, leads, articles, visits, actions] = await Promise.all([
    u ? sb().from('user_roles').select('roles(name_ar, name_fr)').eq('user_id', u.id) : empty,
    u ? sb().rpc('account_last_logins').eq('user_id', u.id) : empty,
    c
      ? sb()
          .from('housing_requests')
          .select('id, ref, housing_type, status, created_at, desired_area_m2, city, budget_amount, project:projects(id, ref, name)')
          .eq('citizen_id', c.id)
          .is('deleted_at', null)
          .order('created_at', { ascending: false })
          .limit(30)
      : empty,
    c ? sb().from('housing_simulations').select('id, housing_type, area_m2, total, completion_stage, created_at').eq('citizen_id', c.id).order('created_at', { ascending: false }).limit(20) : empty,
    c ? sb().from('consultation_requests').select('id', { count: 'exact', head: true }).eq('citizen_id', c.id) : empty,
    c || s
      ? sb()
          .from('partner_leads')
          .select('id', { count: 'exact', head: true })
          .eq(s ? 'supplier_id' : 'citizen_id', s ? s.id : (c?.id ?? ''))
      : empty,
    s ? sb().from('partner_articles').select('id', { count: 'exact', head: true }).eq('supplier_id', s.id) : empty,
    u
      ? sb()
          .from('site_visits')
          .select('id, started_at, last_at, source, device, browser, country, region, city, site_views(page, item, seconds, at), site_events(name, step, at)', { count: 'exact' })
          .eq('user_id', u.id)
          .order('started_at', { ascending: false })
          .limit(VISITS_SHOWN)
      : empty,
    u ? sb().from('audit_logs').select('id, action, entity, note, created_at').eq('actor_id', u.id).order('created_at', { ascending: false }).limit(ACTIONS_SHOWN) : empty,
  ])
  const list = <T,>(x: { data: unknown }): T[] => (Array.isArray(x.data) ? (x.data as T[]) : [])
  return {
    user: u,
    roles: list<{ roles: { name_ar: string; name_fr: string } | null }>(roles).flatMap((r) => (r.roles ? [r.roles] : [])),
    lastLogin: list<{ last_login: string | null }>(logins)[0]?.last_login ?? null,
    citizen: c,
    supplier: s,
    requests: list(requests),
    simulations: list(simulations),
    consultations: consultations.count ?? 0,
    leads: leads.count ?? 0,
    articles: articles.count ?? 0,
    visits: list<PersonVisit>(visits).map((v) => ({
      ...v,
      site_views: [...v.site_views].sort((a, b) => a.at.localeCompare(b.at)),
      site_events: [...v.site_events].sort((a, b) => a.at.localeCompare(b.at)),
    })),
    visitsTotal: visits.count ?? 0,
    actions: list(actions),
  }
}
