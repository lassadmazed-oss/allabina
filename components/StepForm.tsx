'use client'

import Link from 'next/link'
import { Children, useRef, useState } from 'react'
import Icon from '@/components/Icon'
import { btnGhost, btnGold, btnPrimary } from '@/components/ui'
import '@/styles/v4/sim-legacy.css'
import { formatQuantity } from '@/lib/format'

export type WizardStepDef = {
  id: string
  label: string
  /** أسماء الحقول الواجبة داخل هذه الخطوة قبل التقدّم */
  required?: readonly string[]
  /** هل الخطوة اختيارية (يظهر «تخطّي» مكان «التالي» إن كانت فارغة) */
  optional?: boolean
}

export type WizardLabels = {
  back: string
  next: string
  skip: string
  submit: string
}

/**
 * معالج خطوات تفاعلي خفيف: يعرض خطوة واحدة في كلّ شاشة، مع إبقاء كلّ الحقول داخل `<form>`
 * حتّى تُبعث المعطيات كاملة في GET بلا ضياع، وتبقى الصفحة صالحة حتّى بلا جافاسكريبت.
 */
export default function StepForm({
  steps,
  labels,
  cancelHref,
  cancelLabel,
  submitTone = 'gold',
  children,
}: {
  steps: readonly WizardStepDef[]
  labels: WizardLabels
  cancelHref?: string
  cancelLabel?: string
  submitTone?: 'gold' | 'primary'
  children: React.ReactNode
}) {
  const panes = Children.toArray(children)
  const total = Math.min(steps.length, panes.length)
  const [index, setIndex] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const paneRefs = useRef<(HTMLDivElement | null)[]>([])

  const validateStep = (stepIdx: number): boolean => {
    const def = steps[stepIdx]
    const pane = paneRefs.current[stepIdx]
    if (!pane || !def?.required?.length) return true
    for (const name of def.required) {
      const fields = Array.from(pane.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(`[name="${name}"]`))
      if (fields.length === 0) continue
      const first = fields[0]
      if (!first.checkValidity()) {
        first.reportValidity()
        first.focus()
        return false
      }
    }
    return true
  }

  const goTo = (target: number) => {
    const clamped = Math.max(0, Math.min(total - 1, target))
    if (clamped > index) {
      for (let i = index; i < clamped; i++) {
        if (!validateStep(i)) return
      }
    }
    setIndex(clamped)
    window.scrollTo({ top: 0, left: 0, behavior: 'smooth' })
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Enter') return
    const target = e.target as HTMLElement | null
    if (!target) return
    const tag = target.tagName
    if (tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'A') return
    if (index < total - 1) {
      e.preventDefault()
      goTo(index + 1)
    }
  }

  const isFirst = index === 0
  const isLast = index === total - 1
  const pct = total > 1 ? Math.round(((index + 1) / total) * 100) : 100

  return (
    <div ref={rootRef} onKeyDown={onKeyDown} className="wiz-shell rounded-3xl border border-line bg-surface p-5 shadow-[var(--shadow-sm)] sm:p-7">
      {/* شريط التقدّم والخطوات المصغّرة */}
      {total > 1 && (
        <div className="mb-6">
          <div className="flex items-center justify-between gap-3">
            <ol className="flex flex-wrap items-center gap-1.5" aria-label="steps">
              {steps.slice(0, total).map((s, i) => {
                const done = i < index
                const active = i === index
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => goTo(i)}
                      aria-current={active ? 'step' : undefined}
                      className={`wiz-pill ${active ? 'wiz-pill-on' : done ? 'wiz-pill-done' : ''}`}
                    >
                      <span className="wiz-pill-dot num">
                        {done ? <Icon name="check" className="size-3" /> : formatQuantity(i + 1)}
                      </span>
                      <span className={active ? 'inline' : 'hidden sm:inline'}>{s.label}</span>
                    </button>
                  </li>
                )
              })}
            </ol>
            <span className="num shrink-0 text-xs font-bold text-muted" dir="ltr">
              {index + 1} / {total}
            </span>
          </div>
          <div className="wiz-track mt-3" aria-hidden="true">
            <div className="wiz-bar" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}

      {/* محتوى الخطوات: خطوة واحدة ظاهرة، والبقية مخفيّة في الـDOM لحفظ القيم */}
      <div className="min-h-[10rem]">
        {panes.slice(0, total).map((pane, i) => (
          <div
            key={steps[i]?.id ?? i}
            ref={(el) => {
              paneRefs.current[i] = el
            }}
            hidden={i !== index}
            className={i === index ? 'wiz-pane' : undefined}
          >
            {pane}
          </div>
        ))}
      </div>

      {/* أزرار التنقّل بين الخطوات */}
      <div className="mt-7 flex flex-wrap items-center justify-between gap-2.5 border-t border-line pt-5">
        <div className="flex items-center gap-2">
          {!isFirst ? (
            <button type="button" onClick={() => goTo(index - 1)} className={`${btnGhost} min-h-12 gap-1.5 px-4`}>
              <Icon name="back" className="size-4 rtl:-scale-x-100" />
              {labels.back}
            </button>
          ) : cancelHref && cancelLabel ? (
            <Link href={cancelHref} className={`${btnGhost} min-h-12 px-4`}>
              {cancelLabel}
            </Link>
          ) : (
            <span />
          )}
        </div>

        <div className="flex items-center gap-2">
          {!isLast && steps[index]?.optional && (
            <button type="button" onClick={() => goTo(index + 1)} className="min-h-12 rounded-xl px-3 text-sm font-semibold text-muted transition hover:text-ink">
              {labels.skip}
            </button>
          )}
          {!isLast ? (
            <button
              key="wiz-next"
              type="button"
              onClick={(e) => {
                e.preventDefault()
                goTo(index + 1)
              }}
              className={`${btnPrimary} min-h-12 gap-1.5 px-6`}
            >
              {labels.next}
              <Icon name="chevron" className="size-4 rtl:-scale-x-100" />
            </button>
          ) : (
            <button key="wiz-submit" type="submit" className={`${submitTone === 'gold' ? btnGold : btnPrimary} min-h-12 gap-1.5 px-6 text-base`}>
              {labels.submit}
              <Icon name="chevron" className="size-4 rtl:-scale-x-100" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/**
 * أزرار اختصار سريعة تملأ خانة رقمية بضغطة واحدة (المساحة، الطوابق، الميزانية، الطول).
 */
export function QuickChips({
  targetId,
  options,
}: {
  targetId: string
  options: readonly { value: string; label: string }[]
}) {
  const [picked, setPicked] = useState<string | null>(null)
  const apply = (value: string) => {
    const el = document.getElementById(targetId) as HTMLInputElement | null
    if (!el) return
    el.value = value
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
    setPicked(value)
  }
  return (
    <div className="mt-2.5 flex flex-wrap gap-2">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => apply(opt.value)}
          aria-pressed={picked === opt.value}
          className="sim-preset num"
        >
          {opt.label}
        </button>
      ))}
    </div>
  )
}
