'use client'

import { useState } from 'react'
import { Field } from '@/components/ui'
import { SIGNUP_BRANCHES, type BranchDraft } from '@/lib/branch-drafts'
import { BRANCH_ADDRESS_MAX, BRANCH_LABEL_MAX } from '@/lib/partner-profile'

export type BranchWords = { question: string; yes: string; label: string; labelHint: string; governorate: string; address: string; optional: string; hint: string }

/**
 * «عندك شي مقرّ آخر؟» في التسجيل (صاحب المشروع، 04/12/2026). «إيه» يحلّ سطر فرع؛ السطر الموالي يبان كي
 * يتكتب اسم اللي قبلو (ثلاثة على الأكثر هنا، والباقي من «فروعك»). للشركات والبنوك برك: الاستمارة ما تحطّوش للمعماري.
 * Since 10/12/2026 the pack chosen decides how many (`max`), and its price is said above the rows (`rule`).
 */
export default function BranchFields({
  governorates,
  initial = [],
  w,
  max = SIGNUP_BRANCHES,
  rule,
  closed,
  cost,
}: {
  governorates: { code: string; name: string }[]
  initial?: BranchDraft[]
  w: BranchWords
  /** how many the pack chosen takes here (signupBranchCap); 0 = the main place only, and `closed` says why */
  max?: number
  /** the pack's branches and their price, said before any is written (owner via manager 10/12/2026) */
  rule?: string | null
  closed?: string | null
  /** the line under the rows for n branches written: the ones billed and their price; null = nothing billed */
  cost?: (n: number) => string | null
}) {
  const [open, setOpen] = useState(initial.length > 0)
  const [names, setNames] = useState<string[]>(() => Array.from({ length: SIGNUP_BRANCHES }, (_, i) => initial[i]?.label ?? ''))
  const shown = Array.from({ length: Math.min(max, SIGNUP_BRANCHES) }, (_, i) => i).filter((i) => i === 0 || names[i - 1].trim().length >= 2 || !!initial[i])
  const billed = open && cost ? cost(shown.filter((i) => names[i].trim().length >= 2).length) : null

  // the pack takes no branch: the question and why, nothing to fill
  if (max <= 0)
    return closed ? (
      <fieldset id="su-branches" className="grid gap-2 rounded-xl border border-line p-3">
        <legend className="px-1 text-sm font-semibold text-ink">{w.question}</legend>
        <p id="su-branches-closed" className="text-xs leading-6 text-ink-soft">
          {closed}
        </p>
      </fieldset>
    ) : null

  return (
    <fieldset id="su-branches" className="grid gap-3 rounded-xl border border-line p-3">
      <legend className="px-1 text-sm font-semibold text-ink">{w.question}</legend>
      {rule && (
        <p id="su-branches-rule" className="text-xs font-semibold leading-6 text-ink-soft">
          {rule}
        </p>
      )}
      <label className="flex items-center gap-2 text-sm text-ink">
        <input id="su-has-branches" type="checkbox" name="has_branches" checked={open} onChange={(e) => setOpen(e.target.checked)} className="accent-brand" />
        {w.yes}
      </label>
      {open && (
        <>
          {shown.map((i) => (
            <div key={i} className="grid gap-3 border-t border-line pt-3 sm:grid-cols-2">
              <Field label={w.label} hint={i === 0 ? w.labelHint : undefined}>
                <input
                  id={`su-branch-label-${i}`}
                  name={`branch_label_${i}`}
                  maxLength={BRANCH_LABEL_MAX}
                  required={i === 0}
                  value={names[i]}
                  onChange={(e) => setNames((all) => all.map((x, j) => (j === i ? e.target.value : x)))}
                  className="ui-input"
                />
              </Field>
              <Field label={w.governorate} optional={w.optional}>
                <select id={`su-branch-gov-${i}`} name={`branch_gov_${i}`} defaultValue={initial[i]?.governorate ?? ''} className="ui-input">
                  <option value="">—</option>
                  {governorates.map((g) => (
                    <option key={g.code} value={g.code}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="sm:col-span-2">
                <Field label={w.address} optional={w.optional}>
                  <input id={`su-branch-address-${i}`} name={`branch_address_${i}`} maxLength={BRANCH_ADDRESS_MAX} defaultValue={initial[i]?.address ?? ''} className="ui-input" />
                </Field>
              </div>
            </div>
          ))}
          {billed && (
            <p id="su-branches-cost" className="text-xs font-semibold leading-6 text-ink" aria-live="polite">
              {billed}
            </p>
          )}
          <p className="text-xs leading-6 text-muted">{w.hint}</p>
        </>
      )}
    </fieldset>
  )
}
