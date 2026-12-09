import ProjectsHome from '@/components/espaces/client/ProjectsHome'
import { getProjectCards } from '@/components/espaces/client/projects'
import { Flash } from '@/components/espaces/kit'
import { requireCitizen } from '@/lib/auth'
import { myRequestChoices } from '@/lib/board-queries'
import { clientChoicesCount } from '@/lib/client-space'
import { getDict, toLocale } from '@/lib/i18n'
import { getMyNotifications } from '@/lib/notification-queries'
import { getGovernorates } from '@/lib/queries'
import { emailStep } from '@/lib/sms'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).v4espaces.cx.home.title }
}

/**
 * «مشروعي», the client's home (owner, 08/12/2026: «First when he enters, the first thing he sees is my project progress:
 * can see the projects working on, even if they just submitted, they see their current step … and he can see more about
 * the project details, all compacted in a nice popup»): one card per request (components/espaces/client/projects.ts),
 * each with all the steps and its popup (ProjectsHome). The bell's «see all» still opens the news here (`?nouvelles=1`).
 *
 * Every read goes by the session's own file id — nothing is read by an id from the address.
 */
export default async function CitizenHome({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string; nouvelles?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireCitizen(locale)
  const base = `/${locale}/citoyen`

  const [{ data: me }, cards, picks, news, governorates, choices] = await Promise.all([
    sb().from('citizens').select('email').eq('id', session.citizenId).maybeSingle(),
    getProjectCards(session.citizenId),
    clientChoicesCount(session.citizenId),
    getMyNotifications(session.userId, t, locale, 'client', 20),
    getGovernorates(),
    myRequestChoices(session.citizenId),
  ])

  return (
    <ProjectsHome
      locale={locale}
      t={t}
      base={base}
      cards={cards}
      picks={picks}
      choices={choices}
      governorates={governorates}
      news={news}
      newsOpen={!!sp.nouvelles}
      addEmail={me && !me.email ? emailStep(locale, base) : null}
      top={<Flash ok={sp.ok} err={sp.err} t={t} />}
    />
  )
}
