import Link from 'next/link'
import { BandButton, HouseHero, MoreSheet, NewsSheet, NextBand, StageBars, Waiting, WhatHappened, WithMe, feedOf, phoneLinks, type BandAction } from '@/components/espaces/HomeParts'
import { SheetOpen } from '@/components/espaces/Sheet'
import { DoorHead, Row } from '@/components/espaces/kit'
import LeadList from '@/components/espaces/partner/LeadList'
import type { PartnerLead } from '@/components/espaces/server/leads'
import type { Dict, Locale } from '@/lib/i18n'
import { fill } from '@/lib/lbina-text'
import type { NotificationLine } from '@/lib/notifications'

export type { BandAction } from '@/components/espaces/HomeParts'

/** the «⋯» sheet of the partner's home */
export const PARTNER_MORE = 'partner-more'

export type PartnerHomeProps = {
  locale: Locale
  t: Dict
  /** the door's name, said once when there is no house on top */
  title: string
  /** this page's address (a request opens in its sheet with `?lead=`, the news with `?nouvelles=1`) */
  page: string
  /** the architect's mission in hand: the house, the 7 bars and the team member who follows it */
  hero?: { img: string; title: string; sub?: string; bar: number; stageName: string } | null
  withMe?: { name: string; phone: string | null } | null
  band: { text: React.ReactNode; action: BandAction | null } | null
  /** client requests waiting for an answer (the band's own is skipped in the rows, its sheet still opens) */
  leads: PartnerLead[]
  bandLead?: string | null
  open?: string
  /** the architect's missions waiting for his answer */
  missions?: { href: string; title: string; sub: string }[]
  all: { href: string; count: number }
  more: { href: string; label: string; count?: number; id: string }[]
  fold?: { percent: number; href?: string; sheet?: string } | null
  news: NotificationLine[]
  newsOpen: boolean
  /** a notice on top (saved, refused, a pack to renew) and the sheets the band opens */
  top?: React.ReactNode
  sheets?: React.ReactNode
}

/**
 * The partner's home (order F, owner's go 07/12/2026 — "10 or 100 times easier"), for a supplier, a bank and an
 * architect: what waits for me IS the home. One «الخطوة الجاية» band with one gold button (answer the client who
 * waits, finish the page, deliver the mission), the requests still to answer as rows (a row opens its sheet), then a
 * quiet «الكلّ (n)». The architect with a mission in hand sees it on top in the shapes shared with the client and the
 * admin: the house, the 7 bars, the team member who follows it, «يستنّاوك», «شنوّة صار». Everything else of the old
 * «اليوم» page — the page's %, answered and closed requests, the team's quotes, orders, missions, the public page,
 * the news — is one tap away in «⋯», never deleted.
 */
export default function PartnerHome(p: PartnerHomeProps) {
  const { locale, t } = p
  const h = t.v4espaces.home
  const f = t.v4espaces.frame
  const skip = p.bandLead && !p.open && p.leads[0]?.id === p.bandLead ? 1 : 0
  const waitingCount = p.leads.length + (p.missions?.length ?? 0)

  const moreButton = (
    <SheetOpen target={PARTNER_MORE} className="es-btn es-btn-line es-btn-sm" label={f.more}>
      ⋯
    </SheetOpen>
  )
  const band = p.band && <NextBand id="home-next" kicker={h.next} text={p.band.text} action={p.band.action ? <BandButton action={p.band.action} /> : null} />
  const leadRows =
    p.leads.length > 0 ? (
      <LeadList leads={p.leads} locale={locale} t={t} page={p.page} open={p.open} empty={t.v4espaces.requests.empty.new} id="leads" waiting rowsFrom={skip} />
    ) : null
  const missionRows =
    p.missions && p.missions.length > 0 ? (
      <div className="es-rows" id="home-missions">
        {p.missions.map((m) => (
          <Row key={m.href} href={m.href} icon="blueprint" title={<bdi>{m.title}</bdi>} sub={m.sub} />
        ))}
      </div>
    ) : null
  const quiet = (
    <div className="es-quiet" id="home-quiet">
      <Link href={p.all.href} className="es-btn es-btn-ghost es-btn-sm" id="home-all">
        {h.all} <span className="num">({p.all.count})</span>
      </Link>
      {p.hero ? moreButton : null}
    </div>
  )
  const contact = p.withMe ? phoneLinks(p.withMe.phone) : null

  return (
    <>
      {p.hero ? (
        <div className="es-home">
          <div className="grid gap-[10px]">
            <HouseHero img={p.hero.img} title={p.hero.title} sub={p.hero.sub} />
            <StageBars at={p.hero.bar} label={fill(h.stageOf, { n: p.hero.bar })} name={p.hero.stageName} />
            {p.top}
            {band}
          </div>
          <div className="grid gap-[10px]">
            {p.withMe && <WithMe id="home-with" name={p.withMe.name} role={h.team} tel={contact?.tel} wa={contact?.wa} waLabel={h.whatsapp} callLabel={h.call} />}
            {waitingCount > 0 && (
              <Waiting title={h.waiting} count={waitingCount} id="home-waiting">
                {missionRows}
                {leadRows}
              </Waiting>
            )}
            {quiet}
            <WhatHappened id="home-feed" title={h.happened} items={feedOf(p.news, h.today)} />
          </div>
        </div>
      ) : (
        <>
          <DoorHead title={p.title}>{moreButton}</DoorHead>
          {p.top}
          {band}
          <div className="mt-[10px] grid gap-[8px]">
            {missionRows}
            {leadRows ?? (p.missions?.length ? null : <LeadList leads={[]} locale={locale} t={t} page={p.page} empty={t.v4espaces.requests.empty.new} id="leads" />)}
          </div>
          {quiet}
        </>
      )}

      {/* «⋯»: everything the old «اليوم» page held, one tap away */}
      <MoreSheet id={PARTNER_MORE} t={t} rows={p.more} fold={p.fold ? { ...p.fold, label: h.partner.yourPage } : null} />
      {p.newsOpen && <NewsSheet locale={locale} t={t} news={p.news} page={p.page} space="company" />}
      {p.sheets}
    </>
  )
}
