'use client'

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Ic3d, Ico, v } from '@/components/ds/light'

/**
 * خانات المعالجين (wizard.js في التصميم allabina-desing، 07/12/2026): نفس الوسوم ونفس الكلاسات اللي يكتبهم `R.*` —
 * البطاقات (`.opts`/`.opt`)، الكبسولات (`.pills`)، المفاتيح (`.tgls`)، المسطرة مع الرقم بالضبط (`.rng`)، القائمة (`.fld .sel`)
 * والخانة (`.inp`). التصميم يكتبهم بـinnerHTML؛ هنا React يرسمهم من الحالة، والحالة عند المعالج (SimWizard، PlanWizard).
 */

export type WzOpt = { v: string; t: ReactNode; s?: ReactNode; badge?: ReactNode; ic?: string }

/** السهم اللي يتبدّل (`arrow-swap`) في «التالي» و«شوف التقدير المفصّل» */
export const ArrowSwap = () => (
  <span className="arrow-swap" aria-hidden="true">
    <Ico id="arrow" className="i" />
    <Ico id="arrow" className="i" />
  </span>
)

/** «(اختياري)» حذا العنوان */
const OptNote = ({ text }: { text?: string }) => (text ? <span className="wz-opt-note">({text})</span> : null)

function Legend({ label, optional, sr }: { label?: ReactNode; optional?: string; sr: string }) {
  return label ? (
    <legend>
      {label}
      {optional && (
        <>
          {' '}
          <OptNote text={optional} />
        </>
      )}
    </legend>
  ) : (
    <legend className="sr-only">{sr}</legend>
  )
}

/** بطاقات الاختيار (راديو، ولّا خانات كي `multi`) */
export function WzCards({
  id,
  name = id,
  label,
  hint,
  cols = 3,
  options,
  value,
  multi = false,
  onPick,
  sr = 'اختيارات',
  className = '',
  bad = false,
  err,
}: {
  id: string
  name?: string
  label?: ReactNode
  hint?: ReactNode
  cols?: number
  options: WzOpt[]
  value: string | string[]
  multi?: boolean
  onPick: (v: string, checked: boolean) => void
  sr?: string
  className?: string
  /** لازم يختار (devis.html: `.wz-q.has-err` بالغلطة تحتها) */
  bad?: boolean
  err?: ReactNode
}) {
  const on = (x: string) => (multi ? (value as string[]).includes(x) : String(value) === x)
  return (
    <fieldset className={`wz-q${bad ? ' has-err' : ''}`} data-q={id} aria-describedby={err ? `err-${id}` : undefined}>
      <Legend label={label} sr={sr} />
      {hint && <p className="wz-hint">{hint}</p>}
      <div className={`opts ${className}`.trim()} style={v({ '--cols': cols })}>
        {options.map((o) => (
          <label key={o.v} className={`opt${multi ? ' opt--multi' : ''}`}>
            <input type={multi ? 'checkbox' : 'radio'} name={name} value={o.v} checked={on(o.v)} onChange={(e) => onPick(o.v, e.target.checked)} />
            <span className="opt-box">
              {o.ic && (
                <span className="opt-ic">
                  <Ic3d name={o.ic} size={48} />
                </span>
              )}
              <span className="opt-t">{o.t}</span>
              {o.s && <span className="opt-s">{o.s}</span>}
              {o.badge && <span className="opt-badge">{o.badge}</span>}
              <span className="opt-check">
                <Ico id="check" className="i" />
              </span>
            </span>
          </label>
        ))}
      </div>
      {err && (
        <p className="wz-err" id={`err-${id}`}>
          <Ico id="close" className="i" />
          {err}
        </p>
      )}
    </fieldset>
  )
}

