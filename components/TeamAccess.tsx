'use client'

import { useEffect, useRef, useState } from 'react'
import { btnDanger, btnGhost, btnPrimary, btnSmall } from '@/components/ui'
import { closeAdminAction } from '@/lib/actions/team'
import { saveTeamMemberAction, setUserStatusAction } from '@/lib/actions/users'
import { sectionState, type SectionState } from '@/lib/rights'

export type TeamRoleOption = { code: string; name: string; codes: string[] }
export type TeamSectionOption = { key: string; label: string; codes: string[] }
export type TeamAccessLabels = {
  custom: string
  customHint: string
  partial: string
  nothing: string
  gives: string
  save: string
  details: string
  generalNoCustom: string
  change: string
  fold: string
  remove: string
  removeHint: string
  suspend: string
  reactivate: string
}

const chip = (on: boolean) =>
  `inline-flex min-h-9 shrink-0 snap-start cursor-pointer items-center rounded-full border px-3.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
    on ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface text-ink hover:bg-brand-soft'
  }`

/**
 * بطاقة العضو في صفحة الفريق، على طريقة مزاد (02/12/2026): زرّ لكلّ دور يعمّر الأقسام بنقرة، و«على القياس» تعلّم
 * فيها الأقسام وحدة بوحدة. «جزئي» = عندو بعض عمليات القسم (من بطاقة الصلاحيات): تقعد كيما هي ما لم تنقر عليها.
 * «سجّل» يتحلّ كي تبدّل حاجة.
 */
export default function TeamAccess({
  locale,
  userId,
  initialChoice,
  held,
  roles,
  sections,
  general,
  leave,
  detailsHref,
  labels,
}: {
  locale: string
  userId: string
  initialChoice: string
  held: string[]
  roles: TeamRoleOption[]
  sections: TeamSectionOption[]
  /** مدير عامّ: صلاحياتو كاملة، ما يتعملّوش «على القياس» (دورو ينجم يتبدّل) */
  general: boolean
  /** الخروج من الفريق: يرجع حساب عادي (جاء من حساب عادي)، ولّا يتوقّف / يرجع */
  leave: 'close' | 'suspend' | 'reactivate'
  detailsHref: string
  labels: TeamAccessLabels
}) {
  const heldSet = new Set(held)
  const initialStates = Object.fromEntries(sections.map((s) => [s.key, sectionState(heldSet, s.codes)])) as Record<string, SectionState>
  const [choice, setChoice] = useState(initialChoice)
  const [states, setStates] = useState<Record<string, SectionState>>(initialStates)

  const dirty = choice !== initialChoice || (choice === 'custom' && sections.some((s) => states[s.key] !== initialStates[s.key]))
  const role = roles.find((r) => r.code === choice)
  const summary = role
    ? sections
        .map((s) => ({ s, state: sectionState(new Set(role.codes), s.codes) }))
        .filter((x) => x.state !== 'none')
        .map((x) => (x.state === 'partial' ? `${x.s.label} (${labels.partial})` : x.s.label))
    : []

  // التليفون (02/12/2026، «حسّن في الانترفاس بتاع البورتابل»): البطاقة مطويّة على سطر — الدور توّا و«بدّل»؛
  // كي تتحلّ، الدور المختار يجي قدّام العين في سطر الأزرار اللي يتسحب على الجنب. في الشاشة الكبيرة ديما محلولة.
  const [open, setOpen] = useState(false)
  const chips = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (open) chips.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [open])
  const current = roles.find((r) => r.code === initialChoice)?.name ?? labels.custom

  const toggle = (key: string) =>
    setStates((prev) => ({ ...prev, [key]: prev[key] === 'full' ? 'none' : 'full' }))

  return (
    <>
    <div className="flex items-center justify-between gap-3 sm:hidden">
      <span className="min-w-0 truncate rounded-full bg-brand-soft px-3 py-1 text-sm font-semibold text-brand">{current}</span>
      <button
        id={`m-${userId}-open`}
        type="button"
        aria-expanded={open}
        aria-controls={`m-${userId}-form`}
        onClick={() => setOpen((v) => !v)}
        className={`${btnGhost} ${btnSmall} shrink-0`}
      >
        {open ? labels.fold : labels.change}
      </button>
    </div>
    <form id={`m-${userId}-form`} action={saveTeamMemberAction} className={`${open ? 'mt-3 grid' : 'hidden'} gap-3 sm:mt-0 sm:grid`}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="user_id" value={userId} />
      <input type="hidden" name="choice" value={choice} />
      <input type="hidden" name="to" value={leave === 'reactivate' ? 'active' : 'suspended'} />
      {choice === 'custom' &&
        sections.map((s) =>
          states[s.key] === 'full' ? (
            <input key={s.key} type="hidden" name="full" value={s.key} />
          ) : states[s.key] === 'partial' ? (
            <input key={s.key} type="hidden" name="keep" value={s.key} />
          ) : null,
        )}

      <div ref={chips} className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
        {roles.map((r) => (
          <button key={r.code} type="button" aria-pressed={choice === r.code} onClick={() => setChoice(r.code)} className={chip(choice === r.code)}>
            {r.name}
          </button>
        ))}
        <button
          id={`m-${userId}-custom`}
          type="button"
          aria-pressed={choice === 'custom'}
          disabled={general}
          title={general ? labels.generalNoCustom : undefined}
          onClick={() => setChoice('custom')}
          className={chip(choice === 'custom')}
        >
          {labels.custom}
        </button>
      </div>

      {choice === 'custom' ? (
        <>
          <p className="text-xs text-muted">{labels.customHint}</p>
          <ul className="grid gap-x-6 gap-y-0.5 sm:grid-cols-2 lg:grid-cols-3">
            {sections.map((s) => {
              const state = states[s.key]
              return (
                <li key={s.key}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-1.5 text-sm text-ink hover:bg-canvas">
                    <input
                      type="checkbox"
                      checked={state === 'full'}
                      ref={(el) => {
                        if (el) el.indeterminate = state === 'partial'
                      }}
                      onChange={() => toggle(s.key)}
                      className="size-4.5 shrink-0 accent-[#12313c]"
                    />
                    <span className="min-w-0">{s.label}</span>
                    {state === 'partial' && <span className="rounded-full bg-gold-soft px-2 py-0.5 text-xs font-semibold text-gold">{labels.partial}</span>}
                  </label>
                </li>
              )
            })}
          </ul>
        </>
      ) : (
        <p className="text-xs leading-6 text-muted">
          <span className="font-semibold text-ink-soft">{labels.gives}</span> {summary.length > 0 ? summary.join(' · ') : labels.nothing}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button id={`m-${userId}-save`} type="submit" disabled={!dirty} className={`${btnPrimary} ${btnSmall} w-full sm:w-auto`}>
          {labels.save}
        </button>
        {leave === 'close' ? (
          <button type="submit" formAction={closeAdminAction} title={labels.removeHint} className={`${btnGhost} ${btnSmall}`}>
            {labels.remove}
          </button>
        ) : (
          <button type="submit" formAction={setUserStatusAction} className={`${leave === 'suspend' ? btnDanger : btnGhost} ${btnSmall}`}>
            {leave === 'suspend' ? labels.suspend : labels.reactivate}
          </button>
        )}
        <a href={detailsHref} className="ms-auto text-xs font-semibold text-brand underline-offset-4 hover:underline">
          {labels.details}
        </a>
      </div>
    </form>
    </>
  )
}
