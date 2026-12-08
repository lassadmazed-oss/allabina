import SpaceFrame, { type Door } from '@/components/espaces/SpaceFrame'
import { requireCitizen, spaceLinks, spacesOf } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { getBell, getUnreadElsewhere } from '@/lib/notification-queries'
import { tasksLink } from '@/lib/spaces'

/**
 * فضاء الحريف (V4, order F — owner's go 07/12/2026: "a linear line with simple stuff"): the same frame as the partner
 * space (`SpaceFrame lean`: the slim dark bar, the account sheet with the language, the bell of this space only) and
 * three doors instead of five:
 *  1. «مشروعي»: the home (house, 7 bars, next step, who answers me, «شنوّة صار»); the quote and the contract, every
 *     request and its offer, the site photos live under it (`also`) and open from the home's band or «⋯»
 *  2. «اختياراتي»: the board of picks
 *  3. «حسابي»: my details; «اقتراحي وتجربتي» lives under it
 * Every old address is kept: nothing is deleted, each page sits under one door.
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
  const h = t.v4espaces.home

  // إشعارات الحريف برك (04/12/2026، صاحب المشروع: «الجرس كلّ فضاء وحدو»)، وعلى باب الشركة والإدارة اللي ما تقراش فيهم
  const [bell, elsewhere] = await Promise.all([getBell(session.userId, t, locale, 'client'), getUnreadElsewhere(session.userId, 'client', spacesOf(session))])

  const doors: Door[] = [
    { href: base, exact: true, label: h.doors.project, short: h.short.project, ai: 'house', also: [`${base}/devis`, `${base}/demandes`, `${base}/chantier`] },
    { href: `${base}/projet`, label: h.doors.choices, short: h.short.choices, ai: 'sofa' },
    { href: `${base}/profil`, label: h.doors.me, short: h.short.me, ai: 'avatar', also: [`${base}/avis`] },
  ]

  return (
    <SpaceFrame
      locale={locale}
      t={t}
      space="client"
      spaceLabel={t.nav.citizenSpace}
      home={base}
      userName={session.fullName}
      doors={doors}
      bell={{ data: bell, allHref: `${base}?nouvelles=1`, space: 'client' }}
      spaces={[...spaceLinks(session, locale, t.spaces, 'client', elsewhere), ...tasksLink(session, locale, t.v4espaces.frame.tasks)]}
      lean
    >
      {/* the pages not yet redone keep the V2 look (.v2-site .v2-space, app/globals.css) inside the new frame */}
      <div className="v2-site v2-space">{children}</div>
    </SpaceFrame>
  )
}
