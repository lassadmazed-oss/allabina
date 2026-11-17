'use client'

import { useActionState } from 'react'
import { issueAccountCodeAction, type IssueCodeState } from '@/lib/actions/citizens'
import { Banner, btnGold } from '@/components/ui'
import { formatDate, ltr } from '@/lib/format'

/**
 * العون يولّد الرمز، ويراه هنا مرّة واحدة: يبقى في ذاكرة الصفحة فقط، لا في
 * عنوانها ولا في القاعدة. إعادة تحميل الصفحة تمحوه.
 */
export default function AccountCodeIssuer({
  locale,
  citizenId,
  labels,
  errors,
}: {
  locale: string
  citizenId: string
  labels: { issue: string; shown: string; valid: string; purposes: Record<string, string> }
  errors: Record<string, string>
}) {
  const [state, action, pending] = useActionState<IssueCodeState, FormData>(issueAccountCodeAction, {})
  const expires = state.expiresAt ? new Date(state.expiresAt) : null
  const time = expires ? `${String(expires.getHours()).padStart(2, '0')}:${String(expires.getMinutes()).padStart(2, '0')}` : ''

  return (
    <div className="grid gap-3">
      <form action={action}>
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="citizen_id" value={citizenId} />
        <button type="submit" disabled={pending} className={btnGold}>
          {labels.issue}
        </button>
      </form>
      {state.error && <Banner tone="bad">{errors[state.error] ?? errors.generic}</Banner>}
      {state.code && (
        <div role="status" className="rounded-xl border border-gold-light bg-gold-soft px-4 py-3">
          <p className="text-xs font-semibold text-gold">
            {labels.shown} · {labels.purposes[state.purpose ?? 'reset']}
          </p>
          <p id="issued-code" dir="ltr" className="num display mt-1 text-3xl font-extrabold tracking-widest text-brand-deep">
            {state.code.slice(0, 4)} {state.code.slice(4)}
          </p>
          <p className="mt-1 text-xs text-ink-soft">
            {labels.valid} {formatDate(expires)} {ltr(time)}
          </p>
        </div>
      )}
    </div>
  )
}
