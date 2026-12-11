import Link from 'next/link'
import NotificationLink from '@/components/NotificationLink'
import { markMyNotificationsReadAction } from '@/lib/actions/notifications'
import { formatDate, ltr } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import type { NotificationLine } from '@/lib/notifications'
import type { SpaceKey } from '@/lib/spaces'
import { Ai } from './Ai'
export { phoneLinks } from './homes'
import { Sheet, SheetOpen } from './Sheet'
import { Row } from './kit'

/**
 * Order F (owner, 07/12: "10 or 100 times easier"): the home shapes every space shares with the admin's proposal
 * (agent 3, docs/v4/3-admin-core.md, rule 9), so the client, the architect, the partner and the team read one product:
 * the house photo with its name, the 7 bars and «المرحلة n من 7», ONE dark «الخطوة الجاية» band with ONE gold button,
 * who is with me (call · WhatsApp), and «شنوّة صار». No paragraph anywhere: labels and numbers.
 */

export function HouseHero({ img, title, sub }: { img: string; title: string; sub?: string }) {
  return (
    <header className="es-hero">
      {/* eslint-disable-next-line @next/next/no-img-element -- the house photo: decorative, the title says it */}
      <img src={img} alt="" fetchPriority="high" />
      <div className="es-hero-ttl">
        <h1>{title}</h1>
        {sub ? <span className="num">{sub}</span> : null}
      </div>
    </header>
  )
}

/** the 7 stages as 7 bars, then «المرحلة n من 7 · name»: one measure, said once */
export function StageBars({ at, total = 7, label, name }: { at: number; total?: number; label: string; name: string }) {
  return (
    <div className="es-stagebar">
      <div className="es-dots" aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <i key={i} className={i < at - 1 ? '' : i === at - 1 ? 'is-now' : 'is-next'} />
        ))}
      </div>
      <p className="es-stage">
        <b className="num">{label}</b> · {name}
      </p>
    </div>
  )
}

/** the one thing to do now: a dark band, its kicker, its words (≤ 6) and its ONE gold button */
export function NextBand({ kicker, text, action, id }: { kicker: string; text: React.ReactNode; action: React.ReactNode; id?: string }) {
  return (
    <section className="es-next" id={id}>
      <div className="min-w-0">
        <small>{kicker}</small>
        <b>{text}</b>
      </div>
      {action}
    </section>
  )
}

/** who is with me: a letter, the name · role, one short line, then call and WhatsApp (when a number is known) */
export function WithMe({ name, role, line, tel, wa, waLabel, callLabel, id }: { name: string; role: string; line?: string; tel?: string | null; wa?: string | null; waLabel: string; callLabel: string; id?: string }) {
  return (
    <div className="es-with" id={id}>
      <span className="es-with-av" aria-hidden="true">
        {name.slice(0, 1)}
      </span>
      <span className="es-with-txt">
        <b>
          <bdi>{name}</bdi> · {role}
        </b>
        {line ? <span>{line}</span> : null}
      </span>
      {tel ? (
        <a href={tel} className="es-with-call" aria-label={callLabel}>
          <Ai name="phone" size={26} />
        </a>
      ) : null}
      {wa ? (
        <a href={wa} className="es-with-wa" target="_blank" rel="noopener noreferrer">
          {waLabel}
        </a>
      ) : null}
    </div>
  )
}

/** «شنوّة صار»: the last few things, newest first, one line each (a line with a link opens what it is about) */
export function WhatHappened({ title, items, id }: { title: string; items: { at: string; text: React.ReactNode; href?: string | null; key?: string }[]; id?: string }) {
  if (items.length === 0) return null
  return (
    <section className="es-feed" id={id}>
      <h2>{title}</h2>
      <ol>
        {items.map((x, i) => (
          <li key={x.key ?? `${x.at}-${i}`}>
            <time className="num">{x.at}</time>
            {x.href ? <a href={x.href}>{x.text}</a> : <span>{x.text}</span>}
          </li>
        ))}
      </ol>
    </section>
  )
}

/** «يستنّاوك (n)»: what waits for me (rows of the kit, in `.es-rows`), under the same heading as «شنوّة صار» */
export function Waiting({ title, count, id, children }: { title: string; count: number; id?: string; children: React.ReactNode }) {
  return (
    <section className="es-feed" id={id}>
      <h2>
        {title} <span className="num">({count})</span>
      </h2>
      <div className="grid gap-[8px]">{children}</div>
    </section>
  )
}

