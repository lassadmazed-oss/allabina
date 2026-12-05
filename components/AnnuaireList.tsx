'use client'

import Link from 'next/link'
import { fold } from '@/lib/search-fold'
import { useMemo, useState } from 'react'
import Icon from '@/components/Icon'
import { btnGhost } from '@/components/ui'

export type AnnuaireCard = {
  id: string
  name: string
  badge: string | null
  cat: string
  /** «صفاقس · ساقية الزيت، طريق تونس كم 13» — الأرقام معزولة من الخادم */
  place: string | null
  /** جهات الحاسبة (`directoryRegions`): وحدة عادةً، وزوز لشركة في جرجيس وجربة */
  regions: string[]
  /** صفحة الشريك كي الشركة ولّات شريك ظاهر */
  partnerHref: string | null
  waHref: string
}

type Option = { code: string; label: string }

/**
 * «دليل الشركات»: الفلترة في المتصفّح (الصفحة مخبّية وما تقراش العنوان)، 30-40 شركة برك. لا تليفون ولا سوم:
 * «اطلب عن طريق اللّبنة» يفتح واتساب الشركة (اللّبنة) باسم الشركة المطلوبة.
 */
export default function AnnuaireList({
  cards,
  cats,
  regions,
  text,
}: {
  cards: AnnuaireCard[]
  cats: Option[]
  regions: Option[]
  text: { all: string; category: string; region: string; search: string; partner: string; page: string; ask: string; empty: string; count: string }
}) {
  const [cat, setCat] = useState('')
  const [region, setRegion] = useState('')
  // ملفّو: بحث بالاسم (قرار صاحب المشروع بعد أوديت 05/12/2026) — الاسم والنشاط، بلا فرق حروف كبار وصغار ولا علامات
  const [query, setQuery] = useState('')
  const needle = fold(query)
  const shown = useMemo(
    () => cards.filter((c) => (!cat || c.cat === cat) && (!region || c.regions.includes(region)) && (!needle || fold(`${c.name} ${c.badge ?? ''}`).includes(needle))),
    [cards, cat, region, needle]
  )
  const catLabel = (code: string) => cats.find((c) => c.code === code)?.label ?? ''
  const chip = (active: boolean) =>
    `inline-flex min-h-10 items-center rounded-full border px-3.5 text-sm font-semibold ${active ? 'border-brand bg-brand text-white' : 'border-line bg-surface text-ink hover:border-brand'}`

  return (
    <div id="annuaire-list">
      <label className="mb-3 flex max-w-md flex-col gap-1 text-sm">
        <span className="font-semibold text-ink-soft">{text.search}</span>
        <input id="annuaire-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" className="ui-input" />
      </label>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={text.category}>
        <button type="button" className={chip(!cat)} aria-pressed={!cat} onClick={() => setCat('')}>
          {text.all}
        </button>
        {cats.map((c) => (
          <button key={c.code} type="button" id={`annuaire-cat-${c.code}`} className={chip(cat === c.code)} aria-pressed={cat === c.code} onClick={() => setCat(c.code)}>
            {c.label}
          </button>
        ))}
      </div>
      {regions.length > 1 && (
        <label className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold text-ink-soft">{text.region}</span>
          <select id="annuaire-region" value={region} onChange={(e) => setRegion(e.target.value)} className="min-h-10 rounded-lg border border-line bg-surface px-3 text-sm">
            <option value="">{text.all}</option>
            {regions.map((r) => (
              <option key={r.code} value={r.code}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
      )}

      <p className="mt-4 text-sm text-muted" aria-live="polite">
        <span className="num font-bold text-ink">{shown.length}</span> {text.count}
      </p>

      {shown.length === 0 ? (
        <p className="mt-4 rounded-xl border border-line bg-surface px-4 py-6 text-center text-ink-soft">{text.empty}</p>
      ) : (
        <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((c) => (
            <li key={c.id} className="flex flex-col rounded-2xl border border-line bg-surface p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-[11px] font-semibold text-ink-soft">{catLabel(c.cat)}</span>
                {c.partnerHref && <span className="rounded-full bg-gold-soft px-2.5 py-0.5 text-[11px] font-bold text-ink">{text.partner}</span>}
              </div>
              <h2 className="display mt-2 text-lg font-bold text-brand-deep">{c.name}</h2>
              {c.badge && <p className="mt-1 text-sm leading-6 text-ink">{c.badge}</p>}
              {c.place && (
                <p className="mt-2 flex gap-1.5 text-xs leading-5 text-muted">
                  <Icon name="pin" className="mt-0.5 size-4 shrink-0" />
                  <span>{c.place}</span>
                </p>
              )}
              <div className="mt-auto flex flex-wrap gap-2 pt-4">
                <a href={c.waHref} target="_blank" rel="noopener noreferrer" className={`${btnGhost} min-h-11 gap-2 text-sm`}>
                  <Icon name="chat" className="size-5" />
                  {text.ask}
                </a>
                {c.partnerHref && (
                  <Link href={c.partnerHref} className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-brand underline underline-offset-4">
                    {text.page}
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
