'use client'

import '@/styles/v4/admin-search.css'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import Icon, { type IconName } from '@/components/Icon'
import { adminSearchAction } from '@/lib/actions/admin-search'
import { parseQuery, pushRecent, readRecent, searchable, type RecentItem, type SearchKind } from '@/lib/admin-search'
import type { SearchGroup, SearchHit, SearchResult } from '@/lib/admin-search-queries'
import type { AdminSearchText } from '@/lib/i18n/v4/admin-search'

/**
 * The admin search (owner 10/12/2026: «a search bar in all the pages in the admin … very smart and useful»).
 *
 * - `bar`: a field at the end of the desktop path row (the row is there on every page: the field adds no height).
 * - `sheet`: phones and tablets: an icon in the top bar; it opens a full-width sheet over the page (no page change).
 * - Ctrl+K / ⌘K or «/» (outside a field): the field on a desktop, the sheet on a phone.
 * - From 2 letters, 200 ms after the last key: one server call (lib/actions/admin-search.ts), the groups this account
 *   may read, the best first. ↑ ↓ Enter, Esc. The box empty: the last 6 items opened (this browser, this account).
 */

const KIND_ICON: Record<SearchKind, IconName> = {
  project: 'building',
  client: 'user',
  request: 'file',
  quote: 'calc',
  offer: 'chat',
  worker: 'helmet',
  staff: 'users',
  supplier: 'store',
  prospect: 'phone',
  purchase: 'basket',
  order: 'box',
  invoice: 'coins',
  expense: 'tag',
  material: 'bricks',
  mission: 'architect',
}

/** the sheet variant listens for this: the shortcut on a phone-sized window */
const OPEN_EVENT = 'ak-search-open'
const DESKTOP = '(min-width: 1024px)'
const WAIT_MS = 200

type Props = { variant: 'bar' | 'sheet'; locale: string; w: AdminSearchText; who: string }

