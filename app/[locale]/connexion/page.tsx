import { headers } from 'next/headers'
import Link from 'next/link'
import { DevLogin } from '@/components/AccountGate'
import Turnstile from '@/components/Turnstile'
import AlreadyInDs from '@/components/ds/auth/AlreadyInDs'
import AuthRuntime from '@/components/ds/auth/AuthRuntime'
import AuthShell from '@/components/ds/auth/AuthShell'
import { SiteArt } from '@/components/ds/auth/AuthArt'
import AxSubmit from '@/components/ds/auth/AxSubmit'
import LoginFormDs from '@/components/ds/auth/LoginFormDs'
import { Ic3d, pick } from '@/components/ds/parts'
import { requestPasswordResetAction } from '@/lib/actions/citizen-portal'
import { getSession } from '@/lib/auth'
import { devLoginEnabled } from '@/lib/dev-login'
import { codeFlow } from '@/lib/phone-codes'
import { clientDoor } from '@/lib/sms'
import { getDict, toLocale } from '@/lib/i18n'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).auth.title }
}

/**
 * «ادخل لحضيرتك» = connexion.html متاع التصميم كيما هو (07/12/2026): العمود متاع الفورمولار والحضيرة اللي تشعل على
 * جنب. الدخول بالتليفون ولّا بالإيميل (loginAction كيما قبل)، «نسيتها؟» يحلّ شاشة «نسيت كلمة السرّ؟» (والرابط
 * /connexion#reset) اللي تبعث للاسترجاع الحقيقي (requestPasswordResetAction: رمز على الإيميل ولّا عون يكلّمك — بلا
 * SMS)، «ادخل بكود SMS» يمشي للباب بالكود كي يكون محلول، والتسجيل.
 *
 * ما فماش في التصميم وتزاد بشكلو: غلطات الخادم فوق الزرّ، «أنت داخل بهذا الحساب» لصاحب الجلسة، وأزرار حسابات
 * التجربة على جهاز التطوير وحدو. الصفحة تقرا الجلسة (والكود يقرا الإعداد والجهاز): ما تتخبّاش.
 */
