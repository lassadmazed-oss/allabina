import Shell from '@/components/Shell'
import { requireCitizen, spaceLinks } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { getBell } from '@/lib/notification-queries'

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

  const bell = await getBell(session.userId, t, locale)
  const unread = bell.unread

  return (
    <Shell
      locale={locale}
      t={t}
      spaceLabel={t.nav.citizenSpace}
      userName={session.fullName}
      bell={{ data: bell, allHref: base }}
      spaces={spaceLinks(session, locale, t.spaces, 'client')}
      items={[
        { href: base, label: t.nav.myDossier, badge: unread || undefined, icon: 'file' },
        { href: `${base}/projet`, label: t.nav.myProject, icon: 'home' },
        { href: `${base}/demandes/nouvelle`, label: t.nav.newRequest, icon: 'plus', short: t.app.short.newRequest },
        // مسار واحد (21/11/2026): الكلفة والاختيارات داخل «ابدأ مشروعك»
        { href: `/${locale}/commencer`, label: t.journey.title, icon: 'helmet', short: t.app.tabStart },
        { href: `${base}/profil`, label: t.nav.myProfile, icon: 'user', short: t.app.short.profile },
      ]}
    >
      {/* الشكل الجديد V2، المرحلة الخامسة (02/12/2026): نفس شكل شاشات الحضيرة (.v2-site) وزايد شكل الفضاءات (.v2-space) — app/globals.css */}
      <div className="v2-site v2-space">{children}</div>
    </Shell>
  )
}
