import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import Icon from '@/components/Icon'
import LangLink from '@/components/LangLink'
import { NewsSheet } from '@/components/espaces/HomeParts'
import type { SpaceLink } from '@/components/Shell'
import { houseImage, phoneLinks } from '@/components/espaces/homes'
import { wantedStartLabel } from '@/components/admin/requests/wanted'
import { Sheet, SheetOpen } from '@/components/espaces/Sheet'
import { pickProjectAction } from '@/lib/actions/board'
import { CARD_PRICE_TTC } from '@/lib/carte'
import { companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { finishesOpen, type RequestChoices } from '@/lib/finishes'
import { fileImage } from '@/lib/file-image'
import { countForm, currencyLabel, fillText, formatDate, formatMoney, formatNumber } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import { fill } from '@/lib/lbina-text'
import type { NotificationLine } from '@/lib/notifications'
import { workLabel } from '@/lib/work-kinds'
import { Ai, type AiName } from '../Ai'
import FinishesButton from './FinishesButton'
import type { Journey, StepState } from './journey'
import type { ProjectCard } from './projects'

type Gov = { code: string; name_ar: string; name_fr: string }

/** «مشروعي» الجديدة (Saif 11/12/2026): what the top of the home needs besides the projects */
export type HomeDash = {
  /** his name, for «مساء الخير، …» */
  name: string
  /** after noon in Tunis */
  evening: boolean
  /** his valid card: until when, and what it saved him (confirmed purchases) — null = «اطلب بطاقتك» */
  card: { validUntil: string; saved: number } | null
  /** Saif 17/12/2026: «بطاقة اللّبنة» مخبّية حتّى يكثرو الشركاء — الشريط والزرّ يبانو كان مفتوحة ولّا عندو بطاقة */
  cardShown: boolean
  /** the papers the team waits for (the red count on «وثائقي») */
  missing: number
  /** unread news (the count on «الأخبار») */
  unread: number
  /** the newest published models, for the «الموديلات» window */
  models: { slug: string; title: string; area: number; bedrooms: number | null; cover: string | null }[]
  /** his spaces, when he has more than one */
  spaces: SpaceLink[] | null
}

/** the windows of the home */
const MODELS_SHEET = 'cxh-models'
const CALL_SHEET = 'cxh-call'
/** the news window: the bell's «see all» opens it by the address (?nouvelles=1), the quick button by its id */
const NEWS_SHEET = 'home-news'

/** the popup of a card */
const popId = (id: string) => `cx-p-${id}`

/** kinds with no real photo: their 3D icon, as on the public «ابدأ مشروعك» cards (never a villa for a fence) */
const KIND_ICON: Record<string, AiName> = { cloture: 'wall', usine: 'factory' }
const kindOf = (c: Pick<ProjectCard, 'work_kind' | 'housing_type'>) => (c.work_kind && c.work_kind !== 'construction' ? (c.work_kind === 'existant' ? 'renovation' : c.work_kind) : c.housing_type)
export const kindIcon = (c: Pick<ProjectCard, 'work_kind' | 'housing_type'>): AiName | null => KIND_ICON[kindOf(c)] ?? null

/** the project's photo: its kind (a plan kind first: immeuble, extension…), in the small size on the card */
const photoOf = (c: ProjectCard, size: 480 | 800) => houseImage(kindOf(c)).replace('-800.webp', `-${size}.webp`)

/** the project's picture: its photo, or its kind's icon */
function KindPicture({ c, size }: { c: ProjectCard; size: 480 | 800 }) {
  const icon = kindIcon(c)
  // eslint-disable-next-line @next/next/no-img-element -- the project's photo by its kind, decorative
  return icon ? <Ai name={icon} size={size === 800 ? 96 : 40} /> : <img src={photoOf(c, size)} alt="" loading="lazy" decoding="async" />
}

/** the journey in his words (journey.ts): the state's word, who holds the move and why */
export function journeyWords(j: Journey, missing: number, t: Dict) {
  const w = t.v4espaces.cx.journey
  const x = t.v4espaces.cx.home
  return {
    word: w.state[j.state],
    who: j.state === 'refused' ? null : j.reason === 'papers' ? fill(w.papers, { n: formatNumber(missing) }) : j.reason === 'answer' ? w.answer : x.ours,
    next: w.next[j.next],
  }
}

/** an old request status (the history, an old notification) in the journey's words: one word per state everywhere */
const STATUS_STATE: Record<string, 'received' | 'study' | 'site' | 'delivered' | 'refused'> = {
  new: 'received',
  under_study: 'study',
  pending_decision: 'study',
  accepted_conditional: 'study',
  in_progress: 'site',
  completed: 'delivered',
  refused: 'refused',
}
export function statusWord(status: string | null | undefined, t: Dict): string {
  const x = t.v4espaces.cx
  if (status === 'missing_documents') return x.docs.legacy
  const state = STATUS_STATE[status ?? '']
  return state ? x.journey.state[state] : ((t.requests.status as Record<string, string>)[status ?? ''] ?? status ?? '')
}

/** the state chip's colour, as in «وثائقي»: yellow = his move, green = going on, red = refused, grey = at the team */
export const journeyTone = (j: Journey): string =>
  j.state === 'refused' ? 'is-refused' : j.mine ? 'is-open' : ['contract', 'signed', 'site', 'delivered'].includes(j.state) ? 'is-accepted' : 'is-sent'

/** every project's word and tone, for the chooser «لأيّا مشروع؟» */
export const journeyStates = (cards: readonly ProjectCard[], t: Dict) =>
  new Map(cards.map((c) => [c.id, { word: journeyWords(c.journey, c.missing, t).word, tone: journeyTone(c.journey) }]))

/** the journey's step line: the same steps, in the public «كيفاش تمشي الحكاية» words, on every page of the space */
export function JourneyLine({ journey, t }: { journey: Journey; t: Dict }) {
  const w = t.v4espaces.cx.journey
  return (
    <StepLine
      at={journey.at}
      names={journey.steps.map((s) => w.steps[s.key])}
      states={journey.steps.map((s) => s.state)}
      skipped={w.skipped}
      label={t.v4espaces.cx.home.steps}
      stopped={journey.state === 'refused'}
    />
  )
}

/**
 * All the steps as one line, the done ones filled, the current one big and gold, its name in ink. `states`: each step's
 * own state (journey.ts) — a step passed without him is «skipped» (hollow, never ticked). `stopped`: a refused request
 * — the line stays, quiet.
 */
export function StepLine({
  at,
  names,
  states,
  skipped,
  label,
  stopped = false,
}: {
  at: number
  names: readonly string[]
  states?: readonly StepState[]
  skipped?: string
  label: string
  stopped?: boolean
}) {
  return (
    <ol
      className={`cx-steps${stopped ? ' is-stopped' : ''}`}
      aria-label={label}
      style={names.length === 7 ? undefined : { gridTemplateColumns: `repeat(${names.length}, minmax(0, 1fr))` }}
    >
      {names.map((name, i) => {
        const state = states?.[i] ?? (i < at - 1 ? 'done' : i === at - 1 ? 'now' : 'next')
        const now = i === at - 1
        return (
          <li key={name} className={`is-${state}`} aria-current={now ? 'step' : undefined} title={state === 'skip' ? skipped : undefined}>
            <i aria-hidden="true" />
            <span>{name}</span>
            {state === 'skip' && skipped && <span className="sr-only">{skipped}</span>}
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
  dash: HomeDash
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
    <div className="cx-home cxh" id="cx-home">
      <Hello {...p} />
      {p.top}

      <div className="cxh-cols">
        <div className="cxh-main">
          {cards.length === 0 ? (
            <StartCard {...p} />
          ) : (
            <>
              <header className="cx-head cx-head--row cxh-head">
                <h2>{many ? x.titleMany : x.title}</h2>
                {/* a NEW project: the public wizard from its first screen (?nouveau=1), the same questions as everyone */}
                <Link href={`/${locale}/commencer?nouveau=1`} className="cx-add cx-new" id="cx-new">
                  <span aria-hidden="true">+</span>
                  {x.newProject}
                </Link>
              </header>
              <ul className="cx-cards" id="cx-cards">
                {cards.map((c) => (
                  <li key={c.id}>
                    <SheetOpen target={popId(c.id)} className={`cx-card${c.refused ? ' is-off' : ''}`} id={`cx-card-${c.ref}`} label={`${workLabel(c, t)} ${c.ref} · ${x.details}`}>
                      <span className="cx-card-top">
                        <span className={`cx-card-img${kindIcon(c) ? ' is-ic' : ''}`}>
                          <KindPicture c={c} size={480} />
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
                      <JourneyLine journey={c.journey} t={t} />
                      <span className="cx-card-now">
                        <span className={`cx-now${c.journey.mine ? ' is-mine' : ''}`}>
                          <b>{journeyWords(c.journey, c.missing, t).word}</b>
                          {journeyWords(c.journey, c.missing, t).who && <small>{journeyWords(c.journey, c.missing, t).who}</small>}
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
            </>
          )}
        </div>
        <div className="cxh-side">
          <Quick {...p} />
          <Spaces {...p} />
        </div>
      </div>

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
      <NewsSheet locale={locale} t={t} news={p.news} page={base} space="client" byAddress={p.newsOpen} />
      <ModelsSheet {...p} />
      <CallSheet {...p} />
    </div>
  )
}

/** the top (Saif 11/12/2026): «صباح الخير / مساء الخير» and his name on a dark band, and his card under it */
function Hello({ locale, t, base, dash }: ProjectsHomeProps) {
  const d = t.v4espaces.cx.home.dash
  const c = dash.card
  const price = `${formatNumber(CARD_PRICE_TTC)} ${currencyLabel(locale)}`
  const line = c
    ? [fillText(d.card.valid, { date: formatDate(c.validUntil) }), c.saved > 0 ? fillText(d.card.saved, { amount: formatMoney(c.saved, locale) }) : null].filter(Boolean).join(' · ')
    : fillText(d.card.none, { price })
  return (
    <section className="cxh-hello" id="cxh-hello" aria-labelledby="cxh-hello-t">
      <div className="cxh-who">
        <span className="cx-av cxh-av" aria-hidden="true">
          {[...dash.name.trim()][0]?.toUpperCase() ?? '•'}
        </span>
        <h1 id="cxh-hello-t">
          <small>{dash.evening ? d.evening : d.morning}</small>
          <b>
            <bdi>{dash.name}</bdi>
          </b>
        </h1>
      </div>
      {dash.cardShown && (
      <Link href={`${base}/carte`} className={`cxh-card${c ? ' is-on' : ''}`} id="cxh-card" aria-label={`${d.card.title} · ${d.card.open}`}>
        <span className="cxh-card-txt">
          <b>{d.card.title}</b>
          <small>{line}</small>
          {/* every amount with its words under it: the saving, or the card's price */}
          {c ? c.saved > 0 && <AmountWords amount={c.saved} locale={locale} className="cxh-words" /> : <AmountWords amount={CARD_PRICE_TTC} locale={locale} className="cxh-words" />}
        </span>
        <Ai name="wallet" size={40} className="cxh-card-ic" />
      </Link>
      )}
    </section>
  )
}

/** no project yet: «دارك تبدا من هنا», three steps and «ابدا مشروعك» (the photo is gone, Saif 11/12/2026) */
function StartCard({ locale, t, base, picks }: ProjectsHomeProps) {
  const d = t.v4espaces.cx.home.dash.start
  const h = t.v4espaces.home
  return (
    <section className="cxh-start" id="cx-empty" aria-labelledby="cxh-start-t">
      <div className="cxh-start-top">
        <Ai name="house" size={64} className="cxh-start-ic" />
        <span>
          <h2 id="cxh-start-t">{d.title}</h2>
          <small>{d.lead}</small>
        </span>
      </div>
      <ol className="cxh-steps">
        {d.steps.map((step, i) => (
          <li key={step}>
            <b className="num">{formatNumber(i + 1)}</b>
            {step}
          </li>
        ))}
      </ol>
      <div className="cxh-start-acts">
        <Link href={`/${locale}/commencer`} className="es-btn es-btn-yellow es-btn-block" id="cx-start">
          {d.go}
        </Link>
        {picks > 0 && (
          <Link href={`${base}/demandes/nouvelle`} className="es-btn es-btn-line es-btn-block" id="cx-send">
            {h.client.sendPicks}
          </Link>
        )}
      </div>
    </section>
  )
}

/**
 * «وصول سريع» (Saif 11/12/2026): eight 3D buttons. A page that is a journey of its own opens (the calculator); the
 * pages of the space open in the space; the models, the news and «كلّمنا» open a window on this page.
 */
function Quick({ locale, t, base, dash }: ProjectsHomeProps) {
  const q = t.v4espaces.cx.home.dash.quick
  const items: { id: string; label: string; ai: AiName; href?: string; sheet?: string; count?: number; hot?: boolean; dark?: boolean }[] = [
    { id: 'calc', label: q.calc, ai: 'calculator', href: `/${locale}/simulateur?kind=construction` },
    { id: 'models', label: q.models, ai: 'blueprint', sheet: MODELS_SHEET },
    { id: 'choices', label: q.choices, ai: 'sofa', href: `${base}/projet` },
    { id: 'documents', label: q.documents, ai: 'upload', href: `${base}/documents`, count: dash.missing, hot: true },
    // Saif 17/12/2026: البطاقة مخبّية ← في بلاصتها «أسئلة متكرّرة» (الثمانية يقعدو ثمانية)
    dash.cardShown ? { id: 'card', label: q.card, ai: 'wallet', href: `${base}/carte` } : { id: 'faq', label: q.faq, ai: 'magnifier', href: `/${locale}/questions` },
    { id: 'news', label: q.news, ai: 'megaphone', sheet: NEWS_SHEET, count: dash.unread },
    { id: 'settings', label: q.settings, ai: 'key', href: `${base}/profil` },
    { id: 'call', label: q.call, ai: 'phone', sheet: CALL_SHEET, dark: true },
  ]
  return (
    <section className="cxh-quick" aria-labelledby="cxh-quick-t">
      <h2 id="cxh-quick-t">{q.title}</h2>
      <ul className="cxh-grid">
        {items.map((it) => {
          const inner = (
            <>
              <span className="cxh-q-ic">
                <Ai name={it.ai} size={34} />
                {it.count ? (
                  <span className={`cx-count${it.hot ? ' is-hot' : ''}`} aria-hidden="true">
                    {it.count > 99 ? '99+' : formatNumber(it.count)}
                  </span>
                ) : null}
              </span>
              <span className="cxh-q-txt">{it.label}</span>
            </>
          )
          const cls = `cxh-q${it.dark ? ' is-dark' : ''}`
          const label = it.count ? `${it.label} (${formatNumber(it.count)})` : undefined
          return (
            <li key={it.id}>
              {it.sheet ? (
                <SheetOpen target={it.sheet} className={cls} id={`cxh-q-${it.id}`} label={label}>
                  {inner}
                </SheetOpen>
              ) : (
                <Link href={it.href ?? base} className={cls} id={`cxh-q-${it.id}`} aria-label={label}>
                  {inner}
                </Link>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** «فضاءاتك» and the language, as small chips (the spaces only when he has more than one) */
function Spaces({ locale, t, dash }: ProjectsHomeProps) {
  const d = t.v4espaces.cx.home.dash
  const other = locale === 'ar' ? 'fr' : 'ar'
  return (
    <nav className="cxh-spaces" aria-label={d.spaces} id="cxh-spaces">
      {dash.spaces && <span className="cxh-spaces-t">{d.spaces}</span>}
      {dash.spaces?.map((s) => (
        <Link key={s.key} href={s.href} className={`cxh-chip${s.current ? ' is-on' : ''}`} aria-current={s.current ? 'page' : undefined} data-space={s.key}>
          {s.label}
          {s.unread ? (
            <span className="cx-count is-hot" aria-label={`${t.notify.unread} ${s.unread}`}>
              {s.unread > 99 ? '99+' : s.unread}
            </span>
          ) : null}
        </Link>
      ))}
      <LangLink href={`/${other}/citoyen`} other={other} className="cxh-chip cxh-lang">
        <span lang={other}>{t.common.otherLang}</span>
      </LangLink>
    </nav>
  )
}

/** «الموديلات»: the newest published models, in a window; each opens its own page, «شوف الكلّ» the gallery */
function ModelsSheet({ locale, t, dash }: ProjectsHomeProps) {
  const d = t.v4espaces.cx.home.dash
  return (
    <Sheet id={MODELS_SHEET} title={d.quick.models} kicker={d.models.lead} closeLabel={t.v4espaces.frame.close} wide>
      {dash.models.length === 0 ? (
        <p className="es-words">{d.models.none}</p>
      ) : (
        <ul className="cxh-models" id="cxh-models-list">
          {dash.models.map((m) => (
            <li key={m.slug}>
              <Link href={`/${locale}/modeles/${m.slug}`} className="cxh-model">
                <span className="cxh-model-img">
                  {m.cover ? (
                    // eslint-disable-next-line @next/next/no-img-element -- the model's cover, in the size it shows at (fileImage)
                    <img {...fileImage(`/api/files/model/${m.cover}`, 'card', '(min-width: 760px) 200px, 45vw')} alt="" loading="lazy" decoding="async" />
                  ) : (
                    <Ai name="house" size={48} />
                  )}
                </span>
                <b dir="auto">{m.title}</b>
                <small>{[fillText(d.models.area, { n: formatNumber(m.area) }), m.bedrooms ? fillText(d.models.rooms, { n: formatNumber(m.bedrooms) }) : null].filter(Boolean).join(' · ')}</small>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link href={`/${locale}/modeles`} className="es-btn es-btn-line es-btn-block cxh-models-all" id="cxh-models-all">
        {d.models.all}
      </Link>
    </Sheet>
  )
}

/** «كلّمنا»: the team's phone and WhatsApp, in a window */
function CallSheet({ t }: ProjectsHomeProps) {
  const d = t.v4espaces.cx.home.dash
  const links = phoneLinks(companyPhoneLabel())
  return (
    <Sheet id={CALL_SHEET} title={d.quick.call} kicker={d.call.lead} closeLabel={t.v4espaces.frame.close}>
      <div className="cxh-call">
        <a href={links?.tel ?? companyPhoneHref()} className="es-btn es-btn-ink es-btn-block cxh-call-tel" id="cxh-call-tel">
          <Ai name="phone" size={26} />
          <span>
            {d.call.phone}{' '}
            <b dir="ltr" className="num">
              {companyPhoneLabel()}
            </b>
          </span>
        </a>
        {links?.wa ? (
          <a href={links.wa} className="es-btn es-btn-line es-btn-block" id="cxh-call-wa" target="_blank" rel="noopener noreferrer">
            {d.call.whatsapp}
          </a>
        ) : null}
      </div>
    </Sheet>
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
          {fill(countForm(locale, set.pieces, fin.choices), { n: formatNumber(set.pieces), total: formatMoney(set.amount, locale) })}
          <small>{set.status === 'sent' ? fin.sent : fin.cart}</small>
        </span>
      ) : (
        <span>{fin.pickMine}</span>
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
function ProjectPopup({ locale, t, base, news, choices, card: c, place }: ProjectsHomeProps & { card: ProjectCard; place: string | null }) {
  const x = t.v4espaces.cx.home
  const h = t.v4espaces.home
  const title = workLabel(c, t)
  const date = (iso: string) => formatDate(iso.slice(0, 10))
  // the last news: the last report the team validated on the site; before the site, the last notification about it
  const note = news.find((n) => n.href?.includes(c.id)) ?? null
  const last = c.news ? { at: c.news.date, text: c.news.text, photos: c.news.photos } : note ? { at: note.at, text: note.text, photos: 0 } : null
  const contact = c.lead ? phoneLinks(c.lead.phone) : phoneLinks(companyPhoneLabel())
  const f = t.v4espaces.cx.journey.facts
  const a = c.asked
  const words = journeyWords(c.journey, c.missing, t)
  const current = c.journey.steps[c.journey.at - 1]
  // «شنوّة طلبت» = what HE answered when he started, in his words; what he never answered is not shown
  // an estimate is a range: whole dinars, on a row of its own (two amounts with millimes did not fit a third of a row)
  const dinars = (n: number) => `${formatNumber(Math.round(n))} ${currencyLabel(locale)}`
  type Fact = { k: string; v: string | null; money?: number; wide?: boolean }
  const asked: Fact[] = [
    // a fence's length has its own line: the kind says «سور» alone (no «سور · 48 متر طولي» beside «الطول 48 م»)
    { k: x.kind, v: c.work_kind === 'cloture' ? t.works.kinds.cloture : title },
    { k: x.place, v: place },
    { k: f.length, v: c.linear_meters ? fill(f.lengthN, { n: formatNumber(c.linear_meters) }) : null },
    { k: x.area, v: c.area ? fill(h.client.area, { n: formatNumber(c.area) }) : null },
    { k: x.floors, v: c.floors ? formatNumber(c.floors) : null },
    { k: f.budget, v: a.budget !== null ? formatMoney(a.budget, locale) : null, money: a.budget ?? undefined },
    { k: f.estimate, v: a.estimate ? fill(f.between, { low: dinars(a.estimate.low), high: dinars(a.estimate.high) }) : null, wide: true },
    { k: f.works, v: a.works ? ((t.sim.stages as Record<string, { name: string } | undefined>)[a.works]?.name ?? null) : null },
    { k: f.model, v: a.model ? (locale === 'fr' ? a.model.fr : a.model.ar) : null },
    { k: f.plan, v: a.hasPlan === null ? null : a.hasPlan ? f.planYes : f.planNo },
    { k: f.architect, v: a.architect ?? (a.hasArchitect === null ? null : a.hasArchitect ? t.journey.architectYes : t.journey.architectNo) },
    { k: f.start, v: wantedStartLabel(a.start, locale) },
    { k: x.sent, v: date(c.createdAt) },
  ]
  const facts = asked.filter((fact): fact is Fact & { v: string } => !!fact.v)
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
        <div className={`cx-pop-hero${kindIcon(c) ? ' is-ic' : ''}`}>
          <KindPicture c={c} size={800} />
          <span className="cx-pop-stage">
            <b className="num">{fill(t.v4espaces.cx.journey.stageOf, { n: c.journey.at, total: c.journey.steps.length })}</b> ·{' '}
            {current ? t.v4espaces.cx.journey.steps[current.key] : ''}
          </span>
        </div>
        <JourneyLine journey={c.journey} t={t} />
        <div className={`cx-pop-now${c.journey.mine ? ' is-mine' : ''}`}>
          <p>
            <b>{words.word}</b>
            {words.who && <span>{words.who}</span>}
          </p>
          <small>
            {h.next}: {words.next}
          </small>
        </div>

        <section className="cx-pop-sec">
          <h3>{x.asked}</h3>
          <dl className="cx-facts">
            {facts.map((fact) => (
              <div key={fact.k} className={fact.wide ? 'is-wide' : undefined}>
                <dt>{fact.k}</dt>
                <dd dir="auto">{fact.v}</dd>
                {fact.money !== undefined && <AmountWords amount={fact.money} locale={locale} className="cx-words" />}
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

        {/* his finishes for THIS project, one clear button (owner 09/12/2026, point 2) */}
        {finishesOpen(c) && (
          <div className="cx-pop-fin">
            <FinishesButton locale={locale} t={t} requestId={c.id} set={choices.get(c.id) ?? null} className="es-btn es-btn-yellow es-btn-block" id={`cx-pop-fin-${c.ref}`} />
          </div>
        )}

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
