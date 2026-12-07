import { BandButton, HouseHero, MoreSheet, NewsSheet, NextBand, StageBars, WhatHappened, WithMe, feedOf, phoneLinks, type BandAction } from '@/components/espaces/HomeParts'
import { SheetOpen } from '@/components/espaces/Sheet'
import type { Dict, Locale } from '@/lib/i18n'
import { fill } from '@/lib/lbina-text'
import type { NotificationLine } from '@/lib/notifications'

/** the «⋯» sheet of the client's home */
export const CLIENT_MORE = 'client-more'

export type ClientHomeProps = {
  locale: Locale
  t: Dict
  /** this page's address (the news open with `?nouvelles=1`) */
  page: string
  house: { img: string; title: string; sub?: string }
  /** 0 = nothing sent yet (no bars), else 1..7 */
  bar: number
  band: { text: React.ReactNode; action: BandAction | null }
  /** the team member who answers the client (the project's lead) */
  withMe?: { name: string; phone: string | null } | null
  news: NotificationLine[]
  newsOpen: boolean
  more: { href: string; label: string; count?: number; id: string }[]
  /** no e-mail on the account yet: one quiet line under the band (the quote and the papers go by e-mail) */
  addEmail?: string | null
  top?: React.ReactNode
}

/**
 * The client's home «مشروعي» (order F, owner's go 07/12/2026: "a linear line with simple stuff"), in the shapes shared
 * with the architect, the partner and the admin: the house with its name, the 7 bars and «المرحلة n من 7 · name», ONE
 * «الخطوة الجاية» band with ONE button (gold when it is the client's move), who is with me (call · WhatsApp), «شنوّة صار».
 * The old first screen's figures, stage strip, news card and «اقتراحي» live one tap away (the quote, the site photos,
 * the voice page) in «⋯», never deleted.
 */
export default function ClientHome(p: ClientHomeProps) {
  const { locale, t } = p
  const h = t.v4espaces.home
  const contact = p.withMe ? phoneLinks(p.withMe.phone) : null
  return (
    <>
      <div className="es-home">
        <div className="grid gap-[10px]">
          <HouseHero img={p.house.img} title={p.house.title} sub={p.house.sub} />
          {p.bar > 0 && <StageBars at={p.bar} label={fill(h.stageOf, { n: p.bar })} name={h.stages[p.bar - 1]} />}
          {p.top}
          <NextBand id="home-next" kicker={h.next} text={p.band.text} action={p.band.action ? <BandButton action={p.band.action} /> : null} />
          {p.addEmail && (
            <p className="es-quiet-line" id="add-email">
              <a href={p.addEmail} id="add-email-open">
                {h.client.addEmail}
              </a>
            </p>
          )}
        </div>
        <div className="grid gap-[10px]">
          {p.withMe && <WithMe id="home-with" name={p.withMe.name} role={h.client.lead} tel={contact?.tel} wa={contact?.wa} waLabel={h.whatsapp} callLabel={h.call} />}
          <WhatHappened id="home-feed" title={h.happened} items={feedOf(p.news, h.today)} />
          <div className="es-quiet" id="home-quiet">
            <SheetOpen target={CLIENT_MORE} className="es-btn es-btn-line es-btn-sm" label={t.v4espaces.frame.more}>
              ⋯
            </SheetOpen>
          </div>
        </div>
      </div>
      <MoreSheet id={CLIENT_MORE} t={t} rows={p.more} />
      {p.newsOpen && <NewsSheet locale={locale} t={t} news={p.news} page={p.page} space="client" />}
    </>
  )
}
