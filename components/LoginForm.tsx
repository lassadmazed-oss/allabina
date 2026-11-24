'use client'

import { useActionState } from 'react'
import { loginAction, type LoginState } from '@/lib/actions/auth'
import { Banner, Field, btnPrimary, inputCls } from '@/components/ui'

export default function LoginForm({
  locale,
  next,
  labels,
}: {
  locale: string
  /** وجهة المواطن بعد الدخول (المحاكي مثلاً) — تُفحص على الخادم */
  next?: string
  labels: { email: string; password: string; submit: string; wrong: string; suspended: string; tooMany: string; unconfirmed: string; unconfirmedLink: string }
}) {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {})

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
      <Field label={labels.email}>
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
          className={inputCls}
        />
      </Field>
      <Field label={labels.password}>
        <input
          id="login-password"
          name="password"
          type="password"
          dir="ltr"
          autoComplete="current-password"
          required
          className={inputCls}
        />
      </Field>
      <button type="submit" disabled={pending} className={btnPrimary}>
        {labels.submit}
      </button>
    </form>
  )
}
