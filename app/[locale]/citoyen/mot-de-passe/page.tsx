import Link from 'next/link'
import { redirect } from 'next/navigation'
import Turnstile from '@/components/Turnstile'
import AuthRuntime from '@/components/ds/auth/AuthRuntime'
import AuthShell, { AxAlert, AxFlash, errsOf } from '@/components/ds/auth/AuthShell'
import AxSubmit from '@/components/ds/auth/AxSubmit'
import { MailField } from '@/components/ds/auth/fields'
import RedeemFormDs from '@/components/ds/auth/RedeemFormDs'
import ResetRequestFormDs from '@/components/ds/auth/ResetRequestFormDs'
import { Ic3d, pick } from '@/components/ds/parts'
import { resetByAgentAction, resetByEmailAction, resetBySmsAction } from '@/lib/actions/citizen-portal'
import { getSession, homeOf } from '@/lib/auth'
import { companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { isUuid } from '@/lib/form'
import { ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { isResetStep, type ResetStep } from '@/lib/password-reset'
import { codeFlow } from '@/lib/phone-codes'
import { devResetSmsCode } from '@/lib/reset-sms'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).space.forgotTitle }
}

/**
 * كلمة السرّ المنسيّة، بلا SMS — صاحب المشروع (23/11/2026): «يا إمّا جيميل ولّا يكلّمو عون من اللَّبنة …
 * وإذا ما عندوش ميل نحلّولو الصفحة متاع الميل … وإذا تعرّض مشكلة يكلّموه ولّا هو يكلّم عون».
 *
 * شاشة بشاشة («كلّ بوطون يهزّني لانترفاس أخرى»):
 *   1. الرقم.
 *   2. «كيفاش تحبّ ترجّع حسابك؟»: رمز على إيميلي · عون من اللَّبنة يكلّمني.
 *   3. الإيميل (يكتبه دائماً: الرمز يمشي وحده كان هو المسجَّل في الحساب) — أو تأكيد طلب الاتّصال.
 *   4. الرمز وكلمة السرّ الجديدة.
 *
 * الصفحة لا تقرأ الطلب من القاعدة أصلاً: نفس الشاشات لرقم له ملفّ، لرقم بلا ملفّ، ولإيميل مسجّل أو لا —
 * لا تكشف من له ملفّ ولا أيّ إيميل مسجّل. العنوان يحمل معرّف الطلب وحده، لا رقماً ولا إيميلاً.
 * ونفس الصفحة تفعّل حساب من فتحت له الإدارة ملفّاً («عندي رمز»).
 *
 * في إطار connexion.html (07/12/2026): «نسيت كلمة السرّ؟»، «اكتب الكود» و«كلمة سرّ جديدة» (في فورمولار واحد: الخادم
 * ياخذهم مع بعض)، والحضيرة على جنب. «تبدّلت كلمة السرّ» هي الرسالة في الفضاء اللي يدخللو (الفعل يدخّلو وحدو).
 * «عندي رمز» من الشاشة الأولى ولّى شاشة وحدها (?etape=code بلا طلب).
 */
