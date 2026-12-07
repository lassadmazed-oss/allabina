'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import Turnstile from '@/components/Turnstile'
import AxSubmit from '@/components/ds/auth/AxSubmit'
import { AxErr, AxOk, BotField, GovField, MailField, PassField, TelField } from '@/components/ds/auth/fields'
import { citizenSignupAction, type CitizenSignupState } from '@/lib/actions/citizen-portal'

export type SignupPassTexts = {
  first: string
  firstPh: string
  last: string
  lastPh: string
  phone: string
  phoneHint: string
  governorate: string
  govTitle: string
  password: string
  password2: string
  more: string
  moreHint: string
  email: string
  emailHint: string
  submit: string
  /** رقم معروف: رابط الدخول بعد الغلطة */
  knownLink: string
}

/**
 * «أنشئ حسابك» بكلمة السرّ (الكود مسكّر: الإدارة، المفتاح ولّا السقف) في شكل inscription.html (07/12/2026): الاسم
 * واللقب، النمرة، الولاية («الاختيار» متاع التصميم)، كلمة السرّ بقوّتها ومرّة ثانية، و«زيد إيميل». الخادم كيما قبل
 * (citizenSignupAction): الخانة المخبّية، Turnstile، الحدود، ورقم معروف ما يتفتحلوش حساب. الاسم واللقب يتلمّو في اسم واحد.
 */
export default function SignupPassFormDs({
  locale,
  next,
  governorates,
  x,
  errors,
  icons,
}: {
  locale: string
  next: string
  governorates: { code: string; name: string }[]
  x: SignupPassTexts
  errors: Record<string, string>
  icons: { key: React.ReactNode; mail: React.ReactNode; pin: React.ReactNode }
}) {
  const [state, action] = useActionState<CitizenSignupState, FormData>(citizenSignupAction, {})
  const v = state.values
  // الخادم يرجّع الاسم الكامل: الكلمة الأولى للاسم، والباقي للّقب
  const full = (v?.fullName ?? '').trim()
  const cut = full.indexOf(' ')
  const first = cut < 0 ? full : full.slice(0, cut)
  const last = cut < 0 ? '' : full.slice(cut + 1)
  const fr = locale === 'fr'
  return (
    <form id="cs-form" className="ax-form" data-form="signup" action={action}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="next" value={next} />
      <BotField />
      {state.error && (
        <p id="cs-error" className="ax-alert ax-alert--bad" role="alert">
          {errors[state.error] ?? errors.generic}
          {state.error === 'phone_known' && (
            <>
              {' '}
              <Link href={`/${locale}/connexion${next ? `?next=${encodeURIComponent(next)}` : ''}`}>{x.knownLink}</Link>
            </>
          )}
        </p>
      )}
      <div className="ax-two">
        <div className="ax-f">
          <label className="ax-l" htmlFor="cs-first">
            {x.first}
          </label>
          <div className="ax-box">
            <input className="ax-in" id="cs-first" name="first" required minLength={2} maxLength={60} autoComplete="given-name" placeholder={x.firstPh} defaultValue={first} data-namein data-autofocus aria-describedby="cs-first-err" />
            <AxOk />
          </div>
          <AxErr id="cs-first-err" />
        </div>
        <div className="ax-f">
          <label className="ax-l" htmlFor="cs-last">
            {x.last}
          </label>
          <div className="ax-box">
            <input className="ax-in" id="cs-last" name="last" required minLength={2} maxLength={60} autoComplete="family-name" placeholder={x.lastPh} defaultValue={last} data-namein aria-describedby="cs-last-err" />
            <AxOk />
          </div>
          <AxErr id="cs-last-err" />
        </div>
      </div>
      <TelField id="cs-phone" label={x.phone} hint={x.phoneHint} autoComplete="username" defaultValue={v?.phone ?? ''} />
      <GovField id="cs-gov" name="governorate_code" label={x.governorate} title={x.govTitle} icon={icons.pin} governorates={governorates} defaultValue={v?.governorate ?? ''} />
      <PassField id="cs-password" label={x.password} icon={icons.key} fr={fr} strength />
      <PassField id="cs-password2" name="password2" label={x.password2} icon={icons.key} fr={fr} />
      <button className="ax-more" type="button" data-more aria-expanded={v?.email ? 'true' : 'false'} aria-controls="cs-mail-f">
        <span aria-hidden="true">+</span>
        {x.more} <small>{x.moreHint}</small>
      </button>
      <div id="cs-mail-f" hidden={!v?.email}>
        <MailField id="cs-email" label={x.email} icon={icons.mail} hint={x.emailHint} defaultValue={v?.email ?? ''} />
      </div>
      <AxSubmit id="cs-submit" label={x.submit} kind="signup" />
      <Turnstile />
    </form>
  )
}
