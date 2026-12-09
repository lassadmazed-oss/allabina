import Link from 'next/link'
import type { ReactNode } from 'react'
import AmountWords from '@/components/AmountWords'
import { Ai, type AiName } from '@/components/espaces/Ai'
import { ShopOpen } from '@/components/espaces/client/ShopSheet'
import { chooseArticleAction, removeChoiceAction } from '@/lib/actions/board'
import type { BoardLine, BoardTotals } from '@/lib/board'
import { articleSlug, type ChoiceCategory } from '@/lib/choices'
import { fileImage } from '@/lib/file-image'
import { countForm, formatMoney, formatNumber, formatQuantity } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import { fill } from '@/lib/lbina-text'
import { partnerSlug } from '@/lib/partners'

/**
 * «اختياراتي» compact (owner 08/12/2026: «more compact, takes less space, better organised»). The same lines and
 * totals as BoardView (lib/board.ts), which stays as it is for the admin: here the total and the one thing to do come
 * first; the chosen categories are small tiles (two a row on a phone, four on a wide screen), the others one row of
 * chips, all in a box that scrolls on its own; how the total adds up folds behind one line.
 */

/** each category's 3D icon (the design's AI-made set); a new category takes the palette */
const ICONS: Record<string, AiName> = {
  peinture: 'paint',
  'revetement-sol': 'floor',
  faience: 'wall',
  portes: 'door',
  fenetres: 'house',
  eclairage: 'bulb',
  cuisine: 'faucet',
  sanitaire: 'bathtub',
  mobilier: 'sofa',
  jardin: 'tree',
}

/** a category's 3D icon (the in-space catalogue's tabs too) */
export const categoryIcon = (code: string): AiName => ICONS[code] ?? 'palette'

type Common = { lines: BoardLine[]; categories: ChoiceCategory[]; locale: Locale; t: Dict }

const shownOf = (categories: ChoiceCategory[], lines: BoardLine[]) => categories.filter((cat) => cat.is_active || lines.some((l) => l.category_code === cat.code))

/** the state: the house (its «بدّل» opens the form), the total in figures and in words, how many categories, the action */
export function BoardSummary({ lines, categories, totals, taxMode, locale, t, amenagement, house, form, formOpen = false, cart = false, action, children }: Common & {
  totals: BoardTotals
  taxMode: 'ht' | 'ttc'
  amenagement: boolean
  /** the house in one line (type · area · floors · method) */
  house: ReactNode
  /** the house's form, folded behind the house line (a draft only) */
  form?: ReactNode
  formOpen?: boolean
  /** the finishes of one project (finishes per project, 08/12/2026): the total is the pieces alone */
  cart?: boolean
  /** beside the house line when there is no form: «بدّل المشروع» */
  action?: ReactNode
  /** the send button (or the sent note) */
  children?: ReactNode
}) {
  const c = t.choices
  const shown = shownOf(categories, lines)
  const chosen = shown.filter((cat) => lines.some((l) => l.category_code === cat.code && l.available)).length
  const row = (
    <>
      <Ai name={amenagement ? 'shop' : 'house'} size={30} />
      <p>{house}</p>
    </>
  )
  return (
    <section id="board-total" className="cx-box cx-ch-sum">
      {form ? (
        <details id="board-settings" className="cx-ch-set" open={formOpen}>
          <summary className="cx-ch-house">
            {row}
            <span className="cx-ch-go">{c.change}</span>
          </summary>
          {form}
        </details>
      ) : (
        <div className="cx-ch-house">
          {row}
          {action}
        </div>
      )}
      <div className="cx-ch-total">
        <p>
          <small>{cart ? t.v4espaces.cx.fin.total : amenagement ? t.works.grandTotalShop : c.grandTotal}</small>
          <b id="board-grand-total" className="num">
            {formatMoney(cart ? totals.choices : totals.total, locale)}
          </b>
          <AmountWords amount={cart ? totals.choices : totals.total} locale={locale} />
          <span className="cx-ch-tax">{taxMode === 'ttc' ? t.sim.taxTtc : t.sim.taxHt}</span>
        </p>
        <span className="cx-ch-count" title={c.chosenOf}>
          <span className="num" dir="ltr">
            {formatQuantity(chosen)}/{formatQuantity(shown.length)}
          </span>
          <small>{c.chosenOf}</small>
        </span>
      </div>
      {children}
    </section>
  )
}

