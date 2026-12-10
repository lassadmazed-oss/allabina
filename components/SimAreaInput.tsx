'use client'

import { useEffect, useRef, useState } from 'react'
import { formatQuantity } from '@/lib/format'
import '@/styles/v4/sim-legacy.css'

/** الشريط يغطّي المساحات العادية؛ ما فوقها (عمارة، مشروع كبير) يتكتب في الخانة */
const SLIDE_MIN = 40
const SLIDE_MAX = 400

/**
 * المساحة في المحاكي (الهويّة الصفراء، 05/12/2026): «عجبتني l'expérience» — من ملفّ صاحب المشروع: الرقم كبير
 * في حبّة فحمية، شريط يتجبد، وأمثلة بضغطة. الخانة (name="area") تبقى هي اللي تتبعث في العنوان (GET): بلا جافاسكريبت
 * الخانة وحدها تخدم كيف قبل، والشريط والأمثلة يبدّلوها برك.
 */
export default function SimAreaInput({
  id,
  name,
  label,
  hint,
  exact,
  unit,
  min,
  max,
  presets,
  listId,
  defaultValue,
}: {
  id: string
  name: string
  label: string
  hint: string
  /** «أو اكتب المساحة بالضبط» */
  exact: string
  unit: string
  min: number
  max: number
  presets: readonly number[]
  listId: string
  defaultValue: string
}) {
  const [value, setValue] = useState(defaultValue)
  const field = useRef<HTMLInputElement>(null)
  // الشريط والأمثلة يبدّلو الخانة من غير ما تكتب فيها: نعلمو النموذج (ملخّص المشروع، SimSummary) بعد كلّ تبديلة
  useEffect(() => {
    field.current?.dispatchEvent(new Event('sim:change', { bubbles: true }))
  }, [value])
  const n = Number(value.replace(',', '.'))
  const ok = value.trim() !== '' && Number.isFinite(n) && n > 0
  const slide = ok ? Math.min(SLIDE_MAX, Math.max(SLIDE_MIN, Math.round(n))) : 120

  return (
    <div className="sim-area">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-semibold text-ink">
          {label}
        </label>
        <output htmlFor={id} className="sim-area-value" aria-live="polite">
          <span className="num">{ok ? formatQuantity(n) : '0'}</span>
          <span className="text-xs font-bold">{unit}</span>
        </output>
      </div>
      <input
        type="range"
        min={SLIDE_MIN}
        max={SLIDE_MAX}
        step={5}
        value={slide}
        onChange={(e) => setValue(e.target.value)}
        aria-label={label}
        className="sim-range mt-4"
      />
      <div className="mt-1.5 flex justify-between text-[11px] text-muted" aria-hidden="true">
        <span className="num">{formatQuantity(SLIDE_MIN)}</span>
        <span className="num">{formatQuantity(SLIDE_MAX)}</span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {presets.map((p) => (
          <button key={p} type="button" aria-pressed={ok && n === p} onClick={() => setValue(String(p))} className="sim-preset">
            <span className="num">{formatQuantity(p)}</span>
          </button>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="text-xs text-muted">{exact}</span>
        <span className="flex items-center gap-1.5">
          <input
            ref={field}
            id={id}
            name={name}
            type="number"
            dir="ltr"
            required
            min={min}
            max={max}
            step="any"
            list={listId}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="ui-input num w-32"
          />
          <span className="text-sm font-semibold text-ink-soft">{unit}</span>
        </span>
        <datalist id={listId}>
          {presets.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
      </div>
      <p className="mt-1.5 text-xs leading-6 text-muted">{hint}</p>
    </div>
  )
}