export default async function ForgotPasswordPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ demande?: string; etape?: string; via?: string; sms?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const s = t.space
  const L = pick(locale)

  const session = await getSession()
  if (session) redirect(homeOf(session, locale))

  const page = `/${locale}/citoyen/mot-de-passe`
  const id = isUuid(sp.demande ?? '') ? (sp.demande as string) : null
  // شريك ولّا عضو فريق («إيه، زيدهم»، 23/11/2026): كتب إيميل دخوله في الخطوة الأولى — لا طلب ولا اختيار،
  // الرمز يمشي لإيميل الدخول، ونفس الشاشة سواء كان للإيميل حساب ولّا لا
  const forAccount = sp.via === 'compte'
  // «عندي رمز» بلا طلب (رمز أملاه عون، ولّا تفعيل ملفّ فتحتو الإدارة): الرقم ولّا الإيميل، الرمز وكلمة السرّ
  const haveCode = !forAccount && !id && sp.etape === 'code'
  // «كود SMS على نمرتي» (10/12/2026): معرّف طلب الكود في العنوان، لا رقم — بلاش منّو، شاشة الاختيار
  const smsId = isUuid(sp.sms ?? '') ? (sp.sms as string) : null
  const asked = isResetStep(sp.etape ?? '') && !(sp.etape === 'sms' && !smsId) ? (sp.etape as ResetStep) : 'choix'
  const step: 'phone' | 'have' | ResetStep = forAccount ? 'code' : !id ? (haveCode ? 'have' : 'phone') : asked
  const at = (etape: ResetStep) => `${page}?demande=${id}&etape=${etape}`
  // الدخول بالكود محلول (الإدارة، ولّا جهاز التطوير): «كود SMS» يبان في الاختيار للناس الكلّ — الرقم ما يتكشفش
  const smsOn = step === 'choix' ? Boolean(await codeFlow()) : false
  const devSms = step === 'sms' && smsId ? await devResetSmsCode(smsId) : null
  const byEmail = step === 'code' && sp.via === 'email'

  const icons = { mail: <Ic3d name="mail" size={24} />, key: <Ic3d name="key" size={24} eager /> }
  const redeem = (identifier: 'phone' | 'email' | 'either', sms?: string) => (
    <RedeemFormDs
      locale={locale}
      identifier={identifier}
      sms={sms}
      digits={sms ? 6 : 8}
      icons={icons}
      errors={errsOf(t, ['phone_invalid', 'email_invalid', 'password_short', 'password_short_staff', 'password_mismatch', 'account_code_invalid', 'form_too_many', 'form_busy'])}
      x={{
        by: L('بأشنوّة تدخل؟', 'Vous entrez avec…'),
        phone: identifier === 'phone' ? t.citizens.phone : L('نمرة التليفون', 'Numéro de téléphone'),
        mail: forAccount ? s.resetAccountEmail : L('الإيميل اللي تدخل بيه', 'L’e-mail de connexion'),
        code: s.code,
        codeHint: sms ? L('ستّة أرقام، وصلوك في رسالة. يُستعمل مرّة واحدة.', 'Six chiffres, reçus par SMS. Utilisable une seule fois.') : s.codeHint,
        digit: L('الرقم {i} من {n}', 'Chiffre {i} sur {n}'),
        password: s.newPassword,
        passwordHint: forAccount ? s.resetAccountPasswordHint : undefined,
        password2: s.password2,
        submit: s.codeSubmit,
      }}
    />
  )
  // «وإلّا هو يكلّم واحد عون من اللَّبنة»: رقم الشركة تحت كلّ نتيجة
  const callUs = (
    <p id="reset-call" className="ax-call">
      {s.resetCallUs}{' '}
      <a href={companyPhoneHref()} dir="ltr">
        {companyPhoneLabel()}
      </a>
    </p>
  )
  const back = (href: string) => (
    <Link className="ax-backv" href={href}>
      <svg className="i" aria-hidden="true">
        <use href="#i-arrow" />
      </svg>
      {L('رجوع', 'Retour')}
    </Link>
  )
  const badge = (name: string) => (
    <span className="ax-badge-ic" aria-hidden="true">
      <Ic3d name={name} size={64} eager />
    </span>
  )
  const go = (
    <span className="ax-card-go" aria-hidden="true">
      <svg className="i">
        <use href="#i-arrow" />
      </svg>
    </span>
  )
  const card = (icon: string, title: string, hint: string) => (
    <>
      <span className="ax-tile" aria-hidden="true">
        <Ic3d name={icon} size={33} eager />
      </span>
      <span className="ax-card-t">
        <b>{title}</b>
        <small>{hint}</small>
      </span>
      {go}
    </>
  )
  const login = (
    <p className="ax-swap">
      {L('تفكّرتها؟', 'Vous vous en souvenez ?')}{' '}
      <Link href={`/${locale}/connexion`}>{t.common.login}</Link>
    </p>
  )

  return (
    <AuthShell locale={locale} flow="login">
      {/* ── 1. الرقم ── */}
      {step === 'phone' && (
        <section className="ax-view" data-view="reset" data-root aria-labelledby="v-reset-h">
          {back(`/${locale}/connexion`)}
          {badge('key')}
          <h1 className="ax-h" id="v-reset-h" tabIndex={-1}>
            {s.forgotTitle}
          </h1>
          <p className="ax-sub">{s.forgotLede}</p>
          <AxFlash err={sp.err} t={t} />
          <ResetRequestFormDs locale={locale} idPrefix="fp" />
          <p className="ax-or">
            <span>{L('ولا', 'ou')}</span>
          </p>
          <Link id="reset-have-code" className="ax-card" href={`${page}?etape=code`}>
            {card('shield', s.codeTitle, L('رمز من ثمانية أرقام، بالإيميل ولّا من عون اللّبنة', 'Un code à huit chiffres, par e-mail ou dicté par un agent'))}
          </Link>
          {login}
        </section>
      )}

      {/* ── «عندي رمز» ── */}
      {step === 'have' && (
        <section className="ax-view" data-view="code" data-root aria-labelledby="v-code-h">
          {back(page)}
          {badge('mail')}
          <h1 className="ax-h" id="v-code-h" tabIndex={-1}>
            {s.codeTitle}
          </h1>
          <p className="ax-sub">{s.codeLede}</p>
          {redeem('either')}
          {login}
        </section>
      )}

      {/* ── 2. كيفاش تحبّ ترجّع حسابك؟ ── */}
      {step === 'choix' && (
        <section className="ax-view" id="reset-choice" data-view="choice" data-root aria-labelledby="v-choice-h">
          {back(page)}
          {badge('key')}
          <h1 className="ax-h" id="v-choice-h" tabIndex={-1}>
            {s.resetChooseTitle}
          </h1>
          <p className="ax-sub">{smsOn ? L('اختار الطريقة اللي تساعدك: بالرمز تختار كلمة سرّ جديدة.', 'Choisissez ce qui vous convient : le code sert à choisir un nouveau mot de passe.') : s.resetChooseLede}</p>
          <AxFlash err={sp.err} t={t} />
          <div className="ax-choices">
            {smsOn && (
              <form action={resetBySmsAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="demande" value={id ?? ''} />
                <button id="reset-by-sms" type="submit" className="ax-card">
                  {card('phone', L('كود SMS على نمرتي', 'Un code par SMS'), L('ستّة أرقام في رسالة على نمرة التليفون اللي تدخل بيها', 'Six chiffres par SMS sur le numéro avec lequel vous vous connectez'))}
                </button>
                <Turnstile />
              </form>
            )}
            <Link id="reset-by-email" href={at('email')} className="ax-card">
              {card('mail', s.resetByEmail, s.resetByEmailHint)}
            </Link>
            <form action={resetByAgentAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="demande" value={id ?? ''} />
              <button id="reset-by-agent" type="submit" className="ax-card">
                {card('headset', s.resetByAgent, s.resetByAgentHint)}
              </button>
              <Turnstile />
            </form>
          </div>
          <p className="ax-swap">
            <Link href={at('code')}>{s.resetHaveCode}</Link>
          </p>
        </section>
      )}

      {/* ── 3. الإيميل ── */}
      {step === 'email' && (
        <section className="ax-view" data-view="email" data-root aria-labelledby="v-email-h">
          {back(`${page}?demande=${id}`)}
          {badge('mail')}
          <h1 className="ax-h" id="v-email-h" tabIndex={-1}>
            {s.resetEmailTitle}
          </h1>
          <p className="ax-sub">{s.resetEmailLede}</p>
          <AxFlash err={sp.err} t={t} />
          <form id="reset-email-form" className="ax-form" data-form="email" action={resetByEmailAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="demande" value={id ?? ''} />
            <MailField id="reset-email" label={t.citizens.email} icon={icons.mail} required autoFocus />
            <AxSubmit id="reset-email-submit" label={s.resetEmailSubmit} kind="reset" />
            <Turnstile />
          </form>
          <p className="ax-swap">
            <Link href={`${page}?demande=${id}`}>{s.resetOtherWay}</Link>
          </p>
        </section>
      )}

      {/* ── كود الـSMS وكلمة السرّ الجديدة (10/12/2026) ── */}
      {step === 'sms' && smsId && (
        <section className="ax-view" data-view="code" data-root aria-labelledby="v-code-h">
          {back(`${page}?demande=${id}`)}
          {badge('phone')}
          <div id="reset-sms-sent" className="ax-sent">
            <AxAlert tone="ok">
              {L(
                'كان النمرة هذي هي اللي تدخل بيها لحسابك، بعثنالك عليها كود من ستّة أرقام في رسالة. الكود صالح دقايق.',
                'Si c’est le numéro avec lequel vous vous connectez, un code à six chiffres vous a été envoyé par SMS. Il est valable quelques minutes.',
              )}
            </AxAlert>
            {devSms && (
              <AxAlert tone="warn" id="reset-sms-dev">
                {t.sms.devNote} <b dir="ltr">{ltr(devSms)}</b>
              </AxAlert>
            )}
            {callUs}
          </div>
          <h1 className="ax-h" id="v-code-h" tabIndex={-1}>
            {s.resetCodeTitle}
          </h1>
          <p className="ax-sub">{L('اكتب نمرتك، الكود اللي وصلك في الرسالة، واختار كلمة سرّك الجديدة.', 'Saisissez votre numéro, le code reçu par SMS et votre nouveau mot de passe.')}</p>
          {redeem('phone', smsId)}
          <p className="ax-swap">
            <Link href={`${page}?demande=${id}`}>{s.resetOtherWay}</Link>
          </p>
        </section>
      )}

      {/* ── ما صار (فوق)، ثمّ 4: الرمز وكلمة السرّ الجديدة ── */}
      {(step === 'agent' || step === 'code') && (
        <section className="ax-view" data-view="code" data-root aria-labelledby="v-code-h">
          {back(forAccount ? page : `${page}?demande=${id}`)}
          {badge('mail')}
          {step === 'agent' && (
            <div id="reset-agent-sent" className="ax-sent">
              <AxAlert tone="ok">{s.resetAgentSent}</AxAlert>
              {callUs}
            </div>
          )}
          {byEmail && (
            <div id="reset-email-sent" className="ax-sent">
              <AxAlert tone="ok">{s.resetEmailSent}</AxAlert>
              {callUs}
            </div>
          )}
          {forAccount && (
            <div id="reset-account-sent" className="ax-sent">
              <AxAlert tone="ok">{s.resetAccountSent}</AxAlert>
              {callUs}
            </div>
          )}
          <h1 className="ax-h" id="v-code-h" tabIndex={-1}>
            {s.resetCodeTitle}
          </h1>
          <p className="ax-sub">{forAccount ? s.resetAccountLede : s.codeLede}</p>
          {redeem(forAccount ? 'email' : 'phone')}
          <div className="ax-alt">
            {forAccount ? (
              <Link id="reset-account-again" href={page} className="ax-link">
                {s.resetResend}
              </Link>
            ) : (
              <Link href={at('email')} className="ax-link">
                {byEmail ? s.resetResend : s.resetByEmail}
              </Link>
            )}
            {step !== 'agent' && !forAccount && (
              <form action={resetByAgentAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="demande" value={id ?? ''} />
                <button type="submit" className="ax-link">
                  {s.resetByAgent}
                </button>
                <Turnstile />
              </form>
            )}
          </div>
        </section>
      )}
      <AuthRuntime fr={locale === 'fr'} />
    </AuthShell>
  )
}
