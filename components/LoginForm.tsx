'use client'

import { useActionState, useState } from 'react'
import { loginAction, type LoginState } from '@/lib/actions/auth'
import { Banner, Field, btnPrimary } from '@/components/ui'

export default function LoginForm({
  locale,
  next,
  labels,
}: {
  locale: string
  /** وجهة المواطن بعد الدخول (المحاكي مثلاً) — تُفحص على الخادم */
  next?: string
  labels: { email: string; password: string; submit: string; wrong: string; suspended: string; tooMany: string; unconfirmed: string; unconfirmedLink: string; phone: string; emailOnly: string; useEmail: string; usePhone: string }
}) {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {})
  // على طريقة مزاد (03/12/2026): التليفون بـ+216 هو الباب؛ الإيميل (فريق اللَّبنة، شريك قديم) بنقرة. نفس الخانة
  // ونفس الحفظ: الخادم يقرا رقم ولّا إيميل كيما قبل.
  const [byEmail, setByEmail] = useState((state.email ?? '').includes('@'))

  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="locale" value={locale} />
      {next && <input type="hidden" name="next" value={next} />}
      {state.error === 'unconfirmed' ? (
        // شريك ما أكّدش إيميلو (24/11/2026): يتقالو، ويلقى منين يطلب رابط جديد
        <Banner tone="warn">
          {labels.unconfirmed}{' '}
          <a id="login-unconfirmed" href={`/${locale}/fournisseur/inscription/verifier#resend`} className="font-semibold underline underline-offset-4">
            {labels.unconfirmedLink}
          </a>
        </Banner>
      ) : (
        state.error && <Banner tone="bad">{state.error === 'suspended' ? labels.suspended : state.error === 'too_many' ? labels.tooMany : labels.wrong}</Banner>
      )}
      {byEmail ? (
        <Field label={labels.emailOnly}>
          <input
            id="login-email"
            name="email"
            type="text"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            dir="ltr"
            autoComplete="username"
            required
            defaultValue={state.email ?? ''}
            className="ui-input"
          />
        </Field>
      ) : (
        <Field label={labels.phone}>
          <span dir="ltr" className="flex">
            <span className="num inline-flex min-h-11 items-center rounded-s-lg border border-e-0 border-line-strong bg-surface-2 px-3 text-sm font-bold text-ink">+216</span>
            <input
              id="login-email"
              name="email"
              type="tel"
              inputMode="numeric"
              dir="ltr"
              autoComplete="tel-national"
              required
              defaultValue={state.email ?? ''}
              className="ui-input num rounded-s-none"
            />
          </span>
        </Field>
      )}
      <Field label={labels.password}>
        <input
          id="login-password"
          name="password"
          type="password"
          dir="ltr"
          autoComplete="current-password"
          required
          className="ui-input"
        />
      </Field>
      <button type="submit" disabled={pending} className={`${btnPrimary} min-h-12 w-full text-base`}>
        {labels.submit}
      </button>
      <button type="button" id="login-switch" onClick={() => setByEmail((v) => !v)} className="min-h-11 cursor-pointer justify-self-center text-sm font-semibold text-brand underline-offset-4 hover:underline">
        {byEmail ? labels.usePhone : labels.useEmail}
      </button>
    </form>
  )
}
