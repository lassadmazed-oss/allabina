'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react'
import { Ico } from '@/components/ds/light'
import { reloadHeaderAccount } from '@/components/HeaderAccount'
import { loadPicks, usePicks } from '@/components/PublicPicks'
import { pickArticleAction, togglePickAction, unpickArticleAction } from '@/lib/actions/basket'
import type { Locale } from '@/lib/i18n'

/**
 * «زيد لمشروعي» that never leaves the page (owner 09/12/2026, on /choix: «every time I add something I get a refresh
 * and go back to the top, this is so bad and a very bad user experience»).
 *
 * The button is still a form (pickArticleAction / unpickArticleAction: a browser without JS changes page as before).
 * With JS the submit stays here: the card says «في مشروعي» at once, togglePickAction saves it and answers, the count
 * and the tray come back in place (router.refresh: same address, same scroll, the cards «شوف أكثر» loaded stay), and a
 * small note says it — «زِدناها لمشروعك · شوف السلّة» — or why not, in place (basket full, a team account…). When the
 * name and number come first (gate_estimate), the visitor's door opens in the site's sheet, not as a new page.
 *
 * The same buttons serve the catalogue's cards, its tray, and the article's page.
 */
export type PickTexts = {
  add: string
  inProject: string
  pendingPick: string
  added: string
  removed: string
  seeCart: string
  generic: string
  errors: Record<string, string>
}

type Say = { tone: 'ok' | 'err'; text: string; cart: boolean }
const SAY = 'alb:pick'
const say = (detail: Say) => window.dispatchEvent(new CustomEvent<Say>(SAY, { detail }))
/** the same small note from another control (the in-space catalogue's quantity, components/espaces/client/ShopSheet.tsx) */
export const pickNote = (tone: 'ok' | 'err', text: string) => say({ tone, text, cart: false })

type SheetApi = { open: (view: { url: string }) => void } | null | undefined

/**
 * one pick or unpick, saved without a page change; `done(false)` puts the card back as it was. `project`: the request
 * whose cart it is (the in-space catalogue, one open cart per request); none = the cart he works on
 */
function usePick(locale: Locale, articleId: string, back: string, texts: PickTexts, project?: string) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const run = (on: boolean, done: (ok: boolean) => void) =>
    start(async () => {
      const result = await togglePickAction({ locale, articleId, on, back, requestId: project }).catch(() => null)
      if (!result || !result.ok) {
        done(false)
        say({ tone: 'err', text: (result && texts.errors[result.err]) || texts.generic, cart: false })
        return
      }
      done(true)
      loadPicks(true)
      reloadHeaderAccount(locale)
      if (result.door) {
        const sheet = (window as unknown as { ALB_SHEET?: SheetApi }).ALB_SHEET
        if (sheet) sheet.open({ url: result.door })
        else window.location.assign(result.door)
      } else {
        say({ tone: 'ok', text: on ? texts.added : texts.removed, cart: on })
      }
      // the tray, its count and its total, drawn again by the server — the address and the scroll stay
      router.refresh()
    })
  return { pending, run }
}

const Hidden = ({ locale, articleId, back }: { locale: Locale; articleId: string; back: string }) => (
  <>
    <input type="hidden" name="locale" value={locale} />
    <input type="hidden" name="article_id" value={articleId} />
    <input type="hidden" name="back" value={back} />
  </>
)

/** the card's button: «زيد لمشروعي» ↔ «في مشروعي» (the same button takes it out, as in the design) */
export function PickToggle({
  locale,
  articleId,
  back,
  initialOn,
  needAccount,
  texts,
  big = false,
  id,
  className = '',
  project,
}: {
  locale: Locale
  articleId: string
  back: string
  /** from the server: in his board / basket (the cached page draws everyone as a visitor: the browser knows better) */
  initialOn: boolean
  /** a visitor while the name and number come first: his pick waits, it is not «في مشروعك» yet */
  needAccount: boolean
  texts: PickTexts
  big?: boolean
  id?: string
  className?: string
  /** the request whose cart it is (the in-space catalogue); none = the cart he works on */
  project?: string
}) {
  const stored = usePicks()?.articles.includes(articleId) ?? false
  const [mine, setMine] = useState<boolean | null>(null)
  const { pending, run } = usePick(locale, articleId, back, texts, project)
  const on = mine ?? (initialOn || stored)
  return (
    <form
      action={on ? unpickArticleAction : pickArticleAction}
      className={className}
      onSubmit={(e) => {
        e.preventDefault()
        if (pending) return
        const next = !on
        setMine(next)
        run(next, (ok) => {
          if (!ok) setMine(!next)
        })
      }}
    >
      <Hidden locale={locale} articleId={articleId} back={back} />
      <button id={id} className={`ch-add${big ? ' ch-add--big' : ''}${on ? ' is-in' : ''}`} type="submit" aria-pressed={on} aria-busy={pending || undefined} data-pick={articleId}>
        <span className={big ? 'ch-add-ic' : 'ch-add-plus'} aria-hidden="true">
          <Ico id="plus" className="i" />
          <Ico id="check" className="i" />
        </span>
        <span className="ch-add-t">{on ? (needAccount ? texts.pendingPick : texts.inProject) : texts.add}</span>
      </button>
    </form>
  )
}

/** the tray's ✕: takes one piece out, the tray stays open */
export function PickRemove({
  locale,
  articleId,
  back,
  label,
  texts,
  children,
  project,
}: {
  locale: Locale
  articleId: string
  back: string
  label: string
  texts: PickTexts
  children: ReactNode
  project?: string
}) {
  const { pending, run } = usePick(locale, articleId, back, texts, project)
  return (
    <form
      action={unpickArticleAction}
      onSubmit={(e) => {
        e.preventDefault()
        if (!pending) run(false, () => {})
      }}
    >
      <Hidden locale={locale} articleId={articleId} back={back} />
      <button className="ch-pick-x" type="submit" aria-label={label} disabled={pending} data-unpick={articleId}>
        {children}
      </button>
    </form>
  )
}

/** the small note under the page: what was done, or why not, and «شوف السلّة» (opens the tray when it is there) */
export function PickToast({ seeCart }: { seeCart: string }) {
  const [msg, setMsg] = useState<Say | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    const hear = (e: Event) => {
      setMsg((e as CustomEvent<Say>).detail)
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setMsg(null), 4500)
    }
    window.addEventListener(SAY, hear)
    return () => {
      window.removeEventListener(SAY, hear)
      if (timer.current) clearTimeout(timer.current)
    }
  }, [])
  return (
    <div
      id="pick-toast"
      role={msg?.tone === 'err' ? 'alert' : 'status'}
      aria-live="polite"
      className={`fixed inset-x-3 bottom-24 z-[60] mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm font-semibold shadow-lg transition ${
        msg ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-2 opacity-0'
      } ${msg?.tone === 'err' ? 'bg-bad text-white' : 'bg-ink text-white'}`}
    >
      <span>{msg?.text}</span>
      {/* a page with no tray (the article's page) passes no «شوف السلّة» */}
      {msg?.cart && seeCart && (
        <button
          type="button"
          className="shrink-0 rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold text-white"
          onClick={() => {
            document.getElementById('catalogue-basket')?.click()
            setMsg(null)
          }}
        >
          {seeCart}
        </button>
      )}
    </div>
  )
}
