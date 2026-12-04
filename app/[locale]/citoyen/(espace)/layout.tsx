import Shell from '@/components/Shell'
import { requireCitizen, spaceLinks, spacesOf } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { getBell, getUnreadElsewhere } from '@/lib/notification-queries'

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

  // إشعارات الحريف برك (04/12/2026، صاحب المشروع: «الجرس كلّ فضاء وحدو»)، وعلى باب الشركة والإدارة اللي ما تقراش فيهم
  const [bell, elsewhere] = await Promise.all([getBell(session.userId, t, locale, 'client'), getUnreadElsewhere(session.userId, 'client', spacesOf(session))])
  const unread = bell.unread

  return (
    <Shell
      locale={locale}
      t={t}
      spaceLabel={t.nav.citizenSpace}
      userName={session.fullName}
      bell={{ data: bell, allHref: base, space: 'client' }}
      spaces={spaceLinks(session, locale, t.spaces, 'client', elsewhere)}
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
