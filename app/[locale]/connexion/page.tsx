import { headers } from 'next/headers'
import { BrandLogo, BrandMark } from '@/components/Brand'
import Link from 'next/link'
import { AlreadyIn, DevLogin } from '@/components/AccountGate'
import LoginForm from '@/components/LoginForm'
import { getSession } from '@/lib/auth'
import { devLoginEnabled } from '@/lib/dev-login'
import { codeFlow } from '@/lib/phone-codes'
import { clientDoor } from '@/lib/sms'
import { getDict, toLocale } from '@/lib/i18n'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).auth.title }
}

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

  const session = await getSession()
  // حسابات التجربة بضغطة — على جهاز التطوير وحده (lib/dev-login.ts)
  const quick = devLoginEnabled((await headers()).get('host')) ? <DevLogin locale={locale} t={t} missing={dev === 'missing'} /> : null
  // داخلٌ أصلاً: نقول له بأيّ حساب، بدل إرساله إلى فضائه بلا كلمة
  if (session) {
    return (
      <AlreadyIn locale={locale} t={t} session={session} back="connexion" next={typeof next === 'string' ? next : undefined}>
        {quick}
      </AlreadyIn>
    )
  }

  const withCode = (await codeFlow()) !== null

  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4 py-10">
      <div className="w-full max-w-sm">
        <Link href={`/${locale}`} className="mx-auto block w-fit">
          <BrandLogo alt={t.brand} className="h-16 w-auto sm:h-20" />
        </Link>
        <div className="mt-6 rounded-2xl border border-line bg-surface p-6">
          <h1 className="display text-xl font-bold text-brand">{t.auth.title}</h1>
          <p className="mt-1 mb-5 text-sm text-muted">{t.auth.lede}</p>
          <LoginForm
            locale={locale}
            next={typeof next === 'string' ? next : undefined}
            labels={{
              email: t.auth.email,
              password: t.auth.password,
              submit: t.auth.submit,
              wrong: t.auth.wrong,
              suspended: t.auth.suspended,
              tooMany: t.auth.tooMany,
              unconfirmed: t.auth.unconfirmed,
              unconfirmedLink: t.auth.unconfirmedLink,
            }}
          />
        </div>
        <p className="mt-4 text-center text-sm">
          <Link href={`/${locale}/citoyen/mot-de-passe`} className="font-semibold text-brand underline underline-offset-4">
            {t.auth.forgot}
          </Link>
        </p>
        {withCode && (
          <p className="mt-3 text-center text-sm">
            <Link id="login-code" href={clientDoor(locale, typeof next === 'string' ? next : '', true)} className="font-semibold text-brand underline underline-offset-4">
              {t.sms.withCode}
            </Link>
          </p>
        )}
        <p className="mt-3 text-center text-sm text-muted">
          {t.auth.citizenNoAccount}{' '}
          <Link href={`/${locale}/citoyen/inscription${typeof next === 'string' ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-semibold text-brand underline underline-offset-4">
            {t.auth.citizenSignup}
          </Link>
        </p>
        <p className="mt-1 text-center text-sm text-muted">
          {t.auth.noAccount}{' '}
          <Link href={`/${locale}/fournisseur/inscription`} className="font-semibold text-brand underline underline-offset-4">
            {t.auth.signup}
          </Link>
        </p>
        {quick}
      </div>
    </div>
  )
}
