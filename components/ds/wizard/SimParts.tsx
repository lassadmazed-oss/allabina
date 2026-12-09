'use client'

import type { CSSProperties, ReactNode } from 'react'
import { ExactInput } from '@/components/ds/wizard/fields'
import { Ic3d, Ico, v } from '@/components/ds/light'

/**
 * قطع المحاكي في 7 خطوات (components/ds/wizard/SimWizard.tsx، owner 08/12/2026: «chopped into many steps, next next next,
 * simple»): البطاقات اللي تتضغط (`sx-opt`، المختارة فحمية)، الرقم اللي يبدا فارغ في سطر واحد مع المسطرة (`sx-num`: لا 120 م²
 * محطوطة)، الطوابق بـ− N + (موش عشرة كبسولات)، والخطّ الرقيق الوحيد فوق («الخطوة 3 من 7»).
 * كلّ خطوة فيها زوز ولّا ثلاثة أسئلة: كلّ سؤال بعنوانو الصغير (`legend`).
 */

export type SxOpt = { v: string; t: ReactNode; s?: ReactNode; badge?: ReactNode; ic?: string; full?: ReactNode }

/**
 * بطاقات الاختيار: جواب واحد (`value`)، ولّا برشا (`values`). ما فمّا حتّى واحدة مختارة قبل ما يجاوب.
 * `dense`: البطاقة فيها الاسم برك، وشرح المختارة (ولّا اسمها الكامل) في سطر وحدو تحتها — باش ثلاثة أسئلة يدخلو في شاشة.
 */
export function Choices({
  id,
  name = id,
  labelledBy,
  legend,
  optional,
  options,
  value = null,
  values,
  cols = 2,
  size = 'md',
  dense = false,
  onPick,
}: {
  id: string
  name?: string
  /** سؤال وحدو في الخطوة: عنوانها يسمّيه */
  labelledBy?: string
  /** برشا أسئلة في خطوة: كلّ واحد بعنوانو الصغير */
  legend?: ReactNode
  /** «اختياري» حذا العنوان */
  optional?: string
  options: SxOpt[]
  value?: string | null
  values?: string[]
  cols?: number
  /** `sm`: كبسولات صغار */
  size?: 'sm' | 'md'
  dense?: boolean
  onPick: (v: string, checked: boolean) => void
}) {
  const multi = values !== undefined
  const on = (x: string) => (multi ? values.includes(x) : value === x)
  const chosen = !multi && dense ? options.find((o) => o.v === value) : undefined
  const rows = !dense && size !== 'sm' && options.some((o) => o.s)
  return (
    <fieldset className={`sx-q${size === 'sm' ? ' sx-q--sm' : ''}${dense ? ' sx-q--dense' : ''}`} data-q={id} aria-labelledby={legend ? undefined : labelledBy}>
      {legend && (
        <legend className="sx-legend">
          {legend}
          {optional && <small className="sx-opt-tag">{optional}</small>}
        </legend>
      )}
      {/* بشرح تحت كلّ جواب: جواب في السطر في التليفون (زوز أعمدة رقاق يطولوه مرّتين) */}
      <div className={`sx-opts${rows ? ' sx-opts--rows' : ''}`} style={v({ '--cols': cols, '--cols-sm': size === 'sm' || dense ? cols : Math.min(cols, 2) }) as CSSProperties}>
        {options.map((o) => (
          <label key={o.v} className={`sx-opt${on(o.v) ? ' is-on' : ''}${o.ic ? ' has-ic' : ''}`}>
            <input type={multi ? 'checkbox' : 'radio'} name={name} value={o.v} checked={on(o.v)} onChange={(e) => onPick(o.v, e.target.checked)} />
            {o.ic && (
              <span className="sx-opt-ic" aria-hidden="true">
                <Ic3d name={o.ic} size={40} />
              </span>
            )}
            <span className="sx-opt-t">
              {o.t}
              {o.badge && <span className="sx-badge">{o.badge}</span>}
            </span>
            {/* الاسم الكامل (القصير على البطاقة) لقارئ الشاشة */}
            {dense && o.full && <span className="sr-only"> · {o.full}</span>}
            {!dense && o.s && <span className="sx-opt-s">{o.s}</span>}
            <span className="sx-tick" aria-hidden="true">
              <Ico id="check" className="i" />
            </span>
          </label>
        ))}
      </div>
      {dense && (
        <p className="sx-chosen" aria-hidden="true">
          {chosen ? (chosen.full ?? chosen.s ?? '') : ''}
        </p>
      )}
    </fieldset>
  )
}

const group = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')

/**
 * الرقم (المساحة، طول السور): الخانة فارغة في الأوّل، والمسطرة في نفس السطر. الكتابة تقبل حدود القاعدة (`hardMin`/`hardMax`)
 * — دار 1000 م² ما تتقصّش بحدّ المسطرة. فارغ = ما جاوبش (`null`).
 */