/** the band's one button: a link, or a sheet of this page; gold when I act, quiet when the team holds it */
export type BandAction = { label: string; href?: string; sheet?: string; gold: boolean; id?: string }

export function BandButton({ action }: { action: BandAction }) {
  const cls = `es-btn ${action.gold ? 'es-btn-yellow' : 'es-btn-dark'}`
  if (action.sheet)
    return (
      <SheetOpen target={action.sheet} className={cls}>
        {action.label}
      </SheetOpen>
    )
  return (
    <Link href={action.href ?? '#'} className={cls} id={action.id} scroll={!action.href?.includes('lead=')}>
      {action.label}
    </Link>
  )
}

/** «شنوّة صار» from the space's notifications: the newest 3, «اليوم» for today's, else day/month (the year is this one) */
export function feedOf(news: readonly NotificationLine[], todayLabel: string, now = new Date()): { key: string; at: string; text: string; href: string | null }[] {
  const today = now.toISOString().slice(0, 10)
  return news.slice(0, 3).map((n) => ({ key: String(n.id), at: n.at.slice(0, 10) === today ? todayLabel : `${n.at.slice(8, 10)}/${n.at.slice(5, 7)}`, text: n.text, href: n.href }))
}

/** «⋯»: what the home does not show, one tap away (fold, never delete); the page's % on top when it is not full */
export function MoreSheet({ id, t, rows, fold }: { id: string; t: Dict; rows: { href: string; label: string; count?: number; id: string }[]; fold?: { percent: number; label: string; href?: string; sheet?: string } | null }) {
  const f = t.v4espaces.frame
  const body = fold && (
    <>
      <span>{fold.label}</span>
      <b className="num">{fold.percent}%</b>
      <span className="es-bar" aria-hidden="true">
        <i style={{ width: `${fold.percent}%` }} />
      </span>
    </>
  )
  return (
    <Sheet id={id} title={f.more} closeLabel={f.close}>
      {fold && fold.percent < 100 ? (
        fold.sheet ? (
          <SheetOpen target={fold.sheet} className="es-fold w-full">
            {body}
          </SheetOpen>
        ) : (
          <Link href={fold.href ?? '#'} className="es-fold" id="home-fold">
            {body}
          </Link>
        )
      ) : null}
      <div className="es-rows" id="home-more">
        {rows.map((x) => (
          <Row key={x.id} id={x.id} href={x.href} title={x.label} end={x.count ? <span className="es-words num">{x.count}</span> : undefined} />
        ))}
      </div>
    </Sheet>
  )
}

/** the space's news in a sheet opened by the address (`?nouvelles=1`): the bell's «see all» and the «⋯» row */
/**
 * The news window. `byAddress` (the default): the bell's «see all» opens it (`?nouvelles=1`) and the page renders it
 * only then. `byAddress={false}`: always on the page, opened by a button (the client home's «الأخبار», 11/12/2026).
 */
export function NewsSheet({
  locale,
  t,
  news,
  page,
  space,
  byAddress = true,
}: {
  locale: Locale
  t: Dict
  news: readonly NotificationLine[]
  page: string
  space: SpaceKey
  byAddress?: boolean
}) {
  const f = t.v4espaces.frame
  return (
    <Sheet id="home-news" param={byAddress ? 'nouvelles' : undefined} title={t.v4espaces.home.news} closeLabel={f.close}>
      {news.some((n) => !n.read) && (
        <form action={markMyNotificationsReadAction} className="mb-2">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="back" value={page} />
          <input type="hidden" name="space" value={space} />
          <button type="submit" className="es-btn es-btn-line es-btn-sm">
            {t.space.markRead}
          </button>
        </form>
      )}
      {news.length === 0 ? (
        <p className="es-words">{t.space.noNotifications}</p>
      ) : (
        <ul className="es-rows" id="home-news-list">
          {news.map((n) => (
            <li key={n.id} className={`es-row${n.read ? '' : ' is-unread'}`} style={{ gridTemplateColumns: '1fr auto' }}>
              <NotificationLink id={n.id} href={n.href ?? page} locale={locale} read={n.read} className="min-w-0 text-sm leading-6">
                {n.text} {n.ref && <span className="num">{ltr(n.ref)}</span>}
              </NotificationLink>
              <small className="es-words">{formatDate(n.at)}</small>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}
