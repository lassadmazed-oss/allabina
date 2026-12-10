import Link from 'next/link'
import LoginFormDs from '@/components/ds/auth/LoginFormDs'
import ResetRequestFormDs from '@/components/ds/auth/ResetRequestFormDs'
import { CodeDoor, LinkWithNext } from '@/components/ds/auth/DoorClient'
import { Ic3d, pick } from '@/components/ds/parts'
import { iconHref } from '@/components/ds/sprite-url'
import type { getDict, toLocale } from '@/lib/i18n'
import { clientDoor } from '@/lib/sms'

/**
 * شاشتا «ادخل لحضيرتك» و«نسيت كلمة السرّ؟» (connexion.html)، مشتركة بين صفحة الدخول الحيّة
 * (app/[locale]/connexion/page.tsx: الجلسة، أزرار التجربة، الكود حسب الإعداد) ونسختها المخبّية
 * (app/[locale]/connexion/porte/page.tsx، السرعة #4، المدير 10/12/2026).
 *
 * `cached`: النسخة المخبّية ما تقرا شيء في الخادم. «next» يتقرا من العنوان في المتصفّح (DoorClient)، وباب الكود
 * يبان كيما اليوم ويتخبّى برك كي يقول الخادم إنّو مسكّر (/api/code-door: الإعداد والسقف اليومي).
 */
export default function LoginViews({
  locale,
  t,
  next,
  withCode,
  signupHref,
  cached = false,
}: {
  locale: ReturnType<typeof toLocale>
  t: ReturnType<typeof getDict>
  next?: string
  withCode: boolean
  signupHref: string
  cached?: boolean
}) {
  const L = pick(locale)
  const codeCard = (
    <>
      <span className="ax-tile" aria-hidden="true">
        <Ic3d name="phone" size={33} eager />
      </span>
      <span className="ax-card-t">
        <b>{L('ادخل بكود SMS', 'Entrer avec un code SMS')}</b>
        <small>{L('6 أرقام توصلك في رسالة، وتدخل', '6 chiffres par SMS, et vous entrez')}</small>
      </span>
      <span className="ax-card-go" aria-hidden="true">
        <svg className="i">
          <use href={iconHref('arrow')} />
        </svg>
      </span>
    </>
  )
  return (
    <>
      {/* 1 · الدخول */}
      <section className="ax-view" data-view="login" data-root aria-labelledby="v-login-h">
        <p className="ax-kick">
          <span className="ax-tile ax-tile--s" aria-hidden="true">
            <Ic3d name="key" size={33} eager />
          </span>
          {/* الدخول واحد للحريف والشريك والفريق (المدير، 08/12): موش «فضاء الحريف» */}
          {t.v4public.login.kick}
        </p>
        <h1 className="ax-h" id="v-login-h" tabIndex={-1}>
          {L('ادخل لحسابك', 'Connectez-vous à votre compte')}
        </h1>
        <p className="ax-sub">{L('بنمرة تليفونك ولّا بإيميلك، وكلمة السرّ.', 'Avec votre numéro ou votre e-mail, et votre mot de passe.')}</p>
        <LoginFormDs
          locale={locale}
          next={next}
            nextFromUrl={cached}
          forgotHref={`/${locale}/citoyen/mot-de-passe`}
          icons={{ mail: <Ic3d name="mail" size={24} />, key: <Ic3d name="key" size={24} eager /> }}
          x={{
            by: L('كيفاش تحب تدخل؟', 'Comment voulez-vous entrer ?'),
            byPhone: L('بالتليفون', 'Par téléphone'),
            byMail: L('بالإيميل', 'Par e-mail'),
            phone: L('نمرة التليفون', 'Numéro de téléphone'),
            mail: L('الإيميل', 'E-mail'),
            password: L('كلمة السرّ', 'Mot de passe'),
            forgot: L('نسيتها؟', 'Oublié ?'),
            showPass: L('ورّي كلمة السرّ', 'Afficher le mot de passe'),
            caps: L('انتبه: الـ Caps Lock مشعول.', 'Attention : la touche Verr. Maj est activée.'),
            submit: L('ادخل', 'Entrer'),
            wrong: t.auth.wrong,
            suspended: t.auth.suspended,
            tooMany: t.auth.tooMany,
            unconfirmed: t.auth.unconfirmed,
            unconfirmedLink: t.auth.unconfirmedLink,
            remember: t.v4public.rememberDevice,
          }}
        />
        {withCode && (
          <CodeDoor check={cached}>
            <p className="ax-or">
              <span>{L('ولا', 'ou')}</span>
            </p>
            {/* الباب بالكود (lib/sms.ts): الاسم والرقم، يجيه كود، ويدخل — كي يكون محلول من الإدارة */}
            {cached ? (
              <LinkWithNext id="login-code" to="code" locale={locale} className="ax-card">
                {codeCard}
              </LinkWithNext>
            ) : (
              <Link id="login-code" href={clientDoor(locale, typeof next === 'string' ? next : '', true)} className="ax-card">
                {codeCard}
              </Link>
            )}
          </CodeDoor>
        )}
        <p className="ax-swap">
          {L('ما عندكش حساب؟', 'Pas encore de compte ?')}{' '}
          {cached ? (
            <LinkWithNext id="login-signup" to="signup" locale={locale}>
              {L('أنشئ واحد في دقيقة', 'Créez-en un en une minute')}
            </LinkWithNext>
          ) : (
            <Link id="login-signup" href={signupHref}>
              {L('أنشئ واحد في دقيقة', 'Créez-en un en une minute')}
            </Link>
          )}
        </p>
      </section>

      {/* 2 · نسيت كلمة السرّ: الرقم (ولّا إيميل الشريك والفريق) ← صفحة الاسترجاع، وفيها تختار كيفاش */}
      <section className="ax-view" data-view="reset" hidden aria-labelledby="v-reset-h">
        <button className="ax-backv" type="button" data-back>
          <svg className="i" aria-hidden="true">
            <use href={iconHref('arrow')} />
          </svg>
          {L('رجوع', 'Retour')}
        </button>
        <span className="ax-badge-ic" aria-hidden="true">
          <Ic3d name="key" size={64} />
        </span>
        <h2 className="ax-h" id="v-reset-h" tabIndex={-1}>
          {L('نسيت كلمة السرّ؟', 'Mot de passe oublié ?')}
        </h2>
        <p className="ax-sub">
          {L(
            'يصير لكلّ واحد. اكتب نمرتك، ومن بعد تختار: كود على إيميلك، ولّا عون من اللّبنة يكلّمك.',
            'Ça arrive à tout le monde. Saisissez votre numéro, puis choisissez : un code par e-mail, ou un agent AL LABINA qui vous appelle.',
          )}
        </p>
        <ResetRequestFormDs locale={locale} />
      </section>
    </>
  )
}
