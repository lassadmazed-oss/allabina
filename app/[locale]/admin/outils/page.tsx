import Link from 'next/link'
import Icon from '@/components/Icon'
import { btnGhost, btnPrimary } from '@/components/ui'
import { adminNavItems } from '@/lib/admin-nav'
import { TOOL_GROUPS, doorOf, normalizeSearch, toolGroupOf } from '@/lib/admin-doors'
import { requireStaff } from '@/lib/auth'
import { formatNumber } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).admin3.doors.tools }
}

/**
 * «الأدوات» (النموذج V3، صاحب المشروع، 02/12/2026): الصفحات اللي ما تتحلّش كلّ يوم — الشركاء، الموادّ والأسعار،
 * الموقع والنشر، الحسابات والإعدادات — أربع مجموعات تتحلّ وتتسكّر، وبحث. نفس الصفحات ونفس الروابط، كلّ وحدة بصلاحيتها.
 */
export default async function ToolsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ q?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const o = t.admin3.tools
  const session = await requireStaff(locale)
  const base = `/${locale}/admin`
  const items = (await adminNavItems(session, t, base)).filter((i) => doorOf(i.href) === 'tools')

  const raw = (sp.q ?? '').slice(0, 80).trim()
  const q = normalizeSearch(raw)
  const groups = TOOL_GROUPS.map((g) => {
    const label = o.groups[g.key]
    const inside = items.filter((i) => toolGroupOf(i.href) === g.key && (!q || normalizeSearch(`${i.label} ${label}`).includes(q)))
    return { ...g, label, inside }
  }).filter((g) => g.inside.length > 0)

  return (
    <>
      <header className="mb-5">
        <h1 className="display text-3xl font-extrabold text-ink sm:text-4xl">{t.admin3.doors.tools}</h1>
        <p className="mt-2 max-w-[72ch] text-muted">{o.lede}</p>
      </header>

      <form id="tools-search" role="search" className="mb-4 flex flex-wrap items-end gap-2.5 rounded-2xl border border-line bg-surface p-4">
        <label className="grid min-w-52 flex-1 gap-1 text-sm font-semibold text-ink-soft">
          {o.search}
          <input type="search" name="q" defaultValue={raw} placeholder={o.searchPh} className="ui-input h-11" />
        </label>
        <button type="submit" className={btnPrimary}>
          {o.searchBtn}
        </button>
        {raw && (
          <Link href={`${base}/outils`} className={btnGhost}>
            {o.clear}
          </Link>
        )}
      </form>

      {groups.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface px-4 py-6 text-muted">{o.none}</p>
      ) : (
        <div id="tools-groups" className="grid items-start gap-3 @3xl:grid-cols-2">
          {groups.map((g) => {
            const waiting = g.inside.reduce((sum, i) => sum + (typeof i.badge === 'number' ? i.badge : 0), 0)
            return (
              <details key={g.key} id={`tools-${g.key}`} open={!!q || waiting > 0 || groups.length === 1} className="group rounded-2xl border border-line bg-surface">
                <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
                    <Icon name={g.icon} className="size-5" />
                  </span>
                  <strong className="min-w-0 flex-1 text-ink">{g.label}</strong>
                  {waiting > 0 && <span className="num rounded-full bg-gold-light px-2 text-xs font-bold text-brand-deep">{formatNumber(waiting)}</span>}
                  <small className="num text-muted">{formatNumber(g.inside.length)}</small>
                  <span aria-hidden="true" className="text-lg font-extrabold text-brand group-open:hidden">
                    +
                  </span>
                  <span aria-hidden="true" className="hidden text-lg font-extrabold text-brand group-open:inline">
                    −
                  </span>
                </summary>
                <ul className="grid gap-2 px-4 pb-4 @lg:grid-cols-2">
                  {g.inside.map((i) => (
                    <li key={i.href}>
                      <Link href={i.href} className="flex min-h-12 items-center justify-between gap-2 rounded-[16px] border-[1.5px] border-line bg-white px-3.5 py-2 text-sm font-display font-medium text-ink transition hover:border-ink hover:bg-[#fbf5e4]">
                        <span className="flex min-w-0 items-center gap-2">
                          {i.icon && <Icon name={i.icon} className="size-5 shrink-0" />}
                          <span className="min-w-0">{i.label}</span>
                        </span>
                        {i.badge ? <span className="num shrink-0 rounded-full bg-gold-light px-2 text-xs font-bold text-brand-deep">{i.badge}</span> : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              </details>
            )
          })}
        </div>
      )}
    </>
  )
}
