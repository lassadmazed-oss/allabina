import { headers } from 'next/headers'
import { DevLogin } from '@/components/AccountGate'
import AlreadyInDs from '@/components/ds/auth/AlreadyInDs'
import AuthRuntime from '@/components/ds/auth/AuthRuntime'
import AuthShell from '@/components/ds/auth/AuthShell'
import LoginViews from '@/components/ds/auth/LoginViews'
import { getSession } from '@/lib/auth'
import { devLoginEnabled } from '@/lib/dev-login'
import { codeFlow } from '@/lib/phone-codes'
import { getDict, toLocale } from '@/lib/i18n'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).auth.title }
}

/**
 * «ادخل لحضيرتك» = connexion.html متاع التصميم (07/12/2026)، في كارت واحد في الوسط من 08/12/2026 (AuthShell، بلا الرسمة اللي
 * على جنب). الدخول بالتليفون ولّا بالإيميل (loginAction كيما قبل)، «نسيتها؟» يحلّ شاشة «نسيت كلمة السرّ؟» (والرابط
 * /connexion#reset) اللي تبعث للاسترجاع الحقيقي (requestPasswordResetAction: رمز على الإيميل ولّا عون يكلّمك — بلا
 * SMS)، «ادخل بكود SMS» يمشي للباب بالكود كي يكون محلول، والتسجيل.
 *
 * ما فماش في التصميم وتزاد بشكلو: غلطات الخادم فوق الزرّ، «أنت داخل بهذا الحساب» لصاحب الجلسة، وأزرار حسابات
 * التجربة على جهاز التطوير وحدو. الصفحة تقرا الجلسة (والكود يقرا الإعداد والجهاز): ما تتخبّاش.
 *
 * السرعة #4 (المدير 10/12/2026): الشاشتين في components/ds/auth/LoginViews.tsx. الزائر بلا جلسة على الموقع (موش
 * localhost) ياخو نسختهم المخبّية connexion/porte (middleware.ts، cachedTwin)، و«next» والكود يتكمّلو في المتصفّح.
 * هذي تقعد لصاحب الجلسة، لجهاز التطوير، ولـ?dev=…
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

  return (
    <AuthShell locale={locale} flow="login" after={quick}>
      <LoginViews locale={locale} t={t} next={typeof next === 'string' ? next : undefined} withCode={withCode} signupHref={signupHref} />
      <AuthRuntime fr={locale === 'fr'} />
    </AuthShell>
  )
}
