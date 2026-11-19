'use client'

import { useState } from 'react'

/**
 * عدّاد بزرّين − / + لهاتف في الحضيرة: «قدّاش خدّام اليوم» يُكتب بإصبع واحد.
 * القيمة تبقى نصّاً في خانة عادية: النموذج يُرسَل كما هو، والخادم يفحص الرقم.
 */
export default function Counter({
  id,
  name,
  defaultValue = '',
  step = 1,
  minusLabel,
  plusLabel,
  ariaLabel,
}: {
  id: string
  name: string
  defaultValue?: string
  step?: number
  minusLabel: string
  plusLabel: string
  ariaLabel: string
}) {
  const [value, setValue] = useState(defaultValue)
  // من القيمة السابقة لا من لقطة الرسم: ضغطتان متتاليتان تزيدان اثنين
  const bump = (delta: number) =>
    setValue((previous) => {
      const current = Number.parseFloat(previous.replace(',', '.'))
      const next = Math.max(0, (Number.isFinite(current) ? current : 0) + delta)
      return next === 0 ? '' : String(Math.round(next * 100) / 100).replace('.', ',')
    })
  const btn = 'grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg border border-line-strong bg-surface text-xl font-bold text-brand transition hover:border-brand'
  return (
    <span className="flex items-center gap-1.5" dir="ltr">
      <button type="button" onClick={() => bump(-step)} aria-label={minusLabel} className={btn}>
        −
      </button>
      <input
        id={id}
        name={name}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        inputMode="decimal"
        autoComplete="off"
        aria-label={ariaLabel}
        placeholder="0"
        className="num h-11 w-16 min-w-0 rounded-lg border border-line-strong bg-surface px-2 text-center text-base font-bold text-ink focus:border-brand focus:outline-none"
      />
      <button type="button" onClick={() => bump(step)} aria-label={plusLabel} className={btn}>
        +
      </button>
    </span>
  )
}
