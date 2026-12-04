import { headers } from 'next/headers'
import AuthScreen from '@/components/AuthScreen'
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

  const a = t.authScreen
  const signupHref = `/${locale}/citoyen/inscription${typeof next === 'string' ? `?next=${encodeURIComponent(next)}` : ''}`
  // على طريقة مزاد (03/12/2026): تصويرة على جنب، والكارت: التليفون بـ+216 وكلمة السرّ، «نسيت كلمة السرّ؟»، الكود، والتسجيل
  return (
    <AuthScreen
      locale={locale}
      t={t}
      title={a.welcome}
      below={
        <>
          <p>
            {a.noAccount}{' '}
            <Link id="login-signup" href={signupHref} className="font-semibold text-ink underline underline-offset-4">
              {a.createAccount}
            </Link>
          </p>
          <p>
            {a.company}{' '}
            <Link href={`/${locale}/pro`} className="font-semibold text-ink underline underline-offset-4">
              {a.companyLink}
            </Link>
          </p>
          {quick}
        </>
      }
    >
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
          phone: a.phone,
          emailOnly: a.email,
          useEmail: a.useEmail,
          usePhone: a.usePhone,
        }}
      />
      <p className="mt-4 text-center text-sm">
        <Link href={`/${locale}/citoyen/mot-de-passe`} className="tap inline-block font-semibold text-ink-soft underline-offset-4 hover:underline">
          {t.auth.forgot}
        </Link>
      </p>
      {withCode && (
        <p className="mt-2 text-center text-sm">
          <Link id="login-code" href={clientDoor(locale, typeof next === 'string' ? next : '', true)} className="font-semibold text-brand underline underline-offset-4">
            {t.sms.withCode}
          </Link>
        </p>
      )}
    </AuthScreen>
  )
}
