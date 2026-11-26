'use client'

import { useActionState } from 'react'
import { openClientSpaceAction, type ClientLinkState } from '@/lib/actions/client-link'
import { Banner, Field, btnPrimary } from '@/components/ui'

/**
 * «افتح فضاء الحريف» وهو داخل بحسابو (الحساب الواحد، الدفعة الثانية، 26/11/2026): الاسم والرقم والولاية — لا
 * كلمة سرّ: نفس الحساب، نفس الدخول. حساب بالرقم: الرقم ثابت (هو اللي يدخل بيه).
 */
export default function ClientLinkForm({
  locale,
  next,
  labels,
  errors,
  governorates,
  prefill,
  phoneLocked,
}: {
  locale: string
  next: string
  labels: { fullName: string; phone: string; phoneHint: string; phoneLockedHint: string; governorate: string; email: string; emailHint: string; optional: string; submit: string }
  errors: Record<string, string>
  governorates: { code: string; name: string }[]
  prefill: { fullName: string; phone: string; governorate: string; email: string }
  /** الحساب يدخل بالرقم: ما يتبدّلش من هنا */
  phoneLocked: boolean
}) {
  const [state, action, pending] = useActionState<ClientLinkState, FormData>(openClientSpaceAction, {})
  const v = state.values ?? prefill

  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="next" value={next} />
      {/* خانة لا يراها الناس: من ملأها روبوت */}
      <div aria-hidden="true" className="hidden">
        <label>
          Company URL
          <input name="company_url" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {state.error && <Banner tone="bad">{errors[state.error] ?? errors.generic}</Banner>}
      <Field label={labels.fullName}>
        <input id="kl-name" name="full_name" required minLength={2} maxLength={120} autoComplete="name" defaultValue={v.fullName} className="ui-input" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={labels.phone} hint={phoneLocked ? labels.phoneLockedHint : labels.phoneHint}>
          <input
            id="kl-phone"
            name="phone"
            type="tel"
            dir="ltr"
            required
            inputMode="tel"
            autoComplete="tel"
            readOnly={phoneLocked}
            defaultValue={v.phone}
            className={`ui-input${phoneLocked ? ' bg-canvas text-muted' : ''}`}
          />
        </Field>
        <Field label={labels.governorate}>
          <select id="kl-gov" name="governorate_code" required defaultValue={v.governorate} className="ui-input">
            <option value="">—</option>
            {governorates.map((g) => (
              <option key={g.code} value={g.code}>
                {g.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label={labels.email} optional={labels.optional} hint={labels.emailHint}>
        <input id="kl-email" name="email" type="email" dir="ltr" maxLength={254} autoComplete="email" defaultValue={v.email} className="ui-input" />
      </Field>
      <button type="submit" disabled={pending} className={btnPrimary}>
        {labels.submit}
      </button>
    </form>
  )
}
