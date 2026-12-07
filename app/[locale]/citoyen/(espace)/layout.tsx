import Shell from '@/components/Shell'
import { requireCitizen, spaceLinks, spacesOf } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { getBell, getUnreadElsewhere } from '@/lib/notification-queries'
import { clientChoicesCount, clientLastRating, getClientOverview } from '@/lib/client-space'

/**
 * فضاء الحريف (§2.1 · §12.1 «Espace personnel»). خمسة أبواب بالضبط كيما «استوديو التصميم» (07/12/2026، C1–C4):
 * تقدّم مشروعي (%) · الديفي والعقد · صور الورشة (عدد) · اختياراتي وحسابي (عدد) · اقتراحي وتجربتي (★).
 * كلّ باب يتعلّم حتّى على صفحاتو التابعة: المطلب وعرضو تحت «الديفي»، حضيرة أيّ مطلب تحت «الصور»، و«معطياتي» تحت «اختياراتي».
 * الإشعارات في الجرس.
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
  const [bell, elsewhere, overview, choices, rating] = await Promise.all([
    getBell(session.userId, t, locale, 'client'),
    getUnreadElsewhere(session.userId, 'client', spacesOf(session)),
    getClientOverview(session.citizenId),
    clientChoicesCount(session.citizenId),
    clientLastRating(session.citizenId),
  ])
  const d = t.clientSpace

  return (
    <Shell
      locale={locale}
      t={t}
      spaceLabel={t.nav.citizenSpace}
      userName={session.fullName}
      bell={{ data: bell, allHref: base, space: 'client' }}
      spaces={spaceLinks(session, locale, t.spaces, 'client', elsewhere)}
      items={[
        { href: base, exact: true, label: d.doors.progress, short: d.short.progress, icon: 'home', badge: overview.project ? `${overview.progress}%` : undefined },
        { href: `${base}/devis`, also: [`${base}/demandes`], label: d.doors.devis, short: d.short.devis, icon: 'file' },
        { href: `${base}/chantier`, also: [`${base}/demandes/*/chantier`], label: d.doors.photos, short: d.short.photos, icon: 'camera', badge: overview.photos || undefined },
        { href: `${base}/projet`, also: [`${base}/profil`], label: d.doors.choices, short: d.short.choices, icon: 'basket', badge: choices || undefined },
        { href: `${base}/avis`, label: d.doors.voice, short: d.short.voice, icon: 'star', badge: rating ? `★${rating}` : '★' },
      ]}
    >
      {/* الشكل الجديد V2، المرحلة الخامسة (02/12/2026): نفس شكل شاشات الحضيرة (.v2-site) وزايد شكل الفضاءات (.v2-space) — app/globals.css */}
      <div className="v2-site v2-space">{children}</div>
    </Shell>
  )
}
