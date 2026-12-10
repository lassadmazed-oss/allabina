'use client'

import { useActionState } from 'react'
import AxSubmit from '@/components/ds/auth/AxSubmit'
import { NextFromUrl } from '@/components/ds/auth/DoorClient'
import type { LoginState } from '@/lib/actions/auth'
import { loginRememberAction } from '@/lib/ds/login-action'
import { iconHref } from '@/components/ds/sprite-url'

export type LoginTexts = {
  by: string
  byPhone: string
  byMail: string
  phone: string
  mail: string
  password: string
  forgot: string
  showPass: string
  caps: string
  submit: string
  wrong: string
  suspended: string
  tooMany: string
  unconfirmed: string
  unconfirmedLink: string
  /** «خلّيني داخل في الجهاز هذا» */
  remember: string
}

/**
 * فورمولار «ادخل لحضيرتك» (connexion.html كيما هو، 07/12/2026): بالتليفون ولّا بالإيميل، كلمة السرّ و«نسيتها؟»،
 * والزرّ. الخادم كيما قبل (loginAction): الخانتين بنفس الاسم `email` (اللي مخبّية مسكّرة، ما تتبعثش)، الوجهة في
 * خانة مخفيّة ويتثبّت منها الخادم، والغلطات الأربعة (غالط، موقوف، برشا محاولات، إيميل الشريك ما تأكّدش) فوق الزرّ.
 *
 * الأيقونات (Ic3d) تجي من الصفحة: components/ds/parts فيه شريحة الأيقونات الكلّ، ما تدخلش للمتصفّح.
 *
 * «خلّيني داخل في الجهاز هذا» (V4، 07/12/2026) كيما التصميم، محلولة افتراضياً: تنحّيها = الجلسة تتمسح كي يسكّر
 * المتصفّح (lib/ds/login-action.ts). `remember_shown` يقول للخادم اللي الخانة كانت قدّامو (خانة منحّية ما تتبعثش).
 */
export default function LoginFormDs({ locale, next, nextFromUrl = false, forgotHref, x, icons }: { locale: string; next?: string; nextFromUrl?: boolean; forgotHref: string; x: LoginTexts; icons: { mail: React.ReactNode; key: React.ReactNode } }) {
  const [state, action] = useActionState<LoginState, FormData>(loginRememberAction, {})
  // رجع بغلطة بعد ما دخل بالإيميل: الإيميل يقعد هو المحلول
  const byMail = (state.email ?? '').includes('@')
  const typed = state.email ?? ''
  const err =
    state.error === 'unconfirmed' ? (
      // شريك ما أكّدش إيميلو (24/11/2026): يتقالو، ويلقى منين يطلب رابط جديد
      <>
        {x.unconfirmed}{' '}
        <a id="login-unconfirmed" href={`/${locale}/fournisseur/inscription/verifier#resend`}>
          {x.unconfirmedLink}
        </a>
      </>
    ) : state.error === 'suspended' ? (
      x.suspended
    ) : state.error === 'too_many' ? (
      x.tooMany
    ) : state.error ? (
      x.wrong
    ) : null
  return (
    <form className="ax-form" data-form="login" action={action}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="remember_shown" value="1" />
      {next && <input type="hidden" name="next" value={next} />}
      {/* النسخة المخبّية (connexion/porte، السرعة #4): «next» من العنوان في المتصفّح، والخادم يفحصو كيما قبل */}
      {nextFromUrl && <NextFromUrl />}
      <div className="ax-seg" role="radiogroup" aria-label={x.by}>
        <span className="ax-seg-thumb" aria-hidden="true"></span>
        <label>
          <input type="radio" name="by" value="phone" defaultChecked={!byMail} />
          <span>{x.byPhone}</span>
        </label>
        <label>
          <input type="radio" name="by" value="mail" defaultChecked={byMail} />
          <span>{x.byMail}</span>
        </label>
      </div>
      <div className="ax-f" data-by="phone" hidden={byMail}>
        <label className="ax-l" htmlFor="login-email">
          {x.phone}
        </label>
        <div className="ax-box" dir="ltr">
          <span className="ax-cc">
            <svg aria-hidden="true">
              <use href={iconHref('tn')} />
            </svg>
            +216
          </span>
          <input
            className="ax-in ax-tel"
            id="login-email"
            name="email"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            placeholder="20 123 456"
            required
            disabled={byMail}
            defaultValue={byMail ? '' : typed}
            data-tel
            data-autofocus
            aria-describedby="login-email-err"
          />
          <span className="ax-ok" aria-hidden="true">
            <svg className="i" aria-hidden="true">
              <use href={iconHref('check')} />
            </svg>
          </span>
        </div>
        <p className="ax-err" id="login-email-err">
          <span></span>
        </p>
      </div>
      <div className="ax-f" data-by="mail" hidden={!byMail}>
        <label className="ax-l" htmlFor="login-mail">
          {x.mail}
        </label>
        <div className="ax-box" dir="ltr">
          <span className="ax-ic">
            {icons.mail}
          </span>
          <input
            className="ax-in"
            id="login-mail"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="nom@exemple.com"
            required
            maxLength={254}
            disabled={!byMail}
            defaultValue={byMail ? typed : ''}
            data-mail
            data-autofocus
            aria-describedby="login-mail-err"
          />
          <span className="ax-ok" aria-hidden="true">
            <svg className="i" aria-hidden="true">
              <use href={iconHref('check')} />
            </svg>
          </span>
        </div>
        <p className="ax-err" id="login-mail-err">
          <span></span>
        </p>
      </div>
      <div className="ax-f">
        <div className="ax-l">
          <label htmlFor="login-password">{x.password}</label>
          {/* بلا سكريبت: صفحة «استرجاع كلمة السرّ»؛ بالسكريبت: الشاشة «نسيت كلمة السرّ؟» هنا */}
          <a className="ax-link" href={forgotHref} data-go="reset">
            {x.forgot}
          </a>
        </div>
        <div className="ax-box" dir="ltr">
          <span className="ax-ic">
            {icons.key}
          </span>
          <input className="ax-in" id="login-password" name="password" type="password" autoComplete="current-password" placeholder="••••••••" required aria-describedby="login-password-err" />
          <button className="ax-eye" type="button" data-eye aria-pressed="false" aria-label={x.showPass}>
            <svg className="i i-a" aria-hidden="true">
              <use href={iconHref('eye')} />
            </svg>
            <svg className="i i-b" aria-hidden="true">
              <use href={iconHref('eye-off')} />
            </svg>
          </button>
        </div>
        <p className="ax-hint" data-caps hidden>
          {x.caps}
        </p>
        <p className="ax-err" id="login-password-err">
          <span></span>
        </p>
      </div>
      {err && (
        <p id="login-error" className="ax-alert ax-alert--bad" role="alert">
          {err}
        </p>
      )}
      <label className="ax-check">
        <input type="checkbox" name="remember" defaultChecked />
        <span className="ax-cb" aria-hidden="true">
          <svg className="i" aria-hidden="true">
            <use href={iconHref('check')} />
          </svg>
        </span>
        <span>{x.remember}</span>
      </label>
      <AxSubmit label={x.submit} kind="login" />
    </form>
  )
}
