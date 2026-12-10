import RenewalNotice from '@/components/RenewalNotice'
import { STAGE_BAR, architectBand, bandIsMine, houseImage, partnerBand } from '@/components/espaces/homes'
import { Flash } from '@/components/espaces/kit'
import PartnerHome, { type BandAction, type PartnerHomeProps } from '@/components/espaces/partner/PartnerHome'
import StepSheets, { STEP_SHEET, type StepKey } from '@/components/espaces/partner/StepSheets'
import { getArchitectHome } from '@/components/espaces/server/architect'
import { countLeadTabs, getPartnerLeads } from '@/components/espaces/server/leads'
import { requireSupplier } from '@/lib/auth'
import { whatsappShare } from '@/lib/esp-partenaire'
import { ep } from '@/lib/i18n/esp-partenaire'
import { formatNumber } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { fill } from '@/lib/lbina-text'
import { getMyNotifications } from '@/lib/notification-queries'
import { getRenewalState } from '@/lib/partner-queries'
import { partnerSlug } from '@/lib/partners'
import { getProjectTypes } from '@/lib/project-queries'
import { getGovernorates } from '@/lib/queries'
import { SITE_URL } from '@/lib/seo'
import { STEP_CHECKS, getPartnerState, type Check } from '../_lib/state'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const n = getDict(locale).nav
  // the tab says the space of its kind, like the frame (layout.tsx): a bank is not «فضاء المزوّد» (10/12/2026)
  const session = await requireSupplier(locale)
  const kind = (await getPartnerState(session.supplierId, session.supplierStatus)).kind
  return { title: kind === 'bank' ? n.bankSpace : kind === 'architect' ? n.architectSpace : n.supplierSpace }
}

/** which onboarding step holds a missing check (items live in the catalogue, the account is the team's part) */
function stepOf(check: Check): StepKey | null {
  for (const [step, checks] of Object.entries(STEP_CHECKS) as [StepKey, readonly Check[]][]) if (checks.includes(check)) return step
  return null
}

/**
 * The partner's home, door 1 (order F, owner's go 07/12/2026: one screen = one job). A supplier and a bank land on
 * «الطلبات»: the one next step (the client who waits, else the page's next step), the requests still to answer, «الكلّ».
 * An architect lands on «مشاريعي»: the mission in hand on top (the house, the 7 bars, the team member, what waits).
 * The old «اليوم» page folds into «⋯» (the page's %, answered/closed, team quotes, orders, missions, public page,
 * news); the bell's «see all» opens the news here (`?nouvelles=1`). The view is `components/espaces/partner/PartnerHome`,
 * the same one the dev-only proposal `/fournisseur/apercu/f` renders with sample data.
 */
