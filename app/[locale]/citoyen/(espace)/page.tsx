import ClientHome, { type ClientHomeProps } from '@/components/espaces/client/ClientHome'
import { clientBand, clientBar, houseImage } from '@/components/espaces/homes'
import type { BandAction } from '@/components/espaces/HomeParts'
import { Flash } from '@/components/espaces/kit'
import { requireCitizen } from '@/lib/auth'
import { getOffersByRequest } from '@/lib/client-offer-queries'
import { clientChoicesCount, getClientOverview, projectLeadOf } from '@/lib/client-space'
import { formatNumber } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { fill } from '@/lib/lbina-text'
import { getMyNotifications } from '@/lib/notification-queries'
import { getFileSteps } from '@/lib/project-file-queries'
import { emailStep } from '@/lib/sms'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).v4espaces.home.doors.project }
}

/** «new» site photos: the last report the team validated, within two weeks */
const FRESH_DAYS = 14

/**
 * «مشروعي», the client's home (order F, owner's go 07/12/2026: "a linear line with simple stuff"): the house, the 7 bars
 * of the file (المطلب → التسليم, the same stages the team works with, lib/project-file.ts), the one next step and its
 * one button, who answers me, «شنوّة صار». The view is `components/espaces/client/ClientHome`, the same one the
 * dev-only proposal `/fournisseur/apercu/f?p=client` renders with sample data.
 *
 * Every read goes by the session's own file id — nothing is read by an id from the address.
 */
export default async function CitizenHome({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string; nouvelles?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const h = t.v4espaces.home
  const c = h.client
  const d = t.clientSpace
  const session = await requireCitizen(locale)
  const base = `/${locale}/citoyen`

  const [{ data: me }, overview, picks, news] = await Promise.all([
    sb().from('citizens').select('email').eq('id', session.citizenId).maybeSingle(),
    getClientOverview(session.citizenId),
    clientChoicesCount(session.citizenId),
    getMyNotifications(session.userId, t, locale, 'client', 10),
  ])
  const { request, project } = overview

  // the house: what the client asked for (its kind, its town, its size)
  const [{ data: house }, steps, lead] = await Promise.all([
    request
      ? sb().from('housing_requests').select('housing_type, city, desired_area_m2, floors').eq('id', request.id).eq('citizen_id', session.citizenId).maybeSingle()
      : Promise.resolve({ data: null }),
    project
      ? getFileSteps([{ id: project.id, status: project.status, created_at: request?.created_at ?? new Date().toISOString(), contract_signed_on: project.contractSignedOn, contract_priced: project.contractTtc !== null }])
      : Promise.resolve(null),
    project ? projectLeadOf(project.id) : Promise.resolve(null),
  ])
  const stage = project ? (steps?.get(project.id)?.stage ?? null) : null
  const fresh = overview.news && Date.now() - new Date(overview.news.date).getTime() <= FRESH_DAYS * 86_400_000 ? overview.news.media : 0
  const kind = clientBand({ hasRequest: !!request, picks, stage, newPhotos: fresh })
  const offer = kind === 'offre' && request ? ((await getOffersByRequest(request.id))[0] ?? null) : null

  // ── the one next step: gold when it is the client's move, quiet when the team holds it ──
  const requestPage = request ? `${base}/demandes/${request.id}` : `${base}/devis`
  const bands: Record<typeof kind, ClientHomeProps['band']> = {
    start: { text: c.start, action: { label: c.startGo, href: `/${locale}/commencer`, gold: true, id: 'home-start' } },
    send: { text: c.sendPicks, action: { label: c.sendGo, href: `${base}/demandes/nouvelle`, gold: true, id: 'home-send' } },
    demande: { text: c.demande, action: { label: c.look, href: requestPage, gold: false, id: 'home-request' } },
    etude: { text: c.etude, action: { label: c.look, href: requestPage, gold: false, id: 'home-request' } },
    devis: { text: c.devis, action: { label: c.look, href: requestPage, gold: false, id: 'home-request' } },
    offre: { text: c.offre, action: { label: c.look, href: offer ? `${base}/demandes/${offer.request_id}/offre/${offer.id}` : `${base}/devis`, gold: true, id: 'home-offer' } },
    contrat: { text: c.contrat, action: { label: c.look, href: `${base}/devis`, gold: false, id: 'home-contract' } },
    chantier: { text: c.chantier, action: { label: c.lookThem, href: `${base}/chantier`, gold: false, id: 'home-site' } },
    photos: { text: fill(c.photos, { n: formatNumber(fresh) }), action: { label: c.lookThem, href: `${base}/chantier`, gold: true, id: 'home-site' } },
    livre: { text: c.livre, action: { label: c.voice, href: `${base}/avis`, gold: true, id: 'home-voice' } satisfies BandAction },
  }

  const sub = [
    house?.desired_area_m2 ? fill(c.area, { n: formatNumber(Number(house.desired_area_m2)) }) : null,
    house?.floors ? fill(h.architect.floors, { n: formatNumber(Number(house.floors)) }) : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <ClientHome
      locale={locale}
      t={t}
      page={base}
      house={{
        img: houseImage(house?.housing_type),
        title: house?.city ? fill(c.houseIn, { city: house.city }) : request ? c.house : c.project,
        sub: sub || undefined,
      }}
      bar={clientBar(!!request, stage)}
      band={bands[kind]}
      withMe={lead ? { name: lead.name, phone: lead.phone } : null}
      news={news}
      newsOpen={!!sp.nouvelles}
      addEmail={me && !me.email ? emailStep(locale, base) : null}
      more={[
        { id: 'more-devis', href: `${base}/devis`, label: d.doors.devis },
        { id: 'more-photos', href: `${base}/chantier`, label: d.doors.photos, count: overview.photos || undefined },
        { id: 'more-requests', href: `${base}/devis?demandes=1`, label: d.myRequests },
        { id: 'more-voice', href: `${base}/avis`, label: d.doors.voice },
        { id: 'more-news', href: `${base}?nouvelles=1`, label: h.news, count: news.filter((n) => !n.read).length || undefined },
      ]}
      top={<Flash ok={sp.ok} err={sp.err} t={t} />}
    />
  )
}
