'use client'

import { useMemo, useRef, useState } from 'react'

/**
 * سطور طلب السلعة (11/12/2026، صاحب المشروع: «الشاف ينجم يختار السلعة من قائمة فيها برشا، وإذا حاجة موش موجودة في
 * القائمة يكتبها بيدو»). كلّ سطر: السلعة (القائمة تقترح وهو يكتب، والمكتوب باليد يقعد كيما هو)، الكمّية والوحدة.
 * كي يختار سلعة من القائمة والوحدة فارغة، الوحدة تتعمّر وحدها. الخادم يعاود يقرا كلّ شيء (`parseNeedLines`).
 */

export type NeedRowInput = { label: string; qty: string; unit: string }
type Row = NeedRowInput & { key: number }

const norm = (s: string): string => s.replace(/\s+/g, ' ').trim().toLocaleLowerCase('fr')

export default function NeedLinesEditor({
  catalogue,
  units,
  initial,
  texts,
}: {
  catalogue: { name: string; unit: string }[]
  units: { code: string; label: string }[]
  initial: NeedRowInput[]
  texts: { item: string; qty: string; unit: string; noUnit: string; add: string; remove: string }
}) {
  const seq = useRef(0)
  const make = (r: NeedRowInput): Row => ({ ...r, key: seq.current++ })
  const blank = (): Row => make({ label: '', qty: '', unit: '' })
  const [rows, setRows] = useState<Row[]>(() => (initial.length > 0 ? initial.map(make) : [blank(), blank(), blank()]))
  const unitOf = useMemo(() => new Map(catalogue.map((c) => [norm(c.name), c.unit])), [catalogue])

  const set = (key: number, patch: Partial<NeedRowInput>) =>
    setRows((list) =>
      list.map((r) => {
        if (r.key !== key) return r
        const next = { ...r, ...patch }
        if (patch.label !== undefined && !r.unit) {
          const unit = unitOf.get(norm(patch.label))
          if (unit) next.unit = unit
        }
        return next
      }),
    )

  return (
    <div className="grid gap-2">
      <datalist id="need-catalogue">
        {catalogue.map((c) => (
          <option key={c.name} value={c.name} />
        ))}
      </datalist>
      <ol id="need-lines" className="grid gap-2">
        {rows.map((r, i) => (
          <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 rounded-lg border border-line p-2 sm:grid-cols-[minmax(0,1fr)_7rem_9rem_auto] sm:border-0 sm:p-0">
            <input
              name="line_label"
              list="need-catalogue"
              value={r.label}
              onChange={(e) => set(r.key, { label: e.target.value })}
              maxLength={200}
              autoComplete="off"
              placeholder={texts.item}
              aria-label={`${texts.item} ${i + 1}`}
              className="ui-input col-span-3 min-h-11 sm:col-span-1"
            />
            <input
              name="line_qty"
              value={r.qty}
              onChange={(e) => set(r.key, { qty: e.target.value })}
              inputMode="decimal"
              dir="ltr"
              maxLength={12}
              placeholder={texts.qty}
              aria-label={`${texts.qty} ${i + 1}`}
              className="ui-input num min-h-11"
            />
            <select name="line_unit" value={r.unit} onChange={(e) => set(r.key, { unit: e.target.value })} aria-label={`${texts.unit} ${i + 1}`} className="ui-input min-h-11">
              <option value="">
                {texts.unit} {texts.noUnit}
              </option>
              {units.map((u) => (
                <option key={u.code} value={u.code}>
                  {u.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setRows((list) => (list.length > 1 ? list.filter((x) => x.key !== r.key) : list))}
              disabled={rows.length === 1}
              aria-label={`${texts.remove} ${i + 1}`}
              title={texts.remove}
              className="min-h-11 min-w-11 rounded-md border border-line text-lg text-muted hover:text-danger disabled:opacity-40"
            >
              ×
            </button>
          </li>
        ))}
      </ol>
      <div>
        <button id="need-add-line" type="button" onClick={() => setRows((list) => (list.length < 40 ? [...list, blank()] : list))} className="min-h-11 rounded-md border border-dashed border-line px-4 text-sm font-semibold text-brand">
          + {texts.add}
        </button>
      </div>
    </div>
  )
}