export default async function PartnerHomePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string; lead?: string; nouvelles?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const v = t.v4espaces
  const h = v.home
  const session = await requireSupplier(locale)
  const base = `/${locale}/fournisseur`

  // Speed (09/12/2026, report #2 P1): the page's reads start WITH the company's state (getPartnerState, a React cache the
  // frame starts too) — they waited for it (its two rounds). Only the architect's mission and the project types need it.
  const stateRead = getPartnerState(session.supplierId, session.supplierStatus)
  const archRead = stateRead.then((s) => (s.kind === 'architect' ? Promise.all([getArchitectHome(session.supplierId), getProjectTypes()]) : null))
  const [state, leads, tabs, news, renewal, governorates, archPair] = await Promise.all([
    stateRead,
    getPartnerLeads(session.supplierId, 'new', 12),
    countLeadTabs(session.supplierId),
    getMyNotifications(session.userId, t, locale, 'company', 10),
    getRenewalState(session.supplierId),
    getGovernorates(),
    archRead,
  ])
  const architect = state.kind === 'architect'
  const arch = archPair?.[0] ?? null
  const types = archPair?.[1] ?? []
  const visible = state.status === 'active' && !!state.pack
  const next = state.next
  const nextStep = next ? stepOf(next) : null
  const first = leads[0] ?? null
  const mission = arch?.mission ?? null

  // ── the one next step ──
  const leadBand = (): PartnerHomeProps['band'] =>
    first && {
      text: fill(first.kind === 'contact' || first.kind === 'chosen' ? h.partner.waitsPrice : h.partner.waitsAnswer, { name: first.full_name }),
      action: { label: h.partner.reply, href: `${base}?lead=${first.id}`, gold: true, id: 'home-reply' },
    }
  let band: PartnerHomeProps['band'] = null
  let bandLead: string | null = null
  const missionBand = mission ? architectBand(mission.status) : null
  if (mission && missionBand && (bandIsMine(missionBand) || !first)) {
    const href = `${base}/missions/${encodeURIComponent(mission.ref)}`
    const kind = (t.missions.kinds as Record<string, string>)[mission.kind] ?? mission.kind
    const action: BandAction =
      missionBand === 'accepted'
        ? { label: h.architect.upload, href: `${href}#delivery`, gold: true, id: 'home-mission' }
        : missionBand === 'newMission'
          ? { label: h.architect.answer, href: `${href}#offer`, gold: true, id: 'home-mission' }
          : { label: h.see, href, gold: false, id: 'home-mission' }
    band = { text: missionBand === 'accepted' ? fill(h.architect.accepted, { kind }) : h.architect[missionBand], action }
  } else {
    const kind = partnerBand({ waitingLead: !!first, stepMissing: !!nextStep, itemsMissing: next === 'items', active: state.checks.active, visible })
    const publicPage = state.ref ? `/${locale}/partenaires/${partnerSlug(state.ref)}` : `${base}/vitrine`
    if (kind === 'lead') {
      band = leadBand()
      bandLead = first?.id ?? null
    } else if (kind === 'step' && nextStep && next) band = { text: v.checks[next], action: { label: h.partner.finish, sheet: STEP_SHEET[nextStep], gold: true } }
    else if (kind === 'items') band = { text: v.checks.items, action: { label: h.partner.fix, href: `${base}/articles`, gold: true, id: 'home-items' } }
    else if (kind === 'team') band = { text: h.partner.teamCheck, action: null }
    else if (kind === 'pack') band = { text: h.partner.pack, action: { label: h.partner.packGo, href: `${base}/abonnement`, gold: true, id: 'home-pack' } }
    else band = { text: h.partner.live, action: { label: h.partner.open, href: publicPage, gold: false, id: 'home-page' } }
  }

  // ── the architect's mission in hand, on top ──
  let hero: PartnerHomeProps['hero'] = null
  if (mission) {
    const p = arch?.project ?? null
    const gov = governorates.find((g) => g.code === p?.governorate_code)
    const type = types.find((x) => x.code === p?.project_type_code)
    const sub = [
      type ? nameOf(locale, type) : null,
      gov ? nameOf(locale, gov) : null,
      p?.built_area_m2 ? fill(h.client.area, { n: formatNumber(Number(p.built_area_m2)) }) : null,
      p?.floors ? fill(h.architect.floors, { n: formatNumber(Number(p.floors)) }) : null,
    ]
      .filter(Boolean)
      .join(' · ')
    const bar = arch?.stage ? STAGE_BAR[arch.stage] : 1
    hero = { img: houseImage(p?.project_type_code), title: mission.title, sub: sub || undefined, bar, stageName: h.stages[bar - 1] }
  }

  // ── «⋯»: the rest of the old «اليوم» page ──
  const more: PartnerHomeProps['more'] = [
    { id: 'more-replied', href: `${base}/contacts?onglet=replied`, label: h.partner.answered, count: tabs.replied },
    { id: 'more-closed', href: `${base}/contacts?onglet=closed`, label: h.partner.closed, count: tabs.closed },
    ...(state.kind === 'supplier'
      ? [
          { id: 'more-rfq', href: `${base}/demandes`, label: v.requests.rfq, count: state.counts.rfqAwaiting },
          { id: 'more-orders', href: `${base}/commandes`, label: v.requests.orders },
        ]
      : architect
        ? [{ id: 'more-missions', href: `${base}/missions`, label: v.requests.missions, count: state.counts.missionsAwaiting }]
        : [{ id: 'more-clients', href: `${base}/clients`, label: v.partner.doors.clients, count: state.counts.clients }]),
    ...(visible && state.ref ? [{ id: 'more-public', href: `/${locale}/partenaires/${partnerSlug(state.ref)}`, label: h.partner.publicPage }] : []),
    // P1 (origin/v1): the public page's clean link, ready for WhatsApp
    ...(visible && state.ref
      ? [{ id: 'more-share', href: whatsappShare(fill(ep(locale).dash.shareText, { company: state.name, url: `${SITE_URL}/${locale}/partenaires/${partnerSlug(state.ref)}` })), label: ep(locale).dash.sharePage }]
      : []),
    { id: 'more-news', href: `${base}?nouvelles=1`, label: h.news, count: news.filter((n) => !n.read).length },
  ]

  return (
    <PartnerHome
      locale={locale}
      t={t}
      title={architect ? h.doors.projects : h.doors.requests}
      page={base}
      hero={hero}
      withMe={mission && arch?.lead ? { name: arch.lead.name, phone: arch.lead.phone } : null}
      band={band}
      bandLead={bandLead}
      leads={leads}
      open={sp.lead}
      missions={(arch?.waiting ?? []).map((m) => ({
        href: `${base}/missions/${encodeURIComponent(m.ref)}`,
        title: m.title,
        sub: (t.missions.kinds as Record<string, string>)[m.kind] ?? m.kind,
      }))}
      all={architect && mission ? { href: `${base}/missions`, count: arch?.count ?? 0 } : { href: `${base}/contacts`, count: tabs.new + tabs.replied + tabs.closed }}
      more={more}
      fold={{ percent: state.percent, sheet: nextStep ? STEP_SHEET[nextStep] : undefined, href: `${base}/vitrine` }}
      news={news}
      newsOpen={!!sp.nouvelles}
      top={
        <>
          <Flash ok={sp.ok} err={sp.err} t={t} />
          <RenewalNotice state={renewal} locale={locale} t={t} />
        </>
      }
      sheets={<StepSheets locale={locale} t={t} state={state} governorates={governorates} back={base} />}
    />
  )
}
