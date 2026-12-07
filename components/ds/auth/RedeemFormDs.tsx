'use client'

import { useActionState } from 'react'
import AxSubmit from '@/components/ds/auth/AxSubmit'
import { AxErr, IdSeg, MailField, PassField, TelField } from '@/components/ds/auth/fields'
import { redeemCodeAction, type RedeemState } from '@/lib/actions/citizen-portal'

export type RedeemTexts = {
  by: string
  phone: string
  mail: string
  code: string
  codeHint: string
  /** «الرقم {i} من {n}» */
  digit: string
  password: string
  passwordHint?: string
  password2: string
  submit: string
}

/**
 * «اكتب الكود» ثمّ «كلمة سرّ جديدة» متاع connexion.html في فورمولار واحد (07/12/2026): الخادم (redeemCodeAction)
 * ياخذ الرقم ولّا الإيميل، الرمز وكلمة السرّ مرّتين في ضربة — كيما قبل، بحدودو. الرمز ثمانية أرقام في ثمانية خانات
 * (تتعبّى، تتلصق)، وما يتبعثش وحدو: كلمة السرّ الجديدة تستنّى الزرّ.
 *
 * `identifier`: الحريف بتليفونو، الشريك والفريق بإيميل دخولهم، ولّا الزوز («بالتليفون / بالإيميل») كي ما نعرفوش.
 */
export default function RedeemFormDs({
  locale,
  identifier,
  x,
  errors,
  icons,
  digits = 8,
}: {
  locale: string
  identifier: 'phone' | 'email' | 'either'
  x: RedeemTexts
  errors: Record<string, string>
  icons: { mail: React.ReactNode; key: React.ReactNode }
  digits?: number
}) {
  const [state, action] = useActionState<RedeemState, FormData>(redeemCodeAction, {})
  const typed = state.phone ?? ''
  const byMail = identifier === 'email' || (identifier === 'either' && typed.includes('@'))
  const fr = locale === 'fr'
  return (
    <form className="ax-form" data-form="redeem" action={action}>
      <input type="hidden" name="locale" value={locale} />
      {state.error && (
        <p id="rc-error" className="ax-alert ax-alert--bad" role="alert">
          {errors[state.error] ?? errors.generic}
        </p>
      )}
      {identifier === 'either' && <IdSeg fr={fr} label={x.by} byMail={byMail} />}
      {identifier !== 'email' && (
        <TelField id="rc-phone" label={x.phone} autoComplete="username" defaultValue={byMail ? '' : typed} idField by={identifier === 'either' ? 'phone' : undefined} off={byMail} autoFocus />
      )}
      {identifier !== 'phone' && (
        <MailField
          id="rc-mail"
          name="phone"
          label={x.mail}
          icon={icons.mail}
          required
          autoComplete="username"
          defaultValue={byMail ? typed : ''}
          idField
          by={identifier === 'either' ? 'mail' : undefined}
          off={!byMail}
          autoFocus
        />
      )}
      <div className="ax-f">
        <p className="ax-l" id="rc-otp-l">
          {x.code}
        </p>
        {/* خانات بنفس الاسم: الخادم يلمّهم (وبلا سكريبت، الرمز الكلّ في الأولى يكفي) */}
        <div className="ax-otp" dir="ltr" data-otp data-n={digits} role="group" aria-labelledby="rc-otp-l" aria-describedby="rc-otp-hint rc-otp-err">
          {Array.from({ length: digits }, (_, i) => (
            <input
              key={i}
              id={i === 0 ? 'rc-code' : `rc-code-${i + 1}`}
              name="code"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={digits}
              autoComplete={i === 0 ? 'one-time-code' : 'off'}
              required={i === 0}
              aria-label={x.digit.replace('{i}', String(i + 1)).replace('{n}', String(digits))}
            />
          ))}
        </div>
        <p className="ax-hint" id="rc-otp-hint">
          {x.codeHint}
        </p>
        <AxErr id="rc-otp-err" />
      </div>
      <PassField id="rc-password" label={x.password} icon={icons.key} fr={fr} strength hint={x.passwordHint} />
      <PassField id="rc-password2" name="password2" label={x.password2} icon={icons.key} fr={fr} />
      <AxSubmit id="rc-submit" label={x.submit} kind="reset" />
    </form>
  )
}
