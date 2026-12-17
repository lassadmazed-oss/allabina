import ProjectsHome from '@/components/espaces/client/ProjectsHome'
import { missingDocuments, totalOf } from '@/components/espaces/client/documents'
import { getProjectCards } from '@/components/espaces/client/projects'
import { Flash } from '@/components/espaces/kit'
import { requireCitizen, spaceLinks, spacesOf } from '@/lib/auth'
import { myRequestChoices } from '@/lib/board-queries'
import { savedTotal } from '@/lib/carte'
import { activeCardOf, getCardOpenFresh, usesOfCitizen } from '@/lib/carte-queries'
import { coverOf } from '@/lib/models'
import { firstModels, getPublishedModels } from '@/lib/model-queries'
import { clientChoicesCount } from '@/lib/client-space'
import { getDict, toLocale } from '@/lib/i18n'
import { getMyNotifications, getUnreadElsewhere } from '@/lib/notification-queries'
import { getGovernorates } from '@/lib/queries'
import { tunisToday } from '@/lib/sites'
import { emailStep } from '@/lib/sms'
import { sb } from '@/lib/supabase'

/** the hour in Tunis (the greeting: «صباح الخير» until noon, then «مساء الخير») */
const tunisHour = (): number => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Tunis', hour: '2-digit', hourCycle: 'h23' }).format(new Date()))

/** «الموديلات» in the quick window: the newest published ones */
const MODELS_SHOWN = 6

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

  const [{ data: me }, cards, picks, news, governorates, choices, card, uses, missing, models, elsewhere, cardOpen] = await Promise.all([
    sb().from('citizens').select('email').eq('id', session.citizenId).maybeSingle(),
    getProjectCards(session.citizenId),
    clientChoicesCount(session.citizenId),
    getMyNotifications(session.userId, t, locale, 'client', 20),
    getGovernorates(),
    myRequestChoices(session.citizenId),
    // «مشروعي» الجديدة (Saif 11/12/2026): شريط البطاقة، عدد الأوراق الناقصة، الموديلات، والفضاءات
    activeCardOf(session.citizenId, tunisToday()),
    usesOfCitizen(session.citizenId),
    missingDocuments(session.citizenId).then(totalOf),
    // the space never reads the public cache (tests/vitesse): the published models straight from the base
    getPublishedModels(),
    getUnreadElsewhere(session.userId, 'client', spacesOf(session)),
    getCardOpenFresh(),
  ])
  const spaces = spaceLinks(session, locale, t.spaces, 'client', elsewhere)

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
      dash={{
        name: session.fullName,
        evening: tunisHour() >= 12,
        card: card ? { validUntil: card.valid_until, saved: savedTotal(uses) } : null,
        cardShown: cardOpen || !!card,
        missing,
        unread: news.filter((n) => !n.read).length,
        models: firstModels(models, MODELS_SHOWN).map((m) => ({
          slug: m.slug,
          title: locale === 'fr' ? m.title_fr : m.title_ar,
          area: m.area_m2,
          bedrooms: m.bedrooms,
          cover: coverOf(m.images)?.id ?? null,
        })),
        spaces: spaces.length > 1 ? spaces : null,
      }}
      addEmail={me && !me.email ? emailStep(locale, base) : null}
      top={<Flash ok={sp.ok} err={sp.err} t={t} />}
    />
  )
}
