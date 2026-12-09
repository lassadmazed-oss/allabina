'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition } from 'react'
import AmountWords from '@/components/AmountWords'
import { PickRemove, PickToast, PickToggle, pickNote, type PickTexts } from '@/components/ds/choix/PickToggle'
import { Ai, type AiName } from '@/components/espaces/Ai'
import { setPickQuantityAction } from '@/lib/actions/board'
import type { QuantityMode } from '@/lib/choices'
import { fileImage } from '@/lib/file-image'
import { formatMoney, formatNumber } from '@/lib/format'
import type { Locale } from '@/lib/i18n'

/**
 * Picking stays in the space (owner 09/12/2026, point 4: «اختار opens the catalogue in the in-page sheet with a simple
 * cart — add, qty, remove, total, أكّد — scoped to that request; no navigation to /ar/choix»).
 *
 * The sheet `#cx-shop` on «اختياراتي» (the cart of one request): the categories as tabs, each piece with the same
 * button as the catalogue (PickToggle → togglePickAction, lib/pick.ts: nothing changes page), and «سلّتي» — his
 * pieces with their quantity (setPickQuantityAction), the ✕ (PickRemove), the total and «أكّد». Every change is saved
 * at once and the page behind is drawn again by the server (router.refresh: same address, the sheet stays open);
 * «أكّد» closes the sheet on his board, already up to date. The amounts are the server's (the board's lines), never
 * worked out here.
 */

export const SHOP_ID = 'cx-shop'
const OPEN = 'alb:shop'
const CART = 'cart'

export type ShopCategory = { code: string; name: string; icon: AiName }
export type ShopArticle = { id: string; ref: string; category: string; name: string; company: string; cover: string | null; price: number; mode: QuantityMode }
export type ShopLine = { id: string; name: string; category: string; cover: string | null; quantity: number; mode: QuantityMode; amount: number; available: boolean }
export type ShopTexts = PickTexts & {
  /** «سلّتي ({n})» */
  cart: string
  total: string
  confirm: string
  confirmNote: string
  emptyCart: string
  emptyCategory: string
  less: string
  more: string
  quantity: string
  remove: string
  by: string
  units: Record<QuantityMode, string>
  /** the short unit beside a quantity: «م²», «قطعة» */
  measure: Record<QuantityMode, string>
}

const thumb = (cover: string | null) => (
  <span className="cx-ch-thumb">
    {cover && (
      // eslint-disable-next-line @next/next/no-img-element -- read from /api/files after the visibility check
      <img {...fileImage(`/api/files/partner/${cover}`, 'thumb')} alt="" loading="lazy" />
    )}
  </span>
)

/** opens the sheet, on one category (a tile's «بدّل», a chip) or where it was */
export function ShopOpen({ category, className, id, children }: { category?: string; className?: string; id?: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      id={id}
      className={className}
      aria-haspopup="dialog"
      aria-controls={SHOP_ID}
      onClick={() => {
        window.dispatchEvent(new CustomEvent<string | null>(OPEN, { detail: category ?? null }))
        const sheet = document.getElementById(SHOP_ID) as HTMLDialogElement | null
        if (sheet && !sheet.open) sheet.showModal()
      }}
    >
      {children}
    </button>
  )
}

/** a piece's quantity in the cart: − / + by one, or typed (m² of paint); saved at once, the amount comes back from the server */
function Quantity({ locale, project, line, texts }: { locale: Locale; project: string; line: ShopLine; texts: ShopTexts }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const shown = String(line.quantity).replace('.', ',')
  const [value, setValue] = useState(shown)
  const save = (quantity: string) =>
    start(async () => {
      const result = await setPickQuantityAction({ locale, articleId: line.id, quantity, requestId: project }).catch(() => null)
      if (!result || !result.ok) {
        setValue(shown)
        pickNote('err', (result && texts.errors[result.err]) || texts.generic)
        return
      }
      router.refresh()
    })
  const step = (by: number) => {
    const next = Math.max(1, Math.round((line.quantity + by) * 100) / 100)
    setValue(String(next).replace('.', ','))
    save(String(next))
  }
  return (
    <form
      className="cx-shop-qty"
      aria-busy={pending || undefined}
      onSubmit={(e) => {
        e.preventDefault()
        if (value !== shown) save(value)
      }}
    >
      <button type="button" className="cx-shop-step" onClick={() => step(-1)} disabled={pending || line.quantity <= 1} aria-label={`${texts.less} — ${line.name}`}>
        −
      </button>
      {/* the number and its unit together (manager 09/12/2026: «360 م²», not a bare number) */}
      <span className="cx-shop-num">
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={() => {
            if (value !== shown) save(value)
          }}
          inputMode="decimal"
          dir="ltr"
          aria-label={`${texts.quantity} (${texts.measure[line.mode]}) — ${line.name}`}
          className="es-input num"
        />
        <small className="cx-shop-unit">{texts.measure[line.mode]}</small>
      </span>
      <button type="button" className="cx-shop-step" onClick={() => step(1)} disabled={pending} aria-label={`${texts.more} — ${line.name}`}>
        +
      </button>
    </form>
  )
}

