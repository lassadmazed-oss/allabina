'use client'

import { useEffect } from 'react'

/**
 * The fold a form was saved from opens again (sweep of 09/12/2026, admin compact): forms sit in folds (`<details>`,
 * mostly `.ak-fold`), and their actions come back to `?ok=saved#…`, but a server action's redirect loses its
 * `#anchor`, and the page with the new `?ok=` / `?err=` is drawn afresh: every fold came back closed, the message on
 * top and the form the person just saved (or got wrong) hidden behind its line.
 *
 * On submit: the places of the folds around the button (the fold, and a fold inside it such as «#l-stage-3») are kept
 * in the tab (`sessionStorage`, this address only, for two minutes). The page that comes back with `ok` or `err` opens
 * them again, once. Nothing else: no data, no scroll (the message stays in view at the top). A form outside any fold,
 * or a save that goes to another page, leaves nothing behind that matters. Put it under the page's Notice.
 */
const KEY = 'ak-fold:'
const FRESH_MS = 120_000

type Kept = { at: number; open: number[] }

const folds = () => [...document.querySelectorAll<HTMLDetailsElement>('main details')]

export default function KeepFold() {
  useEffect(() => {
    const key = KEY + window.location.pathname
    try {
      const raw = window.sessionStorage.getItem(key)
      window.sessionStorage.removeItem(key)
      const q = new URLSearchParams(window.location.search)
      if (raw && (q.has('ok') || q.has('err'))) {
        const kept = JSON.parse(raw) as Kept
        if (Date.now() - kept.at < FRESH_MS) {
          const all = folds()
          for (const i of kept.open) if (all[i]) all[i].open = true
        }
      }
    } catch {}

    const onSubmit = (e: SubmitEvent) => {
      const from = (e.submitter ?? e.target) as Element | null
      if (!from || !from.closest('main details')) return
      const all = folds()
      const open = all.filter((d) => d.contains(from)).map((d) => all.indexOf(d))
      try {
        window.sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), open } satisfies Kept))
      } catch {}
    }
    document.addEventListener('submit', onSubmit, true)
    return () => document.removeEventListener('submit', onSubmit, true)
  }, [])
  return null
}
