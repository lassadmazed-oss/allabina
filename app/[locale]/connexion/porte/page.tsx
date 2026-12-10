import AuthRuntime from '@/components/ds/auth/AuthRuntime'
import AuthShell from '@/components/ds/auth/AuthShell'
import LoginViews from '@/components/ds/auth/LoginViews'
import { getDict, toLocale } from '@/lib/i18n'

/**
 * «ادخل لحضيرتك» المخبّية (السرعة #4، المدير 10/12/2026). الصفحة الحيّة (../page.tsx) كانت تتحضّر في كلّ زيارة
 * (≈300 ms في الخادم، MISS ديما) على خاطر تقرا الجلسة والجهاز و«next» والكود. الزائر بلا جلسة (موش على localhost)
 * يجي لهنا من middleware.ts (cachedTwin) والعنوان في المتصفّح يقعد «/connexion»: نفس الشاشتين (LoginViews)، تتحضّر
 * مرّة وتتخبّى في الـCDN. ما فيها حتّى قراية في الخادم — `dynamic = 'error'` يوقّف البناء كان تزاد وحدة.
 * «next» من العنوان والكود من /api/code-door، في المتصفّح (DoorClient). noindex من connexion/layout.tsx.
 */
export const dynamic = 'error'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).auth.title }
}

export default async function LoginDoorPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return (
    <AuthShell locale={locale} flow="login" after={null}>
      <LoginViews locale={locale} t={t} withCode cached signupHref={`/${locale}/citoyen/entrer`} />
      <AuthRuntime fr={locale === 'fr'} />
    </AuthShell>
  )
}
