'use client'

import type { CSSProperties, ReactNode } from 'react'
import { ExactInput } from '@/components/ds/wizard/fields'
import { Ic3d, Ico, v } from '@/components/ds/light'

/**
 * قطع المحاكي سؤال بسؤال (components/ds/wizard/SimWizard.tsx، owner 08/12/2026): البطاقات الكبار اللي تتضغط (`sx-opt`،
 * كيما «شنوّة تبني؟ دار / فيلا / دوبلكس» متاع الحاسبة الصغيرة: المختارة فحمية)، الرقم اللي يبدا فارغ (`sx-num`: لا 120 م²
 * محطوطة)، والمراحل فوق (`sx-top`: المشروع · الهيكل · التجهيز · التشطيب، كلّ واحدة تتعبّى سؤال بسؤال).
 * السؤال نفسو عنوان الخطوة (h2)؛ الخانات تتسمّى بيه (`labelledBy`).
 */

export type SxOpt = { v: string; t: ReactNode; s?: ReactNode; badge?: ReactNode; ic?: string }

/** بطاقات الاختيار: جواب واحد (`value`)، ولّا برشا (`values`، multi). ما فمّا حتّى واحدة مختارة قبل ما يجاوب */
export function Choices({
  id,
  name = id,
  labelledBy,
  legend,
  options,
  value = null,
  values,
  cols = 2,
  size = 'md',
  onPick,
}: {
  id: string
  name?: string
  /** عنوان الخطوة اللي يسمّي السؤال */
  labelledBy?: string
  /** سؤالين في خطوة: كلّ واحد بعنوانو الصغير */
  legend?: ReactNode
  options: SxOpt[]
  value?: string | null
  values?: string[]
  cols?: number
  /** `sm`: كبسولات (الطوابق) */
  size?: 'sm' | 'md'
  onPick: (v: string, checked: boolean) => void
}) {
  const multi = values !== undefined
  const on = (x: string) => (multi ? values.includes(x) : value === x)
  return (
    <fieldset className={`sx-q${size === 'sm' ? ' sx-q--sm' : ''}`} data-q={id} aria-labelledby={legend ? undefined : labelledBy}>
      {legend && <legend className="sx-legend">{legend}</legend>}
      {/* with a line under each answer: one answer per row on a phone (two narrow columns wrap it twice as tall) */}
      <div className={`sx-opts${size !== 'sm' && options.some((o) => o.s) ? ' sx-opts--rows' : ''}`} style={v({ '--cols': cols, '--cols-sm': size === 'sm' ? cols : Math.min(cols, 2) }) as CSSProperties}>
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
            {o.s && <span className="sx-opt-s">{o.s}</span>}
            <span className="sx-tick" aria-hidden="true">
              <Ico id="check" className="i" />
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

const group = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')

/**
 * الرقم (المساحة، طول السور): خانة كبيرة فارغة في الأوّل، والمسطرة تحتها. الكتابة تقبل حدود القاعدة (`hardMin`/`hardMax`)
 * — دار 1000 م² ما تتقصّش بحدّ المسطرة. فارغ = ما جاوبش (`null`).
 */
export function NumberQ({
  id,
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
  labelledBy: string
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
  return (
    <div className={`sx-num${value === null ? ' is-empty' : ''}`} data-q={id}>
      <span className="sx-num-in">
        <ExactInput
          id={`q-${id}`}
          data-exact={id}
          min={hardMin}
          max={hardMax}
          value={value}
          onLive={(n) => onChange(n)}
          onCommit={(n) => onChange(n)}
          {...({ 'aria-labelledby': labelledBy, 'aria-describedby': describedBy, placeholder } as object)}
        />
        <span className="sx-unit">{unit}</span>
      </span>
      <input
        type="range"
        className="sx-range"
        id={`qr-${id}`}
        min={min}
        max={max}
        step={step}
        value={cv}
        aria-labelledby={labelledBy}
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
    </div>
  )
}

/** قائمة الولاية: كبيرة، بأيقونة البلاصة، تتسمّى بالسؤال */
export function PickList({ id, labelledBy, value, options, placeholder, onChange }: { id: string; labelledBy: string; value: string; options: { code: string; name: string }[]; placeholder: string; onChange: (v: string) => void }) {
  return (
    <span className="sx-sel" data-q={id}>
      <Ico id="pin" className="ico" />
      <select id={`q-${id}`} value={value} aria-labelledby={labelledBy} onChange={(e) => onChange(e.target.value)}>
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o.code} value={o.code}>
            {o.name}
          </option>
        ))}
      </select>
      <Ico id="chev" className="i" />
    </span>
  )
}

/**
 * المراحل فوق: «المشروع 3 / 14» و«3 / 14» على جنب، والخطّ متاع كلّ مرحلة يتعبّى سؤال بسؤال. مرحلة وصلتلها تتفتح بضغطة (أوّل سؤال فيها).
 * `groups[i].first`: رقم أوّل سؤال فيها، `count`: قدّاش من سؤال.
 */
export function StepBar({ groups, at, total, reach, onGo, label, word }: { groups: { label: string; first: number; count: number }[]; at: number; total: number; reach: number; onGo: (i: number) => void; label: string; word: string }) {
  const here = groups.findIndex((g) => at >= g.first && at < g.first + g.count)
  return (
    <div className="sx-top">
      <ol className="sx-groups" aria-label={label}>
        {groups.map((g, i) => {
          const fill = at >= g.first + g.count ? 100 : at < g.first ? 0 : ((at - g.first + 1) / g.count) * 100
          return (
            <li key={g.label} className={i === here ? 'is-on' : i < here ? 'is-done' : undefined} style={v({ '--n': g.count }) as CSSProperties}>
              <button type="button" data-group={i} disabled={g.first > reach} aria-current={i === here ? 'step' : undefined} onClick={() => onGo(g.first)}>
                <span className="sx-track" aria-hidden="true">
                  <i style={{ width: `${fill}%` }} />
                </span>
                <span className="sx-g">{g.label}</span>
              </button>
            </li>
          )
        })}
      </ol>
      <span className="sx-count">
        <span className="sr-only">{word} </span>
        <bdi dir="ltr">
          {at + 1} / {total}
        </bdi>
      </span>
    </div>
  )
}