/** الكبسولات (الطوابق، العلو…) */
export function WzPills({ id, name = id, label, options, value, onPick, sr = 'اختيارات' }: { id: string; name?: string; label?: ReactNode; options: WzOpt[]; value: string; onPick: (v: string) => void; sr?: string }) {
  return (
    <fieldset className="wz-q" data-q={id}>
      <Legend label={label} sr={sr} />
      <div className="pills">
        {options.map((o) => (
          <label key={o.v} className="pill">
            <input type="radio" name={name} value={o.v} checked={String(value) === o.v} onChange={() => onPick(o.v)} />
            <span>{o.t}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export type WzToggle = { name: string; t: ReactNode; s?: ReactNode; badge?: ReactNode; ico?: string; on: boolean }

/** المفاتيح («زيد على مشروعك») */
export function WzToggles({ label, items, onToggle, sr = 'اختيارات' }: { label?: ReactNode; items: WzToggle[]; onToggle: (name: string, on: boolean) => void; sr?: string }) {
  return (
    <fieldset className="wz-q">
      <Legend label={label} sr={sr} />
      <div className="tgls">
        {items.map((it) => (
          <label key={it.name} className="tgl">
            {it.ico && (
              <span className="tgl-ic">
                <Ico id={it.ico} />
              </span>
            )}
            <span className="tgl-t">
              {it.t}
              {it.badge && (
                <span className="opt-badge">
                  <Ico id="star" className="i" />
                  {it.badge}
                </span>
              )}
              {it.s && <small>{it.s}</small>}
            </span>
            <input type="checkbox" role="switch" name={it.name} data-tg="" checked={it.on} onChange={(e) => onToggle(it.name, e.target.checked)} />
          </label>
        ))}
      </div>
    </fieldset>
  )
}

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))

/**
 * الرقم بالضبط: الكتابة عندها حالتها (ما تتقطعش ولا تفقد البلاصة كي القيمة تتبدّل)، والقيمة من برّا (المسطرة) تجي كي الخانة
 * موش مفتوحة. `onLive` في كلّ رقم صالح، `onCommit` كي يخرج من الخانة (فارغة ولّا غالطة = ترجع للقيمة).
 */
export function ExactInput({ id, min, max, step = 1, value, onLive, onCommit, ...rest }: { id: string; min: number; max: number; step?: number; value: number | null; onLive?: (n: number) => void; onCommit: (n: number | null) => void; 'data-exact'?: string }) {
  const [txt, setTxt] = useState(value === null ? '' : String(value))
  const focused = useRef(false)
  useEffect(() => {
    if (!focused.current) setTxt(value === null ? '' : String(value))
  }, [value])
  return (
    <input
      type="number"
      id={id}
      min={min}
      max={max}
      step={step}
      inputMode="numeric"
      value={txt}
      {...rest}
      onFocus={() => {
        focused.current = true
      }}
      onChange={(e) => {
        setTxt(e.target.value)
        const n = Number(e.target.value)
        if (e.target.value.trim() && Number.isFinite(n) && n >= min && n <= max) onLive?.(Math.round(n))
      }}
      onBlur={(e) => {
        focused.current = false
        const n = Math.round(Number(e.target.value))
        if (e.target.value.trim() && Number.isFinite(n) && n > 0) {
          const c = clamp(n, min, max)
          onCommit(c)
          setTxt(String(c))
        } else {
          onCommit(null)
          setTxt(value === null ? '' : String(value))
        }
      }}
    />
  )
}
const group = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')

/**
 * المسطرة والرقم بالضبط (`R.range`): المسطرة بين حدود التصميم، والرقم بالضبط يقبل حدود القاعدة (`hardMin`/`hardMax`)
 * — دار 1000 م² ما تتقصّش بحدّ المسطرة. القيمة الصحيحة تتبعث في خانة مخفية (`name`).
 */
export function WzRange({
  id,
  name,
  label,
  min,
  max,
  step,
  value,
  unit,
  unitOf = () => unit,
  exact,
  hardMin = min,
  hardMax = max,
  onChange,
}: {
  id: string
  name?: string
  label: ReactNode
  min: number
  max: number
  step: number
  value: number
  unit: string
  unitOf?: (v: number) => string
  exact?: ReactNode
  hardMin?: number
  hardMax?: number
  onChange: (v: number) => void
}) {
  const cv = clamp(value, min, max)
  const p = (((cv - min) / (max - min)) * 100).toFixed(1)
  return (
    <div className="wz-q" data-q={id}>
      <label className="wz-label" htmlFor={`q-${id}`}>
        {label}
      </label>
      <div className="rng">
        <div className="rng-top">
          <span className="rng-val">
            <bdi data-rv={id}>{group(value)}</bdi> <small data-ru={id}>{unitOf(value)}</small>
          </span>
        </div>
        <input type="range" id={`q-${id}`} min={min} max={max} step={step} value={cv} style={v({ '--p': `${p}%` }) as CSSProperties} aria-valuetext={`${value} ${unitOf(value)}`} onChange={(e) => onChange(Number(e.target.value))} />
        <div className="rng-ends" aria-hidden="true">
          <span>
            {group(min)} {unitOf(min)}
          </span>
          <span>
            {group(max)} {unitOf(max)}
          </span>
        </div>
        {exact && (
          <div className="rng-exact">
            <label htmlFor={`qx-${id}`}>{exact}</label>
            <span className="num-in">
              <ExactInput id={`qx-${id}`} data-exact={id} min={hardMin} max={hardMax} value={value} onLive={(n) => {
                  if (n >= min) onChange(n)
                }}
                onCommit={(n) => {
                  if (n !== null) onChange(n)
                }}
              />
              <span>{unit}</span>
            </span>
          </div>
        )}
      </div>
      {name && <input type="hidden" name={name} value={value} />}
    </div>
  )
}

/** القائمة بأيقونة البلاصة (`R.wilaya`) — بالغلطة تحتها كي تكون لازمة */
export function WzSelect({
  id,
  name = id,
  label,
  value,
  options,
  placeholder,
  required = false,
  err,
  bad = false,
  onChange,
}: {
  id: string
  name?: string
  label: ReactNode
  value: string
  options: { code: string; name: string }[]
  placeholder: string
  required?: boolean
  err?: ReactNode
  bad?: boolean
  onChange: (v: string) => void
}) {
  return (
    <div className={`wz-q${bad ? ' has-err' : ''}`} data-q={id}>
      <label className="wz-label" htmlFor={`q-${id}`}>
        {label}
      </label>
      <span className="fld">
        <Ico id="pin" className="ico ico-lead" />
        <select className="sel" id={`q-${id}`} name={name} value={value} required={required} aria-invalid={bad || undefined} aria-describedby={err ? `err-${id}` : undefined} onChange={(e) => onChange(e.target.value)}>
          <option value="">{placeholder}</option>
          {options.map((o) => (
            <option key={o.code} value={o.code}>
              {o.name}
            </option>
          ))}
        </select>
        <Ico id="chev" className="i i-chev" />
      </span>
      {err && (
        <p className="wz-err" id={`err-${id}`}>
          <Ico id="close" className="i" />
          {err}
        </p>
      )}
    </div>
  )
}

/** خانة كتابة (`R.text`) */
export function WzText({ id, name = id, label, value, placeholder, optional, maxLength = 120, onChange }: { id: string; name?: string; label: ReactNode; value: string; placeholder?: string; optional?: string; maxLength?: number; onChange: (v: string) => void }) {
  return (
    <div className="wz-q" data-q={id}>
      <label className="wz-label" htmlFor={`q-${id}`}>
        {label}
        {optional && (
          <>
            {' '}
            <OptNote text={optional} />
          </>
        )}
      </label>
      <input className="inp" id={`q-${id}`} name={name} value={value} placeholder={placeholder} maxLength={maxLength} autoComplete="address-level2" onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

/** رأس خطوة فيها ركيزة (`wz-pane-head`): الرقم، العنوان والمبلغ */
export function PaneHead({ n, title, amount }: { n: number; title: ReactNode; amount?: ReactNode }) {
  return (
    <div className="wz-pane-head">
      <span className="wz-pane-n">0{n}</span>
      <h2>{title}</h2>
      {amount !== undefined && <span className="wz-amt">{amount}</span>}
    </div>
  )
}

/** رأس خطوة بلا ركيزة (`wz-pane-title`) */
export function PaneTitle({ title, lead }: { title: ReactNode; lead?: ReactNode }) {
  return (
    <div className="wz-pane-title">
      <h2>{title}</h2>
      {lead && <p>{lead}</p>}
    </div>
  )
}

/** مراحل المعطيات (`wz-top`): المراحل اللي فاتت تتفتح بضغطة، والعدّاد «2 / 4» */
export function WzTop({ steps, at, max, onGo, label }: { steps: string[]; at: number; max: number; onGo: (i: number) => void; label: string }) {
  return (
    <div className="wz-top">
      <ol className="wz-sub" aria-label={label} style={v({ '--n': steps.length, '--at': at })}>
        {steps.map((t, i) => (
          <li key={t} className={i === at ? 'is-on' : i < at ? 'is-done' : undefined}>
            <button type="button" data-step={i} disabled={i > max} aria-current={i === at ? 'step' : undefined} onClick={() => onGo(i)}>
              <b>{i + 1}</b>
              <span>{t}</span>
            </button>
          </li>
        ))}
      </ol>
      <span className="wz-count">
        <b>{at + 1}</b> / {steps.length}
      </span>
    </div>
  )
}
