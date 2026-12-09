import Link from 'next/link'
import Icon from '@/components/Icon'
import { SpaceIcon } from '@/components/SpaceIcon'
import { Empty, PageHead, btn } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { adminDoors, adminNavItems } from '@/lib/admin-nav'
import { DOORS, DOOR_ICON, doorOf, isMorePage, normalizeSearch, type Door } from '@/lib/admin-doors'
import { requireStaff } from '@/lib/auth'
import { formatNumber } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { espAdmin } from '@/lib/i18n/esp-admin'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: espAdmin(toLocale((await params).locale)).allPages }
}

/**
 * «كلّ الصفحات» (07/12/2026): «الأدوات» تفرّقت على الأبواب الخمسة كيما «استوديو التصميم»، والصفحة هاذي ولّات البحث
 * في الصفحات الكلّ مقسومة على الأبواب — نفس الصفحات ونفس الروابط، كلّ وحدة بصلاحيتها. `?door=` يحلّ باب وحدو
 * (الرابط «أدوات أخرى» في سطر صفحات الباب).
 */
export default async function AllPagesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ q?: string; door?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const e = espAdmin(locale)
  const o = t.admin3.tools
  const session = await requireStaff(locale)
  const base = `/${locale}/admin`
  const items = await adminNavItems(session, t, base)
  const doors = adminDoors(items, t, base, session.mustChangePassword)
  const only = (DOORS as readonly string[]).includes(sp.door ?? '') ? (sp.door as Door) : null

  const raw = (sp.q ?? '').slice(0, 80).trim()
  const q = normalizeSearch(raw)
  const groups = DOORS.filter((d) => !only || d === only)
    .map((key) => {
      const door = doors.find((d) => d.key === key)
      const label = e.doors[key]
      const inside = items.filter((i) => doorOf(i.href) === key && (!q || normalizeSearch(`${i.label} ${label}`).includes(q)))
      // الصفحات اليومية قبل، و«أدوات أخرى» بعدها (مطويّة)
      const daily = inside.filter((i) => !isMorePage(i.href))
      const more = inside.filter((i) => isMorePage(i.href))
      return { key, label, door, daily, more, count: inside.length }
    })
    .filter((g) => g.count > 0)

  const pageLink = (i: (typeof items)[number]) => (
    <li key={i.href}>
      <Link
        href={i.href}
        className="flex min-h-12 items-center justify-between gap-2 rounded-[16px] border-[1.5px] border-line bg-white px-3.5 py-2 font-display text-sm font-medium text-ink transition hover:border-ink hover:bg-[#fbf5e4]"
      >
        <span className="flex min-w-0 items-center gap-2">
          {i.icon && <Icon name={i.icon} className="size-5 shrink-0" />}
          <span className="min-w-0">{i.label}</span>
        </span>
        {i.badge ? <span className="num shrink-0 rounded-full bg-gold-light px-2 text-xs font-bold text-brand-deep">{i.badge}</span> : null}
      </Link>
    </li>
  )

  return (
    <>
      {/* compact (manager 09/12/2026, «admin compact»): no lede; the search on the chips' row, the doors in one box that scrolls */}
      <PageHead title={only ? `${e.doors[only]} · ${e.morePages}` : e.allPages}>
        <div className="ak-filterbar">
          <form id="tools-search" role="search" className="aa-filter">
            {only && <input type="hidden" name="door" value={only} />}
            <input
              type="search"
              name="q"
              defaultValue={raw}
              placeholder={o.searchPh}
              aria-label={o.search}
              className="aa-filter-in"
              enterKeyHint="search"
            />
            <button type="submit" className={btn('line', 'sm')}>
              {o.searchBtn}
            </button>
            {(raw || only) && (
              <Link href={`${base}/outils`} className={btn('quiet', 'sm')}>
                {only ? e.allPages : o.clear}
              </Link>
            )}
          </form>
        </div>
      </PageHead>

      {groups.length === 0 ? (
        <Empty ai="magnifier" title={o.none} />
      ) : (
        <Fit className="ak-fit--card" label={e.allPages}>
          <div id="tools-groups" className="grid items-start gap-3 p-3 @3xl:grid-cols-2">
            {groups.map((g) => {
              const waiting = [...g.daily, ...g.more].reduce((sum, i) => sum + (typeof i.badge === 'number' ? i.badge : 0), 0)
              return (
                <section key={g.key} id={`tools-${g.key}`} className="rounded-2xl border border-line bg-surface">
                  <header className="flex min-h-14 items-center gap-3 px-4 py-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white">
                      <SpaceIcon name={DOOR_ICON[g.key]} size={28} />
                    </span>
                    {g.door ? (
                      <Link
                        href={g.door.href}
                        className="min-w-0 flex-1 font-display font-bold text-ink underline decoration-gold-light decoration-2 underline-offset-[6px] hover:decoration-ink"
                      >
                        {g.label}
                      </Link>
                    ) : (
                      <strong className="min-w-0 flex-1 text-ink">{g.label}</strong>
                    )}
                    {waiting > 0 && (
                      <span className="num rounded-full bg-gold-light px-2 text-xs font-bold text-brand-deep">{formatNumber(waiting)}</span>
                    )}
                    <small className="num text-muted">{formatNumber(g.count)}</small>
                  </header>
                  {g.daily.length > 0 && <ul className="grid gap-2 px-4 pb-4 @lg:grid-cols-2">{g.daily.map(pageLink)}</ul>}
                  {g.more.length > 0 && (
                    <details id={`tools-${g.key}-more`} open={!!q || !!only} className="group border-t border-line px-4 py-3">
                      <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 font-display text-sm font-medium text-ink-soft [&::-webkit-details-marker]:hidden">
                        {e.morePages}
                        <small className="num text-muted">{formatNumber(g.more.length)}</small>
                        <span aria-hidden="true" className="ms-auto font-extrabold text-brand group-open:hidden">
                          +
                        </span>
                        <span aria-hidden="true" className="ms-auto hidden font-extrabold text-brand group-open:inline">
                          −
                        </span>
                      </summary>
                      <ul className="mt-2 grid gap-2 @lg:grid-cols-2">{g.more.map(pageLink)}</ul>
                    </details>
                  )}
                </section>
              )
            })}
          </div>
        </Fit>
      )}
    </>
  )
}
