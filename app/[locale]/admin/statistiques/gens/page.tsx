import { Chips, Empty, Pager, Pill, Search, Table, type Col } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import StatsHead from '@/components/admin/stats/StatsHead'
import { adminNavItems } from '@/lib/admin-nav'
import { requireStaff } from '@/lib/auth'
import { formatNumber, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { espAdmin } from '@/lib/i18n/esp-admin'
import { statsTexts } from '@/lib/i18n/v4/statistiques'
import { cleanSearch, PEOPLE_PER_PAGE, PEOPLE_SORTS, PEOPLE_TYPES, type PeopleSort, type PeopleType, type Person } from '@/lib/stats'
import { itemNames, loadPeople } from '@/lib/stats-data'
import { dayOf, pageName, when } from '@/lib/stats-labels'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: statsTexts(toLocale((await params).locale)).tabs.people }
}

/**
 * «الناس الكلّ» (سيف، 23/12/2026: «all the users' names, phone numbers, when they entered, what they saw, what they did»):
 * الحرفاء، الشركات والفريق، ومعاهم اللي مازالو بلا حساب. الضغط على واحد يحلّ ملفّو.
 */
export default async function StatisticsPeoplePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ q?: string; type?: string; sort?: string; page?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const session = await requireStaff(locale, 'stats.read')
  const x = statsTexts(locale)
  const t = getDict(locale)
  const base = `/${locale}/admin`
  const here = `${base}/statistiques/gens`
  const q = cleanSearch(sp.q)
  const type: PeopleType = (PEOPLE_TYPES as readonly string[]).includes(sp.type ?? '') ? (sp.type as PeopleType) : 'all'
  const sort: PeopleSort = (PEOPLE_SORTS as readonly string[]).includes(sp.sort ?? '') ? (sp.sort as PeopleSort) : 'active'
  const page = Math.max(1, Math.min(200, Number.parseInt(sp.page ?? '1', 10) || 1))
  const [{ total, counts, people }, nav] = await Promise.all([loadPeople(q, type, sort, PEOPLE_PER_PAGE, (page - 1) * PEOPLE_PER_PAGE), adminNavItems(session, t, base)])
  const names = await itemNames(people.flatMap((p) => (p.last_page && p.last_item ? [`${p.last_page} ${p.last_item}`] : [])), locale)
  const actions = { ...(t.journal.actions as Record<string, string>), ...espAdmin(locale).journal } as Record<string, string>

  const href = (next: { type?: PeopleType; sort?: PeopleSort; page?: number }, path = here) => {
    const s = { type, sort, page: 1, ...next }
    const u = new URLSearchParams()
    if (q) u.set('q', q)
    if (s.type !== 'all') u.set('type', s.type)
    if (s.sort !== 'active') u.set('sort', s.sort)
    if (s.page > 1) u.set('page', String(s.page))
    const text = u.toString()
    return text ? `${path}?${text}` : path
  }

  const kinds = (p: Person) => (
    <span className="st-types">
      {p.is_client && <Pill>{x.type.client}</Pill>}
      {p.is_company && <Pill tone="gold">{x.type.company}</Pill>}
      {p.is_staff && <Pill tone="info">{x.type.team}</Pill>}
      {!p.has_account && <Pill tone="warn">{x.type.none}</Pill>}
    </span>
  )
  const seen = (p: Person) => {
    if (!p.last_page || !p.last_seen) return <span className="st-dim">{p.has_account ? x.noVisit : x.nothing}</span>
    const name = p.last_item ? names.get(`${p.last_page} ${p.last_item}`) : undefined
    return (
      <span className="st-two">
        <span>
          {pageName(p.last_page, locale, nav)}
          {name && (
            <>
              {' '}
              <bdi>{name}</bdi>
            </>
          )}
        </span>
        <small className="num">{when(p.last_seen)}</small>
      </span>
    )
  }

  const cols: Col[] = [
    { key: 'name', label: x.cols.name, phone: 'title', width: '15rem' },
    { key: 'phone', label: x.cols.phone, phone: 'meta', num: true, width: '9rem' },
    { key: 'type', label: x.cols.type, phone: 'sub', width: '9rem' },
    { key: 'since', label: x.cols.since, phone: 'meta', num: true, width: '7rem' },
    { key: 'login', label: x.cols.login, phone: 'meta', num: true, width: '9.5rem' },
    { key: 'seen', label: x.cols.seen, phone: 'meta' },
    { key: 'did', label: x.cols.did, phone: 'meta' },
  ]
  const rows = people.map((p) => ({
    key: p.key,
    href: `${here}/${p.key}`,
    cells: {
      name: (
        <span className="st-two">
          <bdi>{p.name}</bdi>
          {p.company && p.company !== p.name && (
            <small>
              <bdi>{p.company}</bdi>
            </small>
          )}
        </span>
      ),
      phone: p.phone ? ltr(p.phone) : <span className="st-dim">{x.nothing}</span>,
      type: kinds(p),
      since: dayOf(p.created_at),
      login: p.last_login ? when(p.last_login) : <span className="st-dim">{p.has_account ? x.never : x.nothing}</span>,
      seen: seen(p),
      did:
        p.last_action && p.last_action_at ? (
          <span className="st-two">
            <span>{actions[p.last_action] ?? ltr(p.last_action)}</span>
            <small className="num">{when(p.last_action_at)}</small>
          </span>
        ) : (
          <span className="st-dim">{x.nothing}</span>
        ),
    },
  }))

  return (
    <>
      <StatsHead locale={locale} tab="people" excel={href({ page: 1 }, `${base}/statistiques/gens/export`)}>
        <div className="st-find">
          <Search action={here} q={q} placeholder={x.search} label={x.search} keep={{ type: type === 'all' ? undefined : type, sort: sort === 'active' ? undefined : sort }} />
          <Chips label={x.peopleTypesLabel} items={PEOPLE_TYPES.map((k) => ({ href: href({ type: k }), label: x.peopleTypes[k], count: counts[k], on: k === type }))} />
          <Chips label={x.sortLabel} items={PEOPLE_SORTS.map((k) => ({ href: href({ sort: k }), label: x.sorts[k], on: k === sort }))} />
        </div>
      </StatsHead>
      {rows.length === 0 ? (
        <Empty ai="magnifier" title={x.peopleNone} />
      ) : (
        <>
          <Fit className="ak-fit--card st-people" label={x.tabs.people}>
            <Table cols={cols} rows={rows} caption={`${x.tabs.people}: ${formatNumber(total)}`} />
          </Fit>
          <Pager page={page} hasNext={page * PEOPLE_PER_PAGE < total} hrefOf={(n) => href({ page: n })} words={t.v4admin.kit} />
        </>
      )}
    </>
  )
}
