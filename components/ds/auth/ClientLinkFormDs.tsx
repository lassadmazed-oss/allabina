'use client'

import { useActionState } from 'react'
import AxSubmit from '@/components/ds/auth/AxSubmit'
import { AxErr, AxOk, BotField, GovField, MailField, TelField } from '@/components/ds/auth/fields'
import { openClientSpaceAction, type ClientLinkState } from '@/lib/actions/client-link'

export type ClientLinkTexts = {
  fullName: string
  phone: string
  phoneHint: string
  phoneLockedHint: string
  governorate: string
  govTitle: string
  email: string
  emailHint: string
  submit: string
}

/**
 * «افتح فضاء الحريف» وهو داخل بحسابو (الحساب الواحد، 26/11/2026) في شكل inscription.html (07/12/2026): الاسم والرقم
 * والولاية والإيميل (اختياري) — لا كلمة سرّ: نفس الحساب، نفس الدخول. حساب بالرقم: الرقم ثابت (هو اللي يدخل بيه).
 * الخادم كيما قبل (openClientSpaceAction): الخانة المخبّية، الحدود، والوجهة.
 */
export default function ClientLinkFormDs({
  locale,
  next,
  governorates,
  prefill,
  phoneLocked,
  x,
  errors,
  icons,
}: {
  locale: string
  next: string
  governorates: { code: string; name: string }[]
  prefill: { fullName: string; phone: string; governorate: string; email: string }
  phoneLocked: boolean
  x: ClientLinkTexts
  errors: Record<string, string>
  icons: { mail: React.ReactNode; pin: React.ReactNode; avatar: React.ReactNode }
}) {
  const [state, action] = useActionState<ClientLinkState, FormData>(openClientSpaceAction, {})
  const v = state.values ?? prefill
  return (
    <form id="kl-form" className="ax-form" data-form="link" action={action}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="next" value={next} />
      <BotField />
      {state.error && (
        <p id="kl-error" className="ax-alert ax-alert--bad" role="alert">
          {errors[state.error] ?? errors.generic}
        </p>
      )}
      <div className="ax-f">
        <label className="ax-l" htmlFor="kl-name">
          {x.fullName}
        </label>
        <div className="ax-box">
          <span className="ax-ic">{icons.avatar}</span>
          <input className="ax-in" id="kl-name" name="full_name" required minLength={2} maxLength={120} autoComplete="name" defaultValue={v.fullName} data-autofocus aria-describedby="kl-name-err" />
          <AxOk />
        </div>
        <AxErr id="kl-name-err" />
      </div>
      <TelField id="kl-phone" label={x.phone} hint={phoneLocked ? x.phoneLockedHint : x.phoneHint} autoComplete="tel" readOnly={phoneLocked} defaultValue={v.phone} />
      <GovField id="kl-gov" name="governorate_code" label={x.governorate} title={x.govTitle} icon={icons.pin} governorates={governorates} defaultValue={v.governorate} />
      <MailField id="kl-email" label={x.email} icon={icons.mail} hint={x.emailHint} defaultValue={v.email} required />
      <AxSubmit id="kl-submit" label={x.submit} kind="signup" />
    </form>
  )
}
