import Link from 'next/link'
import { BrandLogo, BrandMark } from '@/components/Brand'
import { redirect } from 'next/navigation'
import { RedeemCodeForm } from '@/components/CitizenForms'
import { Banner, Field, Flash, btnGhost, inputCls } from '@/components/ui'
import { requestPasswordResetAction } from '@/lib/actions/citizen-portal'
import { getSession, homeOf } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).space.forgotTitle }
}

/**
 * كلمة السرّ المنسيّة، بلا SMS: المواطن يكتب رقمه، عون يتّصل به على نفس
 * الرقم ويمليه رمزاً، وبالرمز يختار كلمة جديدة. نفس الصفحة تفعّل حساب من
 * فتحت له الإدارة ملفّاً. والجواب واحد سواء كان للرقم ملفّ أم لا.
 */
export default async function ForgotPasswordPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ sent?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)

  const session = await getSession()
  if (session) redirect(homeOf(session, locale))

  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4 py-10">
      <div className="w-full max-w-lg">
        <Link href={`/${locale}`} className="mx-auto block w-fit">
          <BrandLogo alt={t.brand} className="h-16 w-auto sm:h-20" />
        </Link>

        <div className="mt-6 rounded-2xl border border-line bg-surface p-6">
          <h1 className="display text-xl font-bold text-brand">{t.space.forgotTitle}</h1>
          <p className="mt-1 mb-5 text-sm text-muted">{t.space.forgotLede}</p>
          <Flash err={sp.err} t={t} />
          {sp.sent ? (
            <Banner tone="ok">{t.space.forgotSent}</Banner>
          ) : (
            <form action={requestPasswordResetAction} className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
              <input type="hidden" name="locale" value={locale} />
              <Field label={t.citizens.phone}>
                <input id="fp-phone" name="phone" type="tel" dir="ltr" required inputMode="tel" autoComplete="username" className={inputCls} />
              </Field>
              <button type="submit" className={btnGhost}>
                {t.space.forgotSubmit}
              </button>
            </form>
          )}
        </div>

        <div className="mt-4 rounded-2xl border border-line bg-surface p-6">
          <h2 className="display text-lg font-bold text-brand">{t.space.codeTitle}</h2>
          <p className="mt-1 mb-5 text-sm text-muted">{t.space.codeLede}</p>
          <RedeemCodeForm
            locale={locale}
            labels={{
              phone: t.citizens.phone,
              code: t.space.code,
              codeHint: t.space.codeHint,
              password: t.space.newPassword,
              passwordHint: t.err.password_short,
              password2: t.space.password2,
              submit: t.space.codeSubmit,
            }}
            errors={t.err}
          />
        </div>

        <p className="mt-4 text-center text-sm text-muted">
          <Link href={`/${locale}/connexion`} className="font-semibold text-brand underline underline-offset-4">
            {t.common.login}
          </Link>
        </p>
      </div>
    </div>
  )
}
