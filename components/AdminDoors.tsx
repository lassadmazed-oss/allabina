'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import Icon from '@/components/Icon'
import type { NavItem } from '@/components/NavLinks'
import { SpaceIcon } from '@/components/SpaceIcon'
import { doorOf, longestMatch, type Door } from '@/lib/admin-doors'
import type { DoorItem } from '@/lib/admin-nav'

/**
 * الأبواب الخمسة في الإدارة (النموذج V3، صاحب المشروع، 02/12/2026): على الحاسوب في القائمة الجانبية، وعلى التليفون
 * سطر فوق تحت الرأس («فوق كيما النموذج»). الباب المفتوح = الباب متاع الصفحة (lib/admin-doors.ts)، موش أطول رابط.
 */

const badgeCls = 'num shrink-0 rounded-full bg-gold-light px-2 text-xs font-bold text-ink'

/** الحاسوب: الأبواب في القائمة الفحمية — أيقونة ثلاثية الأبعاد على قرص أبيض، والمفتوح حبّة صفراء (الدفعة 5، 07/12/2026) */
export function DoorRail({ doors, label }: { doors: readonly DoorItem[]; label: string }) {
  const pathname = usePathname()
  const current = doorOf(pathname)
  return (
    <nav id="admin-doors" aria-label={label} className="grid gap-1 px-3 pb-3">
      {doors.map((d) => {
        const on = d.key === current
        return (
          <Link
            key={d.key}
            id={`door-${d.key}`}
            href={d.href}
            aria-current={on ? (pathname === d.href ? 'page' : 'location') : undefined}
            className={`flex min-h-13 items-center justify-between gap-3 rounded-2xl py-1.5 ps-1.5 pe-3 font-display text-[0.95rem] transition ${
              on ? 'bg-gold-light font-medium text-ink' : 'text-white/85 hover:bg-white/8 hover:text-white'
            }`}
          >
            <span className="flex min-w-0 items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white">
                <SpaceIcon name={d.icon} size={28} />
              </span>
              <span className="min-w-0 leading-5 break-words">{d.label}</span>
            </span>
            {d.badge ? <span className={`num shrink-0 rounded-full px-2 text-xs font-bold ${on ? 'bg-ink text-gold-light' : 'bg-white/15 text-white'}`}>{d.badge}</span> : null}
          </Link>
        )
      })}
    </nav>
  )
}

/** التليفون: الأبواب سطر فوق، خمس خانات متساوية */
export function DoorTabs({ doors, label }: { doors: readonly DoorItem[]; label: string }) {
  const pathname = usePathname()
  const current = doorOf(pathname)
  return (
    <nav id="admin-doors-phone" aria-label={label} className="grid gap-1 px-1.5 pb-1.5" style={{ gridTemplateColumns: `repeat(${doors.length}, minmax(0, 1fr))` }}>
      {doors.map((d) => {
        const on = d.key === current
        return (
          <Link
            key={d.key}
            href={d.href}
            aria-current={on ? (pathname === d.href ? 'page' : 'location') : undefined}
            className={`relative flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-2xl px-0.5 py-1.5 text-center font-display text-[0.72rem] leading-4 font-medium transition ${
              on ? 'bg-gold-light text-ink' : 'text-white/80'
            }`}
          >
            <span className="relative">
              <Icon name={d.icon} className="size-[1.15rem]" />
              {d.badge ? <span className={`num absolute -end-3 -top-1.5 min-w-4 rounded-full px-1 text-center text-[10px] leading-4 font-bold ${on ? 'bg-ink text-gold-light' : 'bg-gold-light text-ink'}`}>{d.badge}</span> : null}
            </span>
            <span className="max-w-full truncate">{d.label}</span>
          </Link>
        )
      })}
    </nav>
  )
}

/** الأبواب اللي عندها صفحات تتبدّل بيناتها بسطر تحت المسار (كيما «عروض الملفات» في النموذج) */
const SUBNAV: readonly Door[] = ['files', 'sites', 'finance']

/**
 * فوق كلّ صفحة موش باب: «الباب / الصفحة» — والباب رابط يرجّعك. وفي الملفات والحضائر والمالية: صفحات الباب في سطر،
 * والمفتوحة معلّمة. الأدوات فيها برشا صفحات: صفحتها هي البحث والمجموعات.
 */
export function DoorPath({
  doors,
  items,
  labels,
}: {
  doors: readonly DoorItem[]
  items: readonly NavItem[]
  labels: { path: string; subnav: string; overview: string }
}) {
  const pathname = usePathname()
  const key = doorOf(pathname)
  const door = doors.find((d) => d.key === key)
  if (!door || key === 'today') return null

  const inside = items.filter((i) => doorOf(i.href) === key)
  // المالية: «نظرة عامّة» هي صفحة الباب نفسها (موش في القائمة القديمة)
  const pages: NavItem[] = key === 'finance' && !inside.some((i) => i.href === door.href) ? [{ href: door.href, label: labels.overview }, ...inside] : inside
  const page = longestMatch(pathname, pages)
  const onDoor = pathname === door.href
  const subnav = !!key && SUBNAV.includes(key) && pages.length > 1

  return (
    <div className="no-print mb-4 grid gap-2.5">
      {!onDoor && (
        <nav id="admin-path" aria-label={labels.path} className="flex flex-wrap items-center gap-2 font-display text-sm text-muted">
          {/* التصميم (.link-more): خطّ أصفر تحت الرابط */}
          <Link href={door.href} className="font-medium text-ink underline decoration-gold-light decoration-2 underline-offset-[6px] hover:decoration-ink">
            {door.label}
          </Link>
          {page && page.href !== door.href && (
            <>
              <span aria-hidden="true">/</span>
              <span className="text-ink-soft">{page.label}</span>
            </>
          )}
        </nav>
      )}
      {subnav && (
        <nav id="admin-subnav" aria-label={labels.subnav} className="-mx-1 overflow-x-auto px-1 pb-1">
          <ul className="flex min-w-max gap-1.5">
            {pages.map((p) => {
              const on = page?.href === p.href
              return (
                <li key={p.href}>
                  <Link
                    href={p.href}
                    aria-current={on ? 'page' : undefined}
                    className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border-[1.5px] px-4 font-display text-sm font-medium whitespace-nowrap transition ${
                      on ? 'border-ink bg-ink text-white shadow-[0_12px_24px_-14px_rgb(20_23_26/0.7)]' : 'border-line bg-white text-ink hover:border-ink'
                    }`}
                  >
                    {p.label}
                    {p.badge ? <span className={badgeCls}>{p.badge}</span> : null}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
      )}
    </div>
  )
}
