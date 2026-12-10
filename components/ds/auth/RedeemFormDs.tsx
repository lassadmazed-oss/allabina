'use client'

import { useActionState } from 'react'
import AxSubmit from '@/components/ds/auth/AxSubmit'
import CodeField from '@/components/ds/auth/CodeField'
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
 * ياخذ الرقم ولّا الإيميل، الرمز وكلمة السرّ مرّتين في ضربة — كيما قبل، بحدودو. الرمز ثمانية أرقام في خانة وحدة
 * (صاحب المشروع 08/12/2026: كانت ثمانية خانات وما تقبلش الكتيبة السريعة)، وما يتبعثش وحدو: كلمة السرّ الجديدة
 * تستنّى الزرّ. `x.digit` («الرقم {i} من {n}») ما عادش يُستعمل.
 *
 * `identifier`: الحريف بتليفونو، الشريك والفريق بإيميل دخولهم، ولّا الزوز («بالتليفون / بالإيميل») كي ما نعرفوش.
 * `sms`: معرّف طلب كود الرسالة («كود SMS على نمرتي»، 10/12/2026) — الكود ستّة أرقام، يتثبّت منه مع الرقم.
 */
export default function RedeemFormDs({
  locale,
  identifier,
  x,
  errors,
  icons,
  digits = 8,
  sms,
}: {
  locale: string
  identifier: 'phone' | 'email' | 'either'
  x: RedeemTexts
  errors: Record<string, string>
  icons: { mail: React.ReactNode; key: React.ReactNode }
  digits?: number
  sms?: string
}) {
  const [state, action] = useActionState<RedeemState, FormData>(redeemCodeAction, {})
  const typed = state.phone ?? ''
  const byMail = identifier === 'email' || (identifier === 'either' && typed.includes('@'))
  const fr = locale === 'fr'
  return (
    <form className="ax-form" data-form="redeem" action={action}>
      <input type="hidden" name="locale" value={locale} />
      {sms && <input type="hidden" name="sms" value={sms} />}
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
        <label className="ax-l" htmlFor="rc-code">
          {x.code}
        </label>
        {/* خانة وحدة (صاحب المشروع 08/12/2026: الأرقام تتكتب بأيّ سرعة، تتلصق، والعربية تولّي 0–9) — CodeField.tsx */}
        <CodeField id="rc-code" n={digits} describedBy="rc-otp-hint rc-otp-err" />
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
