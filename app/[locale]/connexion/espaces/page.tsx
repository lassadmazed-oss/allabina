import { redirect } from 'next/navigation'
import AlreadyInDs from '@/components/ds/auth/AlreadyInDs'
import { getSession, homeOf, spacesOf } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).spaces.title }
}

/**
 * «فضاءاتك» (المدير، 08/12/2026، من «Needs» متاع الوكيل 2): حساب عندو أكثر من فضاء (حريف وشركة وفريق) يختار وين يدخل،
 * بعد الدخول (loginAction) ومن «فضائي» في الرأس (lib/header-account.ts). نفس القائمة اللي تبان في /connexion كي يكون
 * داخل (AlreadyInDs)، بعنوان «فضاءاتك». فضاء واحد: يدخلو مباشرة؛ ما دخلش: الدخول. noindex من ../layout.tsx.
 */
export default async function SpacesPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const session = await getSession()
  if (!session) redirect(`/${locale}/connexion`)
  if (spacesOf(session).length < 2) redirect(homeOf(session, locale))
  return <AlreadyInDs locale={locale} t={getDict(locale)} session={session} back="connexion" choose />
}