export function ShopBody({
  locale,
  project,
  back,
  categories,
  articles,
  lines,
  total,
  start,
  texts,
}: {
  locale: Locale
  /** the request whose cart this is (one open cart per request, 09/12/2026): every pick here goes to that cart */
  project: string
  /** his board: where a no-JS form comes back to */
  back: string
  categories: ShopCategory[]
  articles: ShopArticle[]
  lines: ShopLine[]
  /** the pieces' total, from the server */
  total: number
  /** the tab it opens on when the address opens it (the page's `<Sheet param="catalogue">`): `?catalogue=panier` = his cart */
  start: 'cart' | null
  texts: ShopTexts
}) {
  const [tab, setTab] = useState<string>(start === 'cart' ? CART : (categories[0]?.code ?? CART))
  useEffect(() => {
    const hear = (e: Event) => {
      const code = (e as CustomEvent<string | null>).detail
      if (code && categories.some((c) => c.code === code)) setTab(code)
    }
    window.addEventListener(OPEN, hear)
    return () => window.removeEventListener(OPEN, hear)
  }, [categories])
  // the tab he is on stays in sight in the row (a tile's «بدّل» opens a category further along)
  useEffect(() => {
    document.getElementById(tab === CART ? 'catalogue-basket' : `cx-shop-tab-${tab}`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [tab])
  const mine = new Set(lines.map((l) => l.id))
  const inCategory = (code: string) => lines.filter((l) => l.category === code).length
  const shown = articles.filter((a) => a.category === tab)
  const close = () => (document.getElementById(SHOP_ID) as HTMLDialogElement | null)?.close()

  return (
    <div className="cx-shop">
      <div className="cx-shop-tabs" role="tablist">
        {/* `catalogue-basket`: the note's «شوف السلّة» opens this tab (PickToast) */}
        <button type="button" role="tab" id="catalogue-basket" aria-selected={tab === CART} className={`cx-shop-tab is-cart${tab === CART ? ' is-on' : ''}`} onClick={() => setTab(CART)}>
          <Ai name="sofa" size={22} />
          {texts.cart.replace('{n}', formatNumber(lines.length))}
        </button>
        {categories.map((c) => {
          const n = inCategory(c.code)
          return (
            <button key={c.code} type="button" role="tab" id={`cx-shop-tab-${c.code}`} aria-selected={tab === c.code} className={`cx-shop-tab${tab === c.code ? ' is-on' : ''}`} onClick={() => setTab(c.code)}>
              <Ai name={c.icon} size={22} />
              {c.name}
              {n > 0 && <span className="cx-shop-n num">{formatNumber(n)}</span>}
            </button>
          )
        })}
      </div>

      {tab === CART ? (
        lines.length === 0 ? (
          <p className="cx-shop-empty" id="cx-shop-empty">
            {texts.emptyCart}
          </p>
        ) : (
          <ul className="cx-shop-list" id="cx-shop-cart">
            {lines.map((l) => (
              <li key={l.id} className={`cx-shop-item is-line${l.available ? '' : ' is-gone'}`} data-line={l.id}>
                {thumb(l.cover)}
                <span className="cx-shop-name">
                  <b>{l.name}</b>
                  {!(l.available && l.mode !== 'fixed') && <small>{l.available ? texts.units.fixed : texts.errors.article_gone}</small>}
                </span>
                {l.available ? (
                  <span className="cx-shop-amt">
                    <b className="num">{formatMoney(l.amount, locale)}</b>
                    <AmountWords amount={l.amount} locale={locale} />
                  </span>
                ) : (
                  <span />
                )}
                {/* its own line under the name: the quantity and its unit, and «انزع» (09/12/2026: room for «360 م²» on a phone) */}
                <span className="cx-shop-do">
                  {l.available && l.mode !== 'fixed' ? <Quantity key={`${l.id}:${l.quantity}`} locale={locale} project={project} line={l} texts={texts} /> : <span />}
                  <PickRemove locale={locale} project={project} articleId={l.id} back={back} label={`${texts.remove} — ${l.name}`} texts={texts}>
                    {texts.remove}
                  </PickRemove>
                </span>
              </li>
            ))}
          </ul>
        )
      ) : shown.length === 0 ? (
        <p className="cx-shop-empty">{texts.emptyCategory}</p>
      ) : (
        <ul className="cx-shop-list" id="cx-shop-list">
          {shown.map((a) => (
            <li key={a.id} className="cx-shop-item" data-a={a.ref}>
              {thumb(a.cover)}
              <span className="cx-shop-name">
                <b>{a.name}</b>
                <small>
                  {texts.by} <bdi>{a.company}</bdi>
                </small>
                <span className="cx-shop-price">
                  <b className="num">{formatMoney(a.price, locale)}</b> <small>{texts.units[a.mode]}</small>
                </span>
                <AmountWords amount={a.price} locale={locale} />
              </span>
              <PickToggle locale={locale} project={project} articleId={a.id} back={back} initialOn={mine.has(a.id)} needAccount={false} texts={texts} className="cx-shop-add" />
            </li>
          ))}
        </ul>
      )}

      <div className="cx-shop-foot">
        <p className="cx-shop-total">
          <small>{texts.total}</small>
          <b className="num" id="cx-shop-total">
            {formatMoney(total, locale)}
          </b>
          <AmountWords amount={total} locale={locale} />
        </p>
        <button type="button" className="es-btn es-btn-yellow" id="cx-shop-ok" onClick={close}>
          {texts.confirm}
        </button>
        <small className="cx-shop-note">{texts.confirmNote}</small>
        <PickToast seeCart={texts.seeCart} />
      </div>
    </div>
  )
}