export default function AdminSearch({ variant, locale, w, who }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)

  // the shortcut, once (the bar holds it): the field on a desktop, the sheet on a phone
  useEffect(() => {
    if (variant !== 'bar') return
    const onKey = (e: KeyboardEvent) => {
      const field = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))
      const combo = (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k'
      const slash = e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !field
      if (!combo && !slash) return
      e.preventDefault()
      if (window.matchMedia(DESKTOP).matches) document.getElementById('ak-gs-in-bar')?.focus()
      else window.dispatchEvent(new Event(OPEN_EVENT))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [variant])

  useEffect(() => {
    if (variant !== 'sheet') return
    const show = () => setOpen(true)
    window.addEventListener(OPEN_EVENT, show)
    return () => window.removeEventListener(OPEN_EVENT, show)
  }, [variant])

  useEffect(() => {
    const d = dialog.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  if (variant === 'bar') return <SearchBox variant="bar" locale={locale} w={w} who={who} />

  return (
    <>
      <button type="button" className="ak-top-btn ak-gs-open" aria-label={w.open} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Icon name="search" className="size-[20px]" />
      </button>
      <dialog ref={dialog} className="ak-gs-sheet" aria-label={w.label} onClose={() => setOpen(false)}>
        {open ? <SearchBox variant="sheet" locale={locale} w={w} who={who} onDone={() => setOpen(false)} /> : null}
      </dialog>
    </>
  )
}

type State = { kind: 'idle' } | { kind: 'short' } | { kind: 'busy'; last: SearchResult | null } | { kind: 'done'; result: SearchResult } | { kind: 'failed' }

function SearchBox({ variant, locale, w, who, onDone }: Props & { onDone?: () => void }) {
  const router = useRouter()
  const uid = useId()
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const seq = useRef(0)
  const storeKey = `ak-search-recent:${who}`

  const [q, setQ] = useState('')
  const [state, setState] = useState<State>({ kind: 'idle' })
  const [expanded, setExpanded] = useState<Partial<Record<SearchKind, SearchGroup>>>({})
  const [recent, setRecent] = useState<RecentItem[]>([])
  const [active, setActive] = useState(0)
  const [panel, setPanel] = useState(variant === 'sheet')
  const [mac, setMac] = useState(false)

  useEffect(() => {
    setRecent(readRecent(sessionStorage.getItem(storeKey)))
    setMac(/Mac|iPhone|iPad/.test(navigator.platform))
    if (variant === 'sheet') input.current?.focus()
  }, [storeKey, variant])

  // a click anywhere else closes the desktop panel
  useEffect(() => {
    if (variant !== 'bar' || !panel) return
    const away = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setPanel(false)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [variant, panel])

  const run = useCallback(
    (text: string) => {
      if (timer.current) clearTimeout(timer.current)
      const mine = ++seq.current
      setExpanded({})
      if (!text.trim()) return setState({ kind: 'idle' })
      if (!searchable(parseQuery(text))) return setState({ kind: 'short' })
      setState((s) => ({ kind: 'busy', last: s.kind === 'done' ? s.result : s.kind === 'busy' ? s.last : null }))
      timer.current = setTimeout(() => {
        adminSearchAction(locale, text)
          .then((result) => {
            if (mine !== seq.current) return
            setState({ kind: 'done', result })
            setActive(0)
          })
          .catch(() => mine === seq.current && setState({ kind: 'failed' }))
      }, WAIT_MS)
    },
    [locale],
  )

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), [])

  const shown: SearchResult | null = state.kind === 'done' ? state.result : state.kind === 'busy' ? state.last : null
  const groups = useMemo(() => (shown?.groups ?? []).map((g) => expanded[g.kind] ?? g), [shown, expanded])
  const showRecent = !q.trim()
  // the rows the arrows walk through, in the order they show
  const rows: (SearchHit | RecentItem)[] = showRecent ? recent : groups.flatMap((g) => g.hits)

  const optionId = (i: number) => `${uid}-o${i}`

  const remember = (item: RecentItem) => {
    const next = pushRecent(readRecent(sessionStorage.getItem(storeKey)), item)
    sessionStorage.setItem(storeKey, JSON.stringify(next))
    setRecent(next)
  }
  const close = () => {
    setPanel(variant === 'sheet')
    onDone?.()
  }
  const opened = (row: SearchHit | RecentItem) => {
    remember({ kind: row.kind, href: row.href, title: row.title, code: row.code, sub: row.sub })
    // the bar stays on every page: empty again, so the next search starts on «recent»
    setQ('')
    run('')
    setActive(0)
    input.current?.blur()
    close()
  }
  const go = (row: SearchHit | RecentItem) => {
    opened(row)
    router.push(row.href)
  }

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (rows.length === 0) return
      e.preventDefault()
      setPanel(true)
      setActive((i) => (e.key === 'ArrowDown' ? (i + 1) % rows.length : (i - 1 + rows.length) % rows.length))
    } else if (e.key === 'Enter') {
      const row = rows[Math.min(active, rows.length - 1)]
      if (!row) return
      e.preventDefault()
      go(row)
    } else if (e.key === 'Escape') {
      if (variant === 'sheet') return // the dialog closes itself
      e.preventDefault()
      if (panel) setPanel(false)
      else if (q) {
        setQ('')
        run('')
      } else input.current?.blur()
    }
  }

  useEffect(() => {
    document.getElementById(optionId(active))?.scrollIntoView({ block: 'nearest' })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the id only changes with active
  }, [active, groups.length])

  const more = async (kind: SearchKind) => {
    const text = q
    try {
      const r = await adminSearchAction(locale, text, kind)
      const g = r.groups.find((x) => x.kind === kind)
      if (g && text === q) setExpanded((e) => ({ ...e, [kind]: { ...g, more: false, seeAll: null } }))
    } catch {
      /* the group stays as it was */
    }
  }

  const listId = `${uid}-list`
  const isOpen = variant === 'sheet' || panel
  let index = -1

  return (
    <div ref={box} className={`ak-gs ak-gs--${variant}`} data-open={isOpen ? 'true' : undefined}>
      <div className="ak-gs-field" role="search">
        <Icon name="search" className="ak-gs-mag" />
        <input
          ref={input}
          id={`ak-gs-in-${variant}`}
          type="search"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={isOpen && rows.length > 0 ? optionId(Math.min(active, rows.length - 1)) : undefined}
          aria-label={w.label}
          placeholder={w.placeholder}
          value={q}
          // a code, a phone or a French name reads left to right even in the Arabic page («+216 29 000 001»)
          dir={q && !/[\u0590-\u08FF]/.test(q) ? 'ltr' : undefined}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          className="ak-gs-in"
          onFocus={() => setPanel(true)}
          onChange={(e) => {
            setQ(e.target.value)
            setPanel(true)
            run(e.target.value)
          }}
          onKeyDown={onKey}
        />
        {state.kind === 'busy' ? <span className="ak-gs-spin" aria-hidden="true" /> : null}
        {q ? (
          <button
            type="button"
            className="ak-gs-x"
            aria-label={w.clear}
            onClick={() => {
              setQ('')
              run('')
              input.current?.focus()
            }}
          >
            <Icon name="close" className="size-[16px]" />
          </button>
        ) : variant === 'bar' ? (
          <kbd className="ak-gs-kbd" aria-hidden="true">
            {mac ? '⌘K' : 'Ctrl K'}
          </kbd>
        ) : null}
        {variant === 'sheet' ? (
          <button type="button" className="ak-gs-close" onClick={close}>
            {w.close}
          </button>
        ) : null}
      </div>

      {isOpen ? (
        <div className="ak-gs-panel">
          <p className="sr-only" aria-live="polite">
            {state.kind === 'busy' ? w.searching : state.kind === 'done' ? w.count.replace('{n}', String(rows.length)) : ''}
          </p>
          {showRecent ? (
            recent.length > 0 ? (
              <section className="ak-gs-group">
                <header className="ak-gs-head">
                  <span>{w.recent}</span>
                  <button
                    type="button"
                    className="ak-gs-link"
                    onClick={() => {
                      sessionStorage.removeItem(storeKey)
                      setRecent([])
                    }}
                  >
                    {w.clearRecent}
                  </button>
                </header>
                <ul id={listId} role="listbox" aria-label={w.recent} className="ak-gs-list">
                  {recent.map((r, i) => (
                    <Row key={r.href} id={optionId(i)} row={r} active={i === active} onPick={() => opened(r)} onHover={() => setActive(i)} pill={null} />
                  ))}
                </ul>
              </section>
            ) : (
              <p className="ak-gs-note">{w.emptyRecent}</p>
            )
          ) : state.kind === 'short' ? (
            <p className="ak-gs-note">{w.short}</p>
          ) : state.kind === 'failed' ? (
            <p className="ak-gs-note ak-gs-note--bad">{w.failed}</p>
          ) : state.kind === 'busy' && !shown ? (
            // the first answer: said on the page (later ones dim the last results instead)
            <p className="ak-gs-note" aria-hidden="true">
              {w.searching}
            </p>
          ) : shown && groups.length === 0 && state.kind === 'done' ? (
            <div className="ak-gs-note">
              <p className="ak-gs-none">{w.none.replace('{q}', q.trim())}</p>
              <p>{w.noneHint}</p>
            </div>
          ) : (
            <div id={listId} role="listbox" aria-label={w.label} className={`ak-gs-groups${state.kind === 'busy' ? ' is-busy' : ''}`}>
              {groups.map((g) => (
                <section key={g.kind} role="group" aria-labelledby={`${uid}-${g.kind}`} className="ak-gs-group" data-kind={g.kind}>
                  <header className="ak-gs-head">
                    <span id={`${uid}-${g.kind}`}>{g.label}</span>
                    {g.seeAll ? (
                      <Link href={g.seeAll} prefetch={false} className="ak-gs-link" onClick={close}>
                        {w.seeAll}
                      </Link>
                    ) : g.more ? (
                      <button type="button" className="ak-gs-link" onClick={() => void more(g.kind)}>
                        {w.more}
                      </button>
                    ) : null}
                  </header>
                  <ul role="none" className="ak-gs-list">
                    {g.hits.map((h) => {
                      index += 1
                      const i = index
                      return <Row key={`${h.kind}-${h.id}`} id={optionId(i)} row={h} active={i === active} onPick={() => opened(h)} onHover={() => setActive(i)} pill={h.pill} />
                    })}
                  </ul>
                </section>
              ))}
            </div>
          )}
          {variant === 'bar' ? <p className="ak-gs-keys">{w.keys}</p> : null}
        </div>
      ) : null}
    </div>
  )
}

function Row({ id, row, active, onPick, onHover, pill }: { id: string; row: SearchHit | RecentItem; active: boolean; onPick: () => void; onHover: () => void; pill: SearchHit['pill'] }) {
  return (
    <li id={id} role="option" aria-selected={active} className="ak-gs-row">
      <Link href={row.href} prefetch={false} tabIndex={-1} className="ak-gs-hit" onClick={onPick} onPointerMove={onHover}>
        <span className="ak-gs-ic" aria-hidden="true">
          <Icon name={KIND_ICON[row.kind]} className="size-[18px]" />
        </span>
        <span className="ak-gs-main">
          <span className="ak-gs-l1">
            {row.code ? (
              <bdi className="ak-gs-code num" dir="ltr">
                {row.code}
              </bdi>
            ) : null}
            <span className="ak-gs-title">{row.title}</span>
          </span>
          {row.sub ? <span className="ak-gs-sub">{row.sub}</span> : null}
        </span>
        {pill ? <span className={`ak-pill ak-pill--${pill.tone} ak-gs-pill`}>{pill.label}</span> : null}
      </Link>
    </li>
  )
}
