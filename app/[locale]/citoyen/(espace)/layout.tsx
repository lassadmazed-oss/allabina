import Shell from '@/components/Shell'
import { requireCitizen } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'

/**
 * فضاء المواطن (§2.1 · §12.1 «Espace personnel»). نفس الهيكل، وقائمة قصيرة:
 * ملفّي، مطلب جديد، المحاكي، معطياتي. الرقم على «ملفّي» إشعاراتٌ لم تُقرأ.
 */
export default async function CitizenLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const session = await requireCitizen(locale)
  const base = `/${locale}/citoyen`

  const { count: unread } = await sb().from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', session.userId).is('read_at', null)

  return (
    <Shell
      locale={locale}
      t={t}
      spaceLabel={t.nav.citizenSpace}
      userName={session.fullName}
      items={[
        { href: base, label: t.nav.myDossier, badge: unread || undefined, icon: 'file' },
        { href: `${base}/projet`, label: t.nav.myProject, icon: 'home' },
        { href: `${base}/demandes/nouvelle`, label: t.nav.newRequest, icon: 'plus', short: t.app.short.newRequest },
        { href: `/${locale}/simulateur`, label: t.nav.simulator, icon: 'calc', short: t.app.short.simulator },
        { href: `${base}/profil`, label: t.nav.myProfile, icon: 'user', short: t.app.short.profile },
      ]}
    >
      {children}
    </Shell>
  )
}
