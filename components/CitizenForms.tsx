'use client'

import { useActionState } from 'react'
import { citizenSignupAction, redeemCodeAction, type CitizenSignupState, type RedeemState } from '@/lib/actions/citizen-portal'
import { Banner, Field, btnPrimary, inputCls } from '@/components/ui'
import Turnstile from '@/components/Turnstile'

/** نماذج حساب المواطن: التسجيل، والرمز الذي يمليه العون */

export function CitizenSignupForm({
  locale,
  next,
  labels,
  errors,
  governorates,
}: {
  locale: string
  next: string
  labels: { fullName: string; phone: string; phoneHint: string; governorate: string; email: string; emailHint: string; optional: string; password: string; passwordHint: string; password2: string; submit: string }
  errors: Record<string, string>
  governorates: { code: string; name: string }[]
}) {
  const [state, action, pending] = useActionState<CitizenSignupState, FormData>(citizenSignupAction, {})
  const v = state.values

  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="next" value={next} />
      {/* خانة لا يراها الناس: من ملأها روبوت (السبام، 24/11/2026) */}
      <div aria-hidden="true" className="hidden">
        <label>
          Company URL
          <input name="company_url" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {state.error && <Banner tone="bad">{errors[state.error] ?? errors.generic}</Banner>}
      <Field label={labels.fullName}>
        <input id="cs-name" name="full_name" required minLength={2} maxLength={120} autoComplete="name" defaultValue={v?.fullName ?? ''} className="ui-input" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={labels.phone} hint={labels.phoneHint}>
          <input id="cs-phone" name="phone" type="tel" dir="ltr" required autoComplete="username" inputMode="tel" defaultValue={v?.phone ?? ''} className="ui-input" />
        </Field>
        <Field label={labels.governorate}>
          <select id="cs-gov" name="governorate_code" required defaultValue={v?.governorate ?? ''} className="ui-input">
            <option value="">—</option>
            {governorates.map((g) => (
              <option key={g.code} value={g.code}>
                {g.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {/* اختياري (21/11/2026): بيه يوصلو إيميل كي يجيه عرض ولّا يتبدّل مطلبه */}
      <Field label={labels.email} optional={labels.optional} hint={labels.emailHint}>
        <input id="cs-email" name="email" type="email" dir="ltr" maxLength={254} autoComplete="email" defaultValue={v?.email ?? ''} className="ui-input" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={labels.password} hint={labels.passwordHint}>
          <input id="cs-password" name="password" type="password" dir="ltr" required minLength={8} autoComplete="new-password" className="ui-input" />
        </Field>
        <Field label={labels.password2}>
          <input id="cs-password2" name="password2" type="password" dir="ltr" required minLength={8} autoComplete="new-password" className="ui-input" />
        </Field>
      </div>
      <button type="submit" disabled={pending} className={btnPrimary}>
        {labels.submit}
      </button>
      <Turnstile />
    </form>
  )
}

export function RedeemCodeForm({
  locale,
  labels,
  errors,
  identifier = 'phone',
}: {
  locale: string
  labels: { phone: string; code: string; codeHint: string; password: string; passwordHint: string; password2: string; submit: string }
  errors: Record<string, string>
  /** الحريف بتليفونو، الشريك والفريق بإيميل دخولهم (23/11/2026)، ولّا الزوز في نفس الخانة */
  identifier?: 'phone' | 'email' | 'either'
}) {
  const [state, action, pending] = useActionState<RedeemState, FormData>(redeemCodeAction, {})
  const idType = identifier === 'phone' ? 'tel' : identifier === 'email' ? 'email' : 'text'
  const idMode = identifier === 'phone' ? 'tel' : identifier === 'email' ? 'email' : 'text'

  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="locale" value={locale} />
      {state.error && <Banner tone="bad">{errors[state.error] ?? errors.generic}</Banner>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={labels.phone}>
          <input id="rc-phone" name="phone" type={idType} dir="ltr" required autoComplete="username" inputMode={idMode} maxLength={254} defaultValue={state.phone ?? ''} className="ui-input" />
        </Field>
        <Field label={labels.code} hint={labels.codeHint}>
          <input id="rc-code" name="code" dir="ltr" required inputMode="numeric" autoComplete="one-time-code" maxLength={12} className={`${inputCls} num tracking-widest`} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={labels.password} hint={labels.passwordHint}>
          <input id="rc-password" name="password" type="password" dir="ltr" required minLength={8} autoComplete="new-password" className="ui-input" />
        </Field>
        <Field label={labels.password2}>
          <input id="rc-password2" name="password2" type="password" dir="ltr" required minLength={8} autoComplete="new-password" className="ui-input" />
        </Field>
      </div>
      <button type="submit" disabled={pending} className={btnPrimary}>
        {labels.submit}
      </button>
    </form>
  )
}