export function NumberQ({
  id,
  label,
  labelledBy,
  describedBy,
  min,
  max,
  step,
  value,
  unit,
  placeholder,
  hardMin = min,
  hardMax = max,
  onChange,
}: {
  id: string
  /** عنوان السؤال الصغير (برشا أسئلة في خطوة) */
  label?: ReactNode
  labelledBy?: string
  describedBy?: string
  min: number
  max: number
  step: number
  value: number | null
  unit: string
  placeholder: string
  hardMin?: number
  hardMax?: number
  onChange: (n: number | null) => void
}) {
  const cv = value === null ? min : Math.min(max, Math.max(min, value))
  const p = value === null ? 0 : ((cv - min) / (max - min)) * 100
  const named = label ? `q-${id}-t` : labelledBy
  return (
    <div className={`sx-num${value === null ? ' is-empty' : ''}`} data-q={id}>
      {label && (
        <p className="sx-legend" id={`q-${id}-t`}>
          {label}
        </p>
      )}
      <div className="sx-num-row">
        <span className="sx-num-in">
          <ExactInput
            id={`q-${id}`}
            data-exact={id}
            min={hardMin}
            max={hardMax}
            value={value}
            onLive={(n) => onChange(n)}
            onCommit={(n) => onChange(n)}
            {...({ 'aria-labelledby': named, 'aria-describedby': describedBy, placeholder } as object)}
          />
          <span className="sx-unit">{unit}</span>
        </span>
        <span className="sx-num-r">
          <input
            type="range"
            className="sx-range"
            id={`qr-${id}`}
            min={min}
            max={max}
            step={step}
            value={cv}
            aria-labelledby={named}
            aria-valuetext={value === null ? '—' : `${value} ${unit}`}
            style={v({ '--p': `${p.toFixed(1)}%` }) as CSSProperties}
            onChange={(e) => onChange(Number(e.target.value))}
          />
          <span className="sx-ends" aria-hidden="true">
            <span>
              {group(min)} {unit}
            </span>
            <span>
              {group(max)} {unit}
            </span>
          </span>
        </span>
      </div>
    </div>
  )
}

/** الطوابق: − N + (فارغ في الأوّل: «اضغط +»). `label(n)`: «أرضي فقط»، «أرضي + 2» */
export function Stepper({ id, legend, value, min, max, label, less, more, empty, onChange }: { id: string; legend: ReactNode; value: number | null; min: number; max: number; label: (n: number) => ReactNode; less: string; more: string; empty: string; onChange: (n: number) => void }) {
  return (
    <fieldset className="sx-q sx-stepq" data-q={id}>
      <legend className="sx-legend">{legend}</legend>
      <div className={`sx-stepper${value === null ? ' is-empty' : ''}`}>
        <button type="button" className="sx-st-btn" data-less="" aria-label={less} disabled={value === null || value <= min} onClick={() => value !== null && onChange(Math.max(min, value - 1))}>
          <span aria-hidden="true">−</span>
        </button>
        <output className="sx-st-val" id={`q-${id}`} aria-live="polite">
          {value === null ? <span className="sx-st-empty">{empty}</span> : label(value)}
        </output>
        <button type="button" className="sx-st-btn" data-more="" aria-label={more} disabled={value !== null && value >= max} onClick={() => onChange(value === null ? min : Math.min(max, value + 1))}>
          <span aria-hidden="true">+</span>
        </button>
      </div>
    </fieldset>
  )
}

/** قائمة الولاية (القائمة الطويلة الوحيدة): كبيرة، بأيقونة البلاصة */
export function PickList({ id, label, labelledBy, value, options, placeholder, onChange }: { id: string; label?: ReactNode; labelledBy?: string; value: string; options: { code: string; name: string }[]; placeholder: string; onChange: (v: string) => void }) {
  const named = label ? `q-${id}-t` : labelledBy
  return (
    <div className="sx-pick">
      {label && (
        <p className="sx-legend" id={`q-${id}-t`}>
          {label}
        </p>
      )}
      <span className="sx-sel" data-q={id}>
        <Ico id="pin" className="ico" />
        <select id={`q-${id}`} value={value} aria-labelledby={named} onChange={(e) => onChange(e.target.value)}>
          <option value="">{placeholder}</option>
          {options.map((o) => (
            <option key={o.code} value={o.code}>
              {o.name}
            </option>
          ))}
        </select>
        <Ico id="chev" className="i" />
      </span>
    </div>
  )
}

/** الخطّ الرقيق الوحيد فوق: «الخطوة 3 من 7» (موش زوز مراحل فوق بعضهم) */
export function Progress({ at, total, word, of }: { at: number; total: number; word: string; of: string }) {
  const p = Math.round(((at + 1) / total) * 100)
  return (
    <div className="sx-prog">
      <p className="sx-prog-t">
        {word} <bdi>{at + 1}</bdi> {of} <bdi>{total}</bdi>
      </p>
      <span className="sx-prog-track" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={at + 1} aria-valuetext={`${word} ${at + 1} ${of} ${total}`}>
        <i style={{ width: `${p}%` }} />
      </span>
    </div>
  )
}