export default async function LoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ next?: string; dev?: string }>
}) {
  const locale = toLocale((await params).locale)
  const { next, dev } = await searchParams
  const t = getDict(locale)
  const L = pick(locale)

  const session = await getSession()
  // حسابات التجربة بضغطة — على جهاز التطوير وحده (lib/dev-login.ts)
  const quick = devLoginEnabled((await headers()).get('host')) ? <DevLogin locale={locale} t={t} missing={dev === 'missing'} /> : null
  // داخلٌ أصلاً: نقول له بأيّ حساب، بدل إرساله إلى فضائه بلا كلمة
  if (session) {
    return (
      <AlreadyInDs locale={locale} t={t} session={session} back="connexion" next={typeof next === 'string' ? next : undefined}>
        {quick}
      </AlreadyInDs>
    )
  }

  const withCode = (await codeFlow()) !== null
  const signupHref = `/${locale}/citoyen/entrer${typeof next === 'string' ? `?next=${encodeURIComponent(next)}` : ''}`
  const ok = (
    <span className="ax-ok" aria-hidden="true">
      <svg className="i" aria-hidden="true">
        <use href="#i-check" />
      </svg>
    </span>
  )

  return (
    <AuthShell locale={locale} flow="login" art={<SiteArt locale={locale} />}>
      {/* 1 · الدخول */}
      <section className="ax-view" data-view="login" data-root aria-labelledby="v-login-h">
        <p className="ax-kick">
          <span className="ax-tile ax-tile--s" aria-hidden="true">
            <Ic3d name="key" size={33} eager />
          </span>
          {L('فضاء الحريف', 'Espace client')}
        </p>
        <h1 className="ax-h" id="v-login-h" tabIndex={-1}>
          {L('ادخل لحضيرتك', 'Entrez dans votre chantier')}
        </h1>
        <p className="ax-sub">{L('نمرتك وكلمة السرّ، وحضيرتك تشعل قدّامك.', 'Votre numéro et votre mot de passe, et votre chantier s’allume.')}</p>
        <LoginFormDs
          locale={locale}
          next={typeof next === 'string' ? next : undefined}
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
          }}
        />
        {withCode && (
          <>
            <p className="ax-or">
              <span>{L('ولا', 'ou')}</span>
            </p>
            {/* الباب بالكود (lib/sms.ts): الاسم والرقم، يجيه كود، ويدخل — كي يكون محلول من الإدارة */}
            <Link id="login-code" href={clientDoor(locale, typeof next === 'string' ? next : '', true)} className="ax-card">
              <span className="ax-tile" aria-hidden="true">
                <Ic3d name="phone" size={33} eager />
              </span>
              <span className="ax-card-t">
                <b>{L('ادخل بكود SMS', 'Entrer avec un code SMS')}</b>
                <small>{L('6 أرقام توصلك في رسالة، وتدخل', '6 chiffres par SMS, et vous entrez')}</small>
              </span>
              <span className="ax-card-go" aria-hidden="true">
                <svg className="i">
                  <use href="#i-arrow" />
                </svg>
              </span>
            </Link>
          </>
        )}
        <p className="ax-swap">
          {L('ما عندكش حساب؟', 'Pas encore de compte ?')}{' '}
          <Link id="login-signup" href={signupHref}>
            {L('أنشئ واحد في دقيقة', 'Créez-en un en une minute')}
          </Link>
        </p>
        {quick}
      </section>

      {/* 2 · نسيت كلمة السرّ: الرقم (ولّا إيميل الشريك والفريق) ← صفحة الاسترجاع، وفيها تختار كيفاش */}
      <section className="ax-view" data-view="reset" hidden aria-labelledby="v-reset-h">
        <button className="ax-backv" type="button" data-back>
          <svg className="i" aria-hidden="true">
            <use href="#i-arrow" />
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
        <form className="ax-form" data-form="reset" action={requestPasswordResetAction}>
          <input type="hidden" name="locale" value={locale} />
          <div className="ax-seg" role="radiogroup" aria-label={L('بأشنوّة تدخل؟', 'Vous entrez avec…')}>
            <span className="ax-seg-thumb" aria-hidden="true"></span>
            <label>
              <input type="radio" name="by" value="phone" defaultChecked />
              <span>{L('بالتليفون', 'Par téléphone')}</span>
            </label>
            <label>
              <input type="radio" name="by" value="mail" />
              <span>{L('بالإيميل', 'Par e-mail')}</span>
            </label>
          </div>
          <div className="ax-f" data-by="phone">
            <label className="ax-l" htmlFor="rs-phone">
              {L('نمرة التليفون', 'Numéro de téléphone')}
            </label>
            <div className="ax-box" dir="ltr">
              <span className="ax-cc">
                <svg aria-hidden="true">
                  <use href="#i-tn" />
                </svg>
                +216
              </span>
              <input className="ax-in ax-tel" id="rs-phone" name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="20 123 456" required data-tel data-autofocus aria-describedby="rs-phone-err" />
              {ok}
            </div>
            <p className="ax-err" id="rs-phone-err">
              <span></span>
            </p>
          </div>
          {/* الشريك وفريق اللّبنة يدخلو بالإيميل: الرمز يمشيلهم على إيميل الدخول (نفس الخانة للخادم) */}
          <div className="ax-f" data-by="mail" hidden>
            <label className="ax-l" htmlFor="rs-mail">
              {L('الإيميل اللي تدخل بيه', 'L’e-mail de connexion')}
            </label>
            <div className="ax-box" dir="ltr">
              <span className="ax-ic">
                <Ic3d name="mail" size={24} />
              </span>
              <input className="ax-in" id="rs-mail" name="phone" type="email" inputMode="email" autoComplete="username" placeholder="nom@exemple.com" required maxLength={254} disabled data-mail data-autofocus aria-describedby="rs-mail-err" />
              {ok}
            </div>
            <p className="ax-err" id="rs-mail-err">
              <span></span>
            </p>
          </div>
          <AxSubmit label={L('كمّل', 'Continuer')} kind="reset" />
          <Turnstile />
        </form>
      </section>
      <AuthRuntime fr={locale === 'fr'} />
    </AuthShell>
  )
}
