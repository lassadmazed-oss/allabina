import Link from 'next/link'
import { BrandLogo } from '@/components/Brand'
import { redirect } from 'next/navigation'
import { RedeemCodeForm } from '@/components/CitizenForms'
import Icon, { type IconName } from '@/components/Icon'
import { Banner, Field, Flash, btnGold, inputCls } from '@/components/ui'
import { requestPasswordResetAction, resetByAgentAction, resetByEmailAction } from '@/lib/actions/citizen-portal'
import { getSession, homeOf } from '@/lib/auth'
import { companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { isResetStep, type ResetStep } from '@/lib/password-reset'
import Turnstile from '@/components/Turnstile'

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
 */
export default async function ForgotPasswordPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ demande?: string; etape?: string; via?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const s = t.space

  const session = await getSession()
  if (session) redirect(homeOf(session, locale))

  const page = `/${locale}/citoyen/mot-de-passe`
  const id = isUuid(sp.demande ?? '') ? (sp.demande as string) : null
  // شريك ولّا عضو فريق («إيه، زيدهم»، 23/11/2026): كتب إيميل دخوله في الخطوة الأولى — لا طلب ولا اختيار،
  // الرمز يمشي لإيميل الدخول، ونفس الشاشة سواء كان للإيميل حساب ولّا لا
  const forAccount = sp.via === 'compte'
  const step: 'phone' | ResetStep = forAccount ? 'code' : !id ? 'phone' : isResetStep(sp.etape ?? '') ? (sp.etape as ResetStep) : 'choix'
  const at = (etape: ResetStep) => `${page}?demande=${id}&etape=${etape}`
  const byEmail = step === 'code' && sp.via === 'email'

  const codeForm = (
    <RedeemCodeForm
      locale={locale}
      identifier={forAccount ? 'email' : step === 'phone' ? 'either' : 'phone'}
      labels={{
        phone: forAccount ? s.resetAccountEmail : step === 'phone' ? s.resetIdentifier : t.citizens.phone,
        code: s.code,
        codeHint: s.codeHint,
        password: s.newPassword,
        passwordHint: forAccount ? s.resetAccountPasswordHint : t.err.password_short,
        password2: s.password2,
        submit: s.codeSubmit,
      }}
      errors={t.err}
    />
  )
  // «وإلّا هو يكلّم واحد عون من اللَّبنة»: رقم الشركة تحت كلّ نتيجة
  const callUs = (
    <p id="reset-call" className="mt-3 text-sm text-ink-soft">
      {s.resetCallUs}{' '}
      <a href={companyPhoneHref()} className="num font-bold text-brand underline underline-offset-4">
        {ltr(companyPhoneLabel())}
      </a>
    </p>
  )
  const choice = (icon: IconName, title: string, hint: string) => (
    <>
      <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand">
        <Icon name={icon} className="size-7" />
      </span>
      <span className="min-w-0 flex-1 text-start">
        <span className="display block text-lg font-bold text-brand">{title}</span>
        <span className="mt-0.5 block text-sm leading-6 text-ink-soft">{hint}</span>
      </span>
      <Icon name="chevron" className="size-5 shrink-0 text-faint rtl:-scale-x-100" />
    </>
  )
  const choiceCls = 'flex w-full cursor-pointer items-center gap-4 rounded-2xl border border-line bg-surface p-4 transition hover:border-brand sm:p-5'
  const card = 'mt-6 rounded-2xl border border-line bg-surface p-6'
  const textLink = 'font-semibold text-brand underline underline-offset-4'

  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4 py-10">
      <div className="w-full max-w-lg">
        <Link href={`/${locale}`} className="mx-auto block w-fit">
          <BrandLogo alt={t.brand} className="h-16 w-auto sm:h-20" />
        </Link>

        {/* ── 1. الرقم ── */}
        {step === 'phone' && (
          <>
            <div className={card}>
              <h1 className="display text-xl font-bold text-brand">{s.forgotTitle}</h1>
              <p className="mt-1 mb-5 text-sm text-muted">{s.forgotLede}</p>
              <Flash err={sp.err} t={t} />
              <form action={requestPasswordResetAction} className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
                <input type="hidden" name="locale" value={locale} />
                <Field label={s.resetIdentifier}>
                  <input id="fp-phone" name="phone" type="text" dir="ltr" required maxLength={254} autoComplete="username" className={inputCls} />
                </Field>
                <button type="submit" className={`${btnGold} min-h-12 px-6`}>
                  {s.forgotSubmit}
                </button>
                <Turnstile />
              </form>
            </div>
            <div className="mt-4 rounded-2xl border border-line bg-surface p-6">
              <h2 className="display text-lg font-bold text-brand">{s.codeTitle}</h2>
              <p className="mt-1 mb-5 text-sm text-muted">{s.codeLede}</p>
              {codeForm}
            </div>
          </>
        )}

        {/* ── 2. كيفاش تحبّ ترجّع حسابك؟ ── */}
        {step === 'choix' && (
          <div id="reset-choice" className="mt-6">
            <h1 className="display text-xl font-bold text-brand">{s.resetChooseTitle}</h1>
            <p className="mt-1 mb-4 text-sm text-muted">{s.resetChooseLede}</p>
            <ul className="grid gap-3">
              <li>
                <Link id="reset-by-email" href={at('email')} className={choiceCls}>
                  {choice('mail', s.resetByEmail, s.resetByEmailHint)}
                </Link>
              </li>
              <li>
                <form action={resetByAgentAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="demande" value={id ?? ''} />
                  <button id="reset-by-agent" type="submit" className={choiceCls}>
                    {choice('phone', s.resetByAgent, s.resetByAgentHint)}
                  </button>
                  <Turnstile />
                </form>
              </li>
            </ul>
            <p className="mt-4 text-sm">
              <Link href={at('code')} className={textLink}>
                {s.resetHaveCode}
              </Link>
            </p>
          </div>
        )}

        {/* ── 3. الإيميل ── */}
        {step === 'email' && (
          <div className={card}>
            <h1 className="display text-xl font-bold text-brand">{s.resetEmailTitle}</h1>
            <p className="mt-1 mb-5 text-sm leading-7 text-muted">{s.resetEmailLede}</p>
            <Flash err={sp.err} t={t} />
            <form action={resetByEmailAction} className="grid gap-4">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="demande" value={id ?? ''} />
              <Field label={t.citizens.email}>
                <input id="reset-email" name="email" type="email" dir="ltr" required maxLength={254} autoComplete="email" inputMode="email" className={inputCls} />
              </Field>
              <button type="submit" className={`${btnGold} min-h-12 px-6`}>
                {s.resetEmailSubmit}
              </button>
              <Turnstile />
            </form>
            <p className="mt-4 text-sm">
              <Link href={`${page}?demande=${id}`} className={textLink}>
                {s.resetOtherWay}
              </Link>
            </p>
          </div>
        )}

        {/* ── ما صار (فوق)، ثمّ 4: الرمز وكلمة السرّ الجديدة ── */}
        {(step === 'agent' || step === 'code') && (
          <div className={card}>
            {step === 'agent' && (
              <div id="reset-agent-sent" className="mb-5">
                <Banner tone="ok">{s.resetAgentSent}</Banner>
                {callUs}
              </div>
            )}
            {byEmail && (
              <div id="reset-email-sent" className="mb-5">
                <Banner tone="ok">{s.resetEmailSent}</Banner>
                {callUs}
              </div>
            )}
            {forAccount && (
              <div id="reset-account-sent" className="mb-5">
                <Banner tone="ok">{s.resetAccountSent}</Banner>
                {callUs}
              </div>
            )}
            <h1 className="display text-xl font-bold text-brand">{s.resetCodeTitle}</h1>
            <p className="mt-1 mb-5 text-sm text-muted">{forAccount ? s.resetAccountLede : s.codeLede}</p>
            {codeForm}
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-4 text-sm">
              {forAccount ? (
                <Link id="reset-account-again" href={page} className={textLink}>
                  {s.resetResend}
                </Link>
              ) : (
                <Link href={at('email')} className={textLink}>
                  {byEmail ? s.resetResend : s.resetByEmail}
                </Link>
              )}
              {step !== 'agent' && !forAccount && (
                <form action={resetByAgentAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="demande" value={id ?? ''} />
                  <button type="submit" className={`cursor-pointer ${textLink}`}>
                    {s.resetByAgent}
                  </button>
                  <Turnstile />
                </form>
              )}
            </div>
          </div>
        )}

        <p className="mt-4 text-center text-sm text-muted">
          <Link href={`/${locale}/connexion`} className={textLink}>
            {t.common.login}
          </Link>
        </p>
      </div>
    </div>
  )
}
