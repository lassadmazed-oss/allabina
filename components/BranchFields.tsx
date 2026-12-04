'use client'

import { useState } from 'react'
import { Field } from '@/components/ui'
import { SIGNUP_BRANCHES, type BranchDraft } from '@/lib/branch-drafts'
import { BRANCH_ADDRESS_MAX, BRANCH_LABEL_MAX } from '@/lib/partner-profile'

export type BranchWords = { question: string; yes: string; label: string; labelHint: string; governorate: string; address: string; optional: string; hint: string }

/**
 * «عندك شي مقرّ آخر؟» في التسجيل (صاحب المشروع، 04/12/2026). «إيه» يحلّ سطر فرع؛ السطر الموالي يبان كي
 * يتكتب اسم اللي قبلو (ثلاثة على الأكثر هنا، والباقي من «فروعك»). للشركات والبنوك برك: الاستمارة ما تحطّوش للمعماري.
 */
export default function BranchFields({ governorates, initial = [], w }: { governorates: { code: string; name: string }[]; initial?: BranchDraft[]; w: BranchWords }) {
  const [open, setOpen] = useState(initial.length > 0)
  const [names, setNames] = useState<string[]>(() => Array.from({ length: SIGNUP_BRANCHES }, (_, i) => initial[i]?.label ?? ''))
  const shown = Array.from({ length: SIGNUP_BRANCHES }, (_, i) => i).filter((i) => i === 0 || names[i - 1].trim().length >= 2 || !!initial[i])

  return (
    <fieldset id="su-branches" className="grid gap-3 rounded-xl border border-line p-3">
      <legend className="px-1 text-sm font-semibold text-ink">{w.question}</legend>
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
          <p className="text-xs leading-6 text-muted">{w.hint}</p>
        </>
      )}
    </fieldset>
  )
}
