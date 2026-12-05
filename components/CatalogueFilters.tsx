import Link from 'next/link'
import type { ReactNode } from 'react'
import Icon, { ICON_NAMES, type IconName } from '@/components/Icon'
import { btnPrimary, inputCls } from '@/components/ui'
import { listHref } from '@/lib/catalogue'
import { formatNumber } from '@/lib/format'

export type FilterItem = { code: string; label: string; icon: string; count: number }

type Words = { searchLabel: string; searchPlaceholder: string; zone: string; anyZone: string; apply: string; itemsTitle: string; all: string }

const iconOf = (name: string): IconName => ((ICON_NAMES as readonly string[]).includes(name) ? (name as IconName) : 'tag')

/** زرّ العمود في الهاتف (components/FilterColumn.tsx): الإيكونة، «الأصناف والترشيح»، وقدّاش من ترشيح جاري */
export function FilterSummary({ label, active }: { label: string; active: number }) {
  return (
    <>
      <Icon name="grid" className="size-5" />
      {label}
      {active > 0 && <span className="num ms-auto rounded-full bg-brand px-2 text-xs font-bold text-white">{formatNumber(active)}</span>}
    </>
  )
}

/**
 * عمود الترشيح (المرحلة 5، 21/11/2026 — فكرة elbatima.tn بألوان اللَّبنة): بحث، ولاية، وقائمة الأصناف
 * (أو المهن) كلّ واحد بإيكونته وعدده. بلا جافاسكريبت: نموذج GET وروابط — الترشيح في العنوان، يتبعث
 * ويترجع ويتشارك.
 *
 * نفس المكوّن في كاتالوج الاختيارات وفي دليل الشركاء. يترسم مرّة وحدة (السرعة 11، 04/12/2026): عمود في الحاسوب،
 * وتحت زرّ «الأصناف والترشيح» في الهاتف — components/FilterColumn.tsx. `idPrefix` يقعد للمعرّفات.
 */
export default function CatalogueFilters({
  path,
  state,
  itemParam,
  items,
  total,
  zones,
  idPrefix,
  w,
  extra,
  own = [],
  reset,
}: {
  path: string
  /** الترشيح الجاري كما في العنوان (بلا الصفحة) */
  state: Readonly<Record<string, string>>
  /** اسم الخانة اللي يبدّلها اختيار من القائمة: «categorie» في الكاتالوج، «metier» في الدليل */
  itemParam: string
  items: readonly FilterItem[]
  /** عدد «الكلّ» */
  total: number
  zones: readonly { code: string; label: string }[]
  idPrefix: string
  w: Words
  /** خانات زايدة في النموذج قبل الزرّ («شركاء اللّبنة»: «امتياز» و«المميّزون») */
  extra?: ReactNode
  /** أسماء الخانات اللي في `extra`: ما تتعاودش مخفية */
  own?: readonly string[]
  /** «إعادة ضبط» حذا عنوان القائمة */
  reset?: { href: string; label: string }
}) {
  const current = state[itemParam] ?? ''
  // النموذج يحمل باقي الترشيح مخبّي: البحث والولاية يتبدّلو، والصنف والترتيب يقعدو
  const kept = Object.entries(state).filter(([k, v]) => v && k !== 'q' && k !== 'zone' && k !== 'p' && !own.includes(k))
  const row = (on: boolean) => `flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition ${on ? 'bg-brand font-bold text-white' : 'text-ink hover:bg-surface-2'}`
  const badge = (on: boolean) => `num ms-auto shrink-0 rounded-full px-2 text-xs font-semibold ${on ? 'bg-white/20 text-white' : 'bg-surface-2 text-ink-soft'}`

  return (
    <div className="grid gap-4">
      <form method="get" action={path} className="grid gap-2.5">
        {kept.map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <label className="grid gap-1 text-xs font-semibold text-muted">
          {w.searchLabel}
          <span className="relative block">
            <span className="pointer-events-none absolute inset-y-0 start-2.5 grid place-items-center text-muted">
              <Icon name="search" className="size-4" />
            </span>
            <input id={`${idPrefix}-q`} name="q" type="search" defaultValue={state.q ?? ''} maxLength={60} placeholder={w.searchPlaceholder} className={`${inputCls} ps-8`} />
          </span>
        </label>
        <label className="grid gap-1 text-xs font-semibold text-muted">
          {w.zone}
          <select id={`${idPrefix}-zone`} name="zone" defaultValue={state.zone ?? ''} className="ui-input">
            <option value="">{w.anyZone}</option>
            {zones.map((z) => (
              <option key={z.code} value={z.code}>
                {z.label}
              </option>
            ))}
          </select>
        </label>
        {extra}
        <button type="submit" className={btnPrimary}>
          {w.apply}
        </button>
      </form>

      <nav aria-label={w.itemsTitle}>
        <p className="mb-1.5 flex items-center justify-between gap-2 px-2.5 text-xs font-semibold text-muted">
          {w.itemsTitle}
          {reset && (
            <Link href={reset.href} className="text-[11px] font-bold text-gold underline-offset-4 hover:underline">
              {reset.label}
            </Link>
          )}
        </p>
        {/* قائمة طويلة (أصناف الدليل): تتسحب وحدها في الحاسوب، والعمود يقعد قصير */}
        <ul className="grid gap-0.5 lg:max-h-[30rem] lg:overflow-y-auto lg:overscroll-contain lg:pe-1">
          <li>
            <Link href={listHref(path, state, { [itemParam]: '', partenaire: '' })} aria-current={current === '' ? 'true' : undefined} className={row(current === '')}>
              <Icon name="grid" className="size-5" />
              <span className="min-w-0 break-words">{w.all}</span>
              <span className={badge(current === '')}>{formatNumber(total)}</span>
            </Link>
          </li>
          {items.map((x) => (
            <li key={x.code}>
              <Link href={listHref(path, state, { [itemParam]: x.code, partenaire: '' })} aria-current={current === x.code ? 'true' : undefined} className={row(current === x.code)}>
                <Icon name={iconOf(x.icon)} className="size-5" />
                <span className="min-w-0 break-words">{x.label}</span>
                <span className={badge(current === x.code)}>{formatNumber(x.count)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