/** the chosen categories as small tiles (what, by whom, the amount, the quantity); the others as one row of chips */
export function BoardTiles({ lines, categories, locale, t, editable, shop = false, project }: Common & {
  editable: boolean
  /** the catalogue is the sheet over the page (owner 09/12/2026, point 4: a request's cart): «بدّل» and the chips open it, no /choix */
  shop?: boolean
  /** the request whose cart this is (one open cart per request, 09/12/2026): the forms change that cart */
  project?: string
}) {
  const c = t.choices
  const measure = t.v4espaces.cx.fin.shop.measure
  const shown = shownOf(categories, lines)
  const set = shown.filter((cat) => lines.some((l) => l.category_code === cat.code))
  const empty = shown.filter((cat) => !lines.some((l) => l.category_code === cat.code))
  const line = (l: BoardLine) => (
    <div key={l.article_id} className={`cx-ch-line${l.available ? '' : ' is-gone'}`}>
      <span className="cx-ch-thumb">
        {l.cover && (
          // eslint-disable-next-line @next/next/no-img-element -- read from /api/files after the visibility check
          <img {...fileImage(`/api/files/partner/${l.cover}`, 'thumb')} alt="" loading="lazy" />
        )}
      </span>
      <span className="cx-ch-name">
        {l.available ? <Link href={`/${locale}/choix/${articleSlug(l.ref)}`}>{l.name}</Link> : <b>{l.name}</b>}
        <small>
          {c.by}{' '}
          <bdi>{l.available && l.partner_ref ? <Link href={`/${locale}/partenaires/${partnerSlug(l.partner_ref)}`}>{l.company_name}</Link> : l.company_name}</bdi>
        </small>
      </span>
      <div className="cx-ch-foot">
        {l.available ? (
          <p className="cx-ch-amt">
            <b className="num">{formatMoney(l.amount, locale)}</b>
            <AmountWords amount={l.amount} locale={locale} />
          </p>
        ) : (
          <small className="cx-ch-gone">{c.unavailable}</small>
        )}
        {(l.available || editable) && (
          <details className="cx-meet cx-ch-more">
            <summary>
              {/* the unit beside the number («360 م²», «2 قطعة»), the cart sheet's words (manager 09/12/2026) */}
              {l.available && l.quantity_mode !== 'fixed' ? (
                <>
                  <span className="num">{formatQuantity(l.quantity)}</span> {measure[l.quantity_mode]}
                </>
              ) : l.available ? (
                c.unit.fixed
              ) : (
                c.remove
              )}
            </summary>
            {l.available && (
              <p className="cx-ch-unit">
                <span className="num">{formatMoney(l.price, locale)}</span> {c.unit[l.quantity_mode]}
                <AmountWords amount={l.price} locale={locale} />
              </p>
            )}
            {editable && (
              <div className="cx-ch-edit">
                {l.available && l.quantity_mode !== 'fixed' && (
                  <form action={chooseArticleAction} className="cx-ch-qty">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="article_id" value={l.article_id} />
                    {project && <input type="hidden" name="request_id" value={project} />}
                    {project && <input type="hidden" name="back" value={`/${locale}/citoyen/projet?demande=${project}`} />}
                    <input
                      name="quantity"
                      inputMode="decimal"
                      dir="ltr"
                      required
                      aria-label={`${c.quantity} (${measure[l.quantity_mode]}) — ${l.name}`}
                      defaultValue={String(l.quantity).replace('.', ',')}
                      className="es-input"
                    />
                    <small className="cx-ch-qty-unit">{measure[l.quantity_mode]}</small>
                    <button type="submit" className="es-btn es-btn-sm es-btn-line">
                      {c.update}
                    </button>
                  </form>
                )}
                <form action={removeChoiceAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="article_id" value={l.article_id} />
                  {project && <input type="hidden" name="request_id" value={project} />}
                  {project && <input type="hidden" name="back" value={`/${locale}/citoyen/projet?demande=${project}`} />}
                  <button type="submit" className="es-btn es-btn-sm es-btn-line cx-ch-remove">
                    {c.remove}
                  </button>
                </form>
              </div>
            )}
          </details>
        )}
      </div>
    </div>
  )
  return (
    <section className="cx-box cx-ch-list" aria-labelledby="board-choices-title">
      <h2 id="board-choices-title">{c.myChoices}</h2>
      <div className="cx-ch-scroll">
        {set.length > 0 && (
          <ul id="board-categories" className="cx-ch-cats">
            {set.map((cat) => {
              const own = lines.filter((l) => l.category_code === cat.code)
              // each room / category: how many choices and what they come to (owner 09/12/2026, point 3; choices, not
              // «قطعة», beside «360 م²»: manager 09/12/2026)
              const sum = Math.round(own.reduce((total, l) => total + (l.available ? l.amount : 0), 0) * 1000) / 1000
              return (
                <li key={cat.code} className="cx-ch-cat" id={`board-cat-${cat.code}`}>
                  <div className="cx-ch-cat-top">
                    <b>{nameOf(locale, cat)}</b>
                    {editable &&
                      (shop ? (
                        <ShopOpen category={cat.code} className="cx-ch-go">
                          {c.change}
                        </ShopOpen>
                      ) : (
                        <Link href={`/${locale}/choix?categorie=${cat.code}`} className="cx-ch-go">
                          {c.change}
                        </Link>
                      ))}
                  </div>
                  <p className="cx-ch-cat-sum">
                    {fill(countForm(locale, own.length, t.v4espaces.cx.fin.choices), { n: formatNumber(own.length), total: formatMoney(sum, locale) })}
                    <AmountWords amount={sum} locale={locale} />
                  </p>
                  {own.map(line)}
                </li>
              )
            })}
          </ul>
        )}
        {empty.length > 0 && (
          <div className="cx-ch-empty">
            <small>{c.noChoice}</small>
            <ul>
              {empty.map((cat) =>
                editable && shop ? (
                  <li key={cat.code}>
                    <ShopOpen category={cat.code} className="cx-ch-pick">
                      <Ai name={categoryIcon(cat.code)} size={22} />
                      {nameOf(locale, cat)}
                    </ShopOpen>
                  </li>
                ) : editable ? (
                  <li key={cat.code}>
                    <Link href={`/${locale}/choix?categorie=${cat.code}`} className="cx-ch-pick">
                      <Ai name={ICONS[cat.code] ?? 'palette'} size={22} />
                      {nameOf(locale, cat)}
                    </Link>
                  </li>
                ) : (
                  <li key={cat.code} className="cx-ch-pick">
                    <Ai name={ICONS[cat.code] ?? 'palette'} size={22} />
                    {nameOf(locale, cat)}
                  </li>
                ),
              )}
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}

/** how the total adds up: the works with no choice, the choices, the note */
export function BoardHow({ totals, taxMode, locale, t, amenagement }: { totals: BoardTotals; taxMode: 'ht' | 'ttc'; locale: Locale; t: Dict; amenagement: boolean }) {
  const c = t.choices
  const row = (id: string, label: string, value: number) => (
    <div key={id}>
      <dt>{label}</dt>
      <dd className="num">{formatMoney(value, locale)}</dd>
      <dd className="cx-ch-words">
        <AmountWords amount={value} locale={locale} />
      </dd>
    </div>
  )
  return (
    <details id={amenagement ? 'board-amenagement' : 'board-how'} className="cx-fold">
      <summary>
        <Ai name="calculator" size={28} />
        <b>{amenagement ? t.works.boardAmenagementTitle : c.baseTitle}</b>
      </summary>
      <div className="cx-fold-in">
        <p className="cx-ch-note">{amenagement ? t.works.boardAmenagementNote : c.baseNote}</p>
        <dl className="cx-ch-rows">
          {!amenagement && row('gros', t.sim.grosOeuvre, totals.gros_oeuvre)}
          {!amenagement && row('second', t.sim.secondOeuvre, totals.second_oeuvre)}
          {!amenagement && row('base', c.baseTitle, totals.base)}
          {row('choices', c.choicesTotal, totals.choices)}
          {row('m2', `${t.sim.perM2} · ${taxMode === 'ttc' ? t.sim.taxTtc : t.sim.taxHt}`, totals.perM2)}
        </dl>
        <p className="cx-ch-note">{c.disclaimer}</p>
      </div>
    </details>
  )
}
