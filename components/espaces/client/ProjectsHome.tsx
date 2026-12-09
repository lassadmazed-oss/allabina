import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import Icon from '@/components/Icon'
import { NewsSheet } from '@/components/espaces/HomeParts'
import { houseImage, phoneLinks } from '@/components/espaces/homes'
import { Sheet, SheetOpen } from '@/components/espaces/Sheet'
import { pickProjectAction } from '@/lib/actions/board'
import { companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { finishesOpen, type RequestChoices } from '@/lib/finishes'
import { formatDate, formatMoney, formatNumber } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import { fill } from '@/lib/lbina-text'
import type { NotificationLine } from '@/lib/notifications'
import type { FileStage } from '@/lib/project-file'
import { workLabel } from '@/lib/work-kinds'
import { Ai } from '../Ai'
import type { ProjectCard } from './projects'

type Gov = { code: string; name_ar: string; name_fr: string }

/** the popup of a card */
const popId = (id: string) => `cx-p-${id}`

/** the project's photo: its kind (a plan kind first: immeuble, extension…), in the small size on the card */
const photoOf = (c: ProjectCard, size: 480 | 800) => {
  const kind = c.work_kind && c.work_kind !== 'construction' ? c.work_kind : c.housing_type
  return houseImage(kind).replace('-800.webp', `-${size}.webp`)
}

/** the line under the steps: what happens now, in the words of the 7 bars' band */
function nowText(c: ProjectCard, t: Dict): string {
  const x = t.v4espaces.cx.home
  if (c.refused) return x.refused
  const words: Record<FileStage, string> = {
    ...t.v4espaces.home.client,
    archive: t.v4espaces.home.client.livre,
  } as unknown as Record<FileStage, string>
  return words[c.stage]
}

/**
 * All the steps as one line (the 7 bars of the file: المطلب → التسليم), the done ones filled, the current one big and
 * gold, its name in ink. `stopped`: a refused request — the line stays, quiet.
 */
export function StepLine({ at, names, label, stopped = false }: { at: number; names: readonly string[]; label: string; stopped?: boolean }) {
  return (
    <ol
      className={`cx-steps${stopped ? ' is-stopped' : ''}`}
      aria-label={label}
      style={names.length === 7 ? undefined : { gridTemplateColumns: `repeat(${names.length}, minmax(0, 1fr))` }}
    >
      {names.map((name, i) => {
        const state = i < at - 1 ? 'is-done' : i === at - 1 ? 'is-now' : 'is-next'
        return (
          <li key={name} className={state} aria-current={i === at - 1 ? 'step' : undefined}>
            <i aria-hidden="true" />
            <span>{name}</span>
          </li>
        )
      })}
    </ol>
  )
}

export type ProjectsHomeProps = {
  locale: Locale
  t: Dict
  /** /{locale}/citoyen */
  base: string
  cards: ProjectCard[]
  /** pieces on the board not sent yet (the empty state offers to send them) */
  picks: number
  /** finishes per project (owner 08/12/2026): each request's finishes, sent or in the cart */
  choices: ReadonlyMap<string, RequestChoices>
  governorates: readonly Gov[]
  news: NotificationLine[]
  newsOpen: boolean
  /** no e-mail on the account yet: one quiet line at the end */
  addEmail?: string | null
  top?: React.ReactNode
}

/**
 * «مشروعي», the client's home (owner, 08/12/2026: «First when he enters, the first thing he sees is my project progress …
 * that's it … all compacted in a nice popup. Like a completely different design for the espace client»).
 *
 * One compact card per project (a request just sent is one): its photo, what it is and where, its ref, ALL the steps as
 * a line with the current one marked, and who holds the next move. A tap opens the card's popup (the in-page sheet):
 * what was asked, the offer or the contract, the partners' prices, who answers me, the last news, and the full pages.
 * Nothing else on the screen; «+ مشروع جديد» sits by the title. One card per row on a phone, two from 760 px. Compact
 * (owner: «show more on the screen without scrolling»): in a narrow card only the current step keeps its name.
 */
export default function ProjectsHome(p: ProjectsHomeProps) {
  const { locale, t, base, cards } = p
  const x = t.v4espaces.cx.home
  const h = t.v4espaces.home
  const many = cards.length > 1
  const placeOf = (c: ProjectCard) => {
    const gov = p.governorates.find((g) => g.code === c.governorate)
    return c.city ?? (gov ? nameOf(locale, gov) : null)
  }
  /** place · area in the page's direction; the place may be typed by the client in the other language, so it is isolated */
  const subOf = (c: ProjectCard) => {
    const place = placeOf(c)
    const area = c.area ? fill(h.client.area, { n: formatNumber(c.area) }) : null
    if (!place && !area) return null
    return (
      <>
        {place && <bdi>{place}</bdi>}
        {place && area ? ' · ' : null}
        {area}
      </>
    )
  }

  return (
    <div className="cx-home" id="cx-home">
      <header className="cx-head cx-head--row">
        <h1>{many ? x.titleMany : x.title}</h1>
        {cards.length > 0 && (
          <Link href={`/${locale}/commencer`} className="cx-add cx-new" id="cx-new">
            <span aria-hidden="true">+</span>
            {x.newProject}
          </Link>
        )}
      </header>
      {p.top}

      {cards.length === 0 ? (
        <section className="cx-empty" id="cx-empty">
          {/* eslint-disable-next-line @next/next/no-img-element -- a real photo of a house, decorative */}
          <img
            src={houseImage('villa').replace('-800.webp', '-480.webp')}
            srcSet={`${houseImage('villa').replace('-800.webp', '-480.webp')} 480w, ${houseImage('villa')} 800w`}
            sizes="(min-width: 760px) 40vw, 100vw"
            alt=""
          />
          <div>
            <h2>{x.empty}</h2>
            <div className="cx-empty-acts">
              <Link href={`/${locale}/commencer`} className="es-btn es-btn-yellow" id="cx-start">
                {h.client.start}
              </Link>
              {p.picks > 0 && (
                <Link href={`${base}/demandes/nouvelle`} className="es-btn es-btn-line" id="cx-send">
                  {h.client.sendPicks}
                </Link>
              )}
            </div>
          </div>
        </section>
      ) : (
        <ul className="cx-cards" id="cx-cards">
          {cards.map((c) => (
            <li key={c.id}>
              <SheetOpen target={popId(c.id)} className={`cx-card${c.refused ? ' is-off' : ''}`} id={`cx-card-${c.ref}`} label={`${workLabel(c, t)} ${c.ref} · ${x.details}`}>
                <span className="cx-card-top">
                  <span className="cx-card-img">
                    {/* eslint-disable-next-line @next/next/no-img-element -- the project's photo by its kind, decorative */}
                    <img src={photoOf(c, 480)} alt="" loading="lazy" decoding="async" />
                  </span>
                  <span className="cx-card-ttl">
                    <b>{workLabel(c, t)}</b>
                    {subOf(c) ? <small>{subOf(c)}</small> : null}
                    {c.missing > 0 ? <em className="cx-state is-open">{fill(x.missing, { n: formatNumber(c.missing) })}</em> : null}
                  </span>
                  <span className="cx-ref num" dir="ltr">
                    {c.ref}
                  </span>
                </span>
                <StepLine at={c.bar} names={h.stages} label={x.steps} stopped={c.refused} />
                <span className="cx-card-now">
                  <span className={`cx-now${c.mine || c.missing ? ' is-mine' : ''}`}>
                    <b>{nowText(c, t)}</b>
                    {!c.refused && <small>{c.mine || c.missing ? x.yours : x.ours}</small>}
                  </span>
                  <span className="cx-card-go">
                    {x.details}
                    <Icon name="chevron" className="cx-go-ic size-3.5" />
                  </span>
                </span>
              </SheetOpen>
              {finishesOpen(c) && <FinishesEntry locale={locale} t={t} base={base} card={c} set={p.choices.get(c.id) ?? null} />}
            </li>
          ))}
        </ul>
      )}

      {p.addEmail && (
        <p className="cx-quiet" id="add-email">
          <a href={p.addEmail} id="add-email-open">
            {h.client.addEmail}
          </a>
        </p>
      )}

      {cards.map((c) => (
        <ProjectPopup key={c.id} {...p} card={c} place={placeOf(c)} />
      ))}
      {p.newsOpen && <NewsSheet locale={locale} t={t} news={p.news} page={base} space="client" />}
    </div>
  )
}

/**
 * Under each card, its finishes (owner 08/12/2026, finishes per project): «اختار التشطيبات» ties the cart to this
 * request; once started or sent, «N قطعة · X د.ت» opens them. A sibling of the card's button (no link inside a button).
 */
function FinishesEntry({ locale, t, base, card: c, set }: { locale: Locale; t: Dict; base: string; card: ProjectCard; set: RequestChoices | null }) {
  const fin = t.v4espaces.cx.fin
  const label = (
    <>
      <Ai name="sofa" size={22} />
      {set && set.pieces > 0 ? (
        <span>
          {fill(fin.line, { n: formatNumber(set.pieces), total: formatMoney(set.amount, locale) })}
          <small>{set.status === 'sent' ? fin.sent : fin.cart}</small>
        </span>
      ) : (
        <span>{fin.pick}</span>
      )}
    </>
  )
  if (set) {
    return (
      <Link href={set.status === 'sent' ? `${base}/projet?demande=${c.id}` : `${base}/projet`} className="cx-card-fin" id={`cx-fin-${c.ref}`}>
        {label}
      </Link>
    )
  }
  return (
    <form action={pickProjectAction} className="cx-card-finform">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="request_id" value={c.id} />
      <button type="submit" className="cx-card-fin" id={`cx-fin-${c.ref}`}>
        {label}
      </button>
    </form>
  )
}

/** The card's popup: compact, everything about the project, and the way to the full pages */
function ProjectPopup({ locale, t, base, news, card: c, place }: ProjectsHomeProps & { card: ProjectCard; place: string | null }) {
  const x = t.v4espaces.cx.home
  const h = t.v4espaces.home
  const title = workLabel(c, t)
  const date = (iso: string) => formatDate(iso.slice(0, 10))
  // the last news: the last report the team validated on the site; before the site, the last notification about it
  const note = news.find((n) => n.href?.includes(c.id)) ?? null
  const last = c.news ? { at: c.news.date, text: c.news.text, photos: c.news.photos } : note ? { at: note.at, text: note.text, photos: 0 } : null
  const contact = c.lead ? phoneLinks(c.lead.phone) : phoneLinks(companyPhoneLabel())
  const facts = [
    { k: x.kind, v: title },
    { k: x.place, v: place },
    { k: x.area, v: c.area ? fill(h.client.area, { n: formatNumber(c.area) }) : null },
    { k: x.floors, v: c.floors ? formatNumber(c.floors) : null },
    { k: x.sent, v: date(c.createdAt) },
  ].filter((f): f is { k: string; v: string } => !!f.v)
  const site = c.projectId && (c.stage === 'chantier' || c.stage === 'livre' || c.stage === 'archive')
  const links = [
    { href: `${base}/demandes/${c.id}`, label: x.requestPage, ai: 'addressbook' as const, id: 'request' },
    { href: `${base}/documents#req-${c.ref}`, label: c.missing ? fill(x.missing, { n: formatNumber(c.missing) }) : x.documents, ai: 'upload' as const, id: 'documents' },
    c.offer ? { href: `${base}/demandes/${c.id}/offre/${c.offer.id}`, label: x.seeOffer, ai: 'pricetag' as const, id: 'offer' } : null,
    c.projectId && c.contract ? { href: `${base}/devis`, label: x.quote, ai: 'handshake' as const, id: 'quote' } : null,
    site ? { href: `${base}/demandes/${c.id}/chantier`, label: x.photosPage, ai: 'site-mini' as const, id: 'photos' } : null,
  ].filter((l): l is NonNullable<typeof l> => !!l)

  return (
    <Sheet id={popId(c.id)} title={title} kicker={c.ref} closeLabel={t.v4espaces.frame.close}>
      <div className="cx-pop" data-request={c.ref}>
        <div className="cx-pop-hero">
          {/* eslint-disable-next-line @next/next/no-img-element -- the project's photo by its kind, decorative */}
          <img src={photoOf(c, 800)} alt="" loading="lazy" decoding="async" />
          <span className="cx-pop-stage">
            <b className="num">{fill(h.stageOf, { n: c.bar })}</b> · {c.refused ? x.refused : h.stages[c.bar - 1]}
          </span>
        </div>
        <StepLine at={c.bar} names={h.stages} label={x.steps} stopped={c.refused} />
        <p className={`cx-pop-now${c.mine ? ' is-mine' : ''}`}>
          <b>{nowText(c, t)}</b>
          {!c.refused && <span>{c.mine ? x.yours : x.ours}</span>}
        </p>

        <section className="cx-pop-sec">
          <h3>{x.asked}</h3>
          <dl className="cx-facts">
            {facts.map((f) => (
              <div key={f.k}>
                <dt>{f.k}</dt>
                <dd dir="auto">{f.v}</dd>
              </div>
            ))}
          </dl>
        </section>

        {c.contract ? (
          <section className="cx-pop-sec" id={`cx-contract-${c.ref}`}>
            <h3>{x.contract}</h3>
            <div className="cx-money">
              {c.contract.ttc !== null && (
                <p>
                  <b className="num">{formatMoney(c.contract.ttc, locale)}</b> <small>{x.withTax}</small>
                  <AmountWords amount={c.contract.ttc} locale={locale} className="cx-words" />
                </p>
              )}
              <small>{fill(x.signedOn, { date: date(c.contract.signedOn) })}</small>
            </div>
          </section>
        ) : c.offer ? (
          <section className="cx-pop-sec" id={`cx-offer-${c.ref}`}>
            <h3>
              {x.offer} <span className={`cx-pill${c.offer.status === 'sent' ? ' is-mine' : ''}`}>{(x.offerStatus as Record<string, string>)[c.offer.status] ?? c.offer.status}</span>
            </h3>
            <div className="cx-money">
              <p>
                <b className="num">{formatMoney(c.offer.ttc, locale)}</b> <small>{x.withTax}</small>
                <AmountWords amount={c.offer.ttc} locale={locale} className="cx-words" />
              </p>
              <small>
                {[c.offer.days ? fill(x.days, { n: formatNumber(c.offer.days) }) : null, c.offer.validUntil && c.offer.status === 'sent' ? fill(x.validUntil, { date: date(c.offer.validUntil) }) : null]
                  .filter(Boolean)
                  .join(' · ')}
              </small>
            </div>
          </section>
        ) : null}

        {c.replies.length > 0 && (
          <section className="cx-pop-sec" id={`cx-replies-${c.ref}`}>
            <h3>{x.replies}</h3>
            <ul className="cx-replies">
              {c.replies.map((r, i) => (
                <li key={`${r.company}-${i}`}>
                  <b>{r.company}</b>
                  <span>
                    <span className="num">{formatMoney(r.price, locale)}</span>
                    {r.days ? ` · ${fill(x.days, { n: formatNumber(r.days) })}` : ''}
                    <AmountWords amount={r.price} locale={locale} className="cx-words" />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="cx-pop-sec">
          <h3>{x.team}</h3>
          <div className="cx-team">
            <span className="cx-av" aria-hidden="true">
              {c.lead ? [...c.lead.name.trim()][0] : <Ai name="headset" size={26} />}
            </span>
            <span className="cx-team-txt">
              <b>
                <bdi>{c.lead?.name ?? x.teamName}</bdi>
              </b>
              <small>{c.lead ? h.client.lead : x.teamRole}</small>
            </span>
            <a href={contact?.tel ?? companyPhoneHref()} className="cx-call" aria-label={h.call}>
              <Ai name="phone" size={24} />
            </a>
            {contact?.wa ? (
              <a href={contact.wa} className="cx-wa" target="_blank" rel="noopener noreferrer">
                {h.whatsapp}
              </a>
            ) : null}
          </div>
        </section>

        <section className="cx-pop-sec">
          <h3>{x.news}</h3>
          {last ? (
            <p className="cx-news">
              <time className="num">{date(last.at)}</time>
              <span dir="auto">{last.text ?? h.client.chantier}</span>
              {last.photos > 0 && <small>{fill(x.photos, { n: formatNumber(last.photos) })}</small>}
            </p>
          ) : (
            <p className="cx-news is-empty">{x.noNews}</p>
          )}
        </section>

        <nav className="cx-pop-links" aria-label={x.pages}>
          {links.map((l) => (
            <Link key={l.id} href={l.href} className="cx-link" id={`cx-${l.id}-${c.ref}`}>
              <Ai name={l.ai} size={28} />
              <span>{l.label}</span>
            </Link>
          ))}
        </nav>
      </div>
    </Sheet>
  )
}
